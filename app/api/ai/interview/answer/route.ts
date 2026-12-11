import { NextRequest, NextResponse } from "next/server";
import { getFriendlyAiError } from "@/lib/ai-provider";
import {
  evaluateAndGenerateNextQuestion,
  InterviewLanguage,
  InterviewLevel,
  InterviewType,
} from "@/lib/ai-interview-engine";
import { checkRateLimit } from "@/lib/rate-limit";
import { verifyBearerUser } from "@/lib/server-auth";

export async function POST(request: NextRequest) {
  try {
    const rate = checkRateLimit(request, "ai-interview-answer", 20, 60_000);
    if (!rate.allowed) {
      return NextResponse.json(
        {
          success: false,
          error: `Bạn gửi câu trả lời hơi nhanh. Vui lòng đợi ${rate.retryAfterSeconds} giây rồi thử lại.`,
        },
        { status: 429 }
      );
    }

    const auth = await verifyBearerUser(request);
    if (!auth.authenticated) {
      return NextResponse.json(
        { success: false, error: auth.error },
        { status: auth.status }
      );
    }

    const { user, serviceClient } = auth;
    const body = await request.json();

    const sessionId = String(body?.sessionId || "").trim();
    const questionId = String(body?.questionId || "").trim();
    const answerText = String(body?.answerText || "").trim().slice(0, 5000);
    const answerMode = body?.answerMode === "voice" ? "voice" : "text";
    const timeSpentSeconds = Math.max(
      0,
      Math.min(3600, Math.round(Number(body?.timeSpentSeconds) || 0))
    );
    const totalElapsedSeconds = Math.max(
      0,
      Math.min(14400, Math.round(Number(body?.totalElapsedSeconds) || 0))
    );

    if (!sessionId || !questionId) {
      return NextResponse.json(
        { success: false, error: "Thiếu mã phiên phỏng vấn hoặc mã câu hỏi." },
        { status: 400 }
      );
    }

    if (answerText.length < 3) {
      return NextResponse.json(
        {
          success: false,
          error: "Vui lòng nhập nội dung câu trả lời (tối thiểu 3 ký tự).",
        },
        { status: 400 }
      );
    }

    // 1. Xác minh phiên phỏng vấn thuộc chính người dùng đang đăng nhập
    const { data: session, error: sessionError } = await serviceClient
      .from("interview_sessions")
      .select("*")
      .eq("id", sessionId)
      .maybeSingle();

    if (sessionError || !session) {
      return NextResponse.json(
        { success: false, error: "Không tìm thấy buổi phỏng vấn." },
        { status: 404 }
      );
    }

    if (session.user_id !== user.id) {
      return NextResponse.json(
        {
          success: false,
          error: "Bạn không có quyền truy cập buổi phỏng vấn này.",
        },
        { status: 403 }
      );
    }

    if (session.status !== "in_progress") {
      return NextResponse.json(
        {
          success: false,
          error: "Buổi phỏng vấn này đã kết thúc.",
        },
        { status: 409 }
      );
    }

    // 2. Tải danh sách câu hỏi và câu trả lời đã có của phiên này
    const [questionsRes, answersRes, evalsRes] = await Promise.all([
      serviceClient
        .from("interview_questions")
        .select("*")
        .eq("session_id", sessionId)
        .order("question_index", { ascending: true }),
      serviceClient
        .from("interview_answers")
        .select("*")
        .eq("session_id", sessionId),
      serviceClient
        .from("interview_evaluations")
        .select("*")
        .eq("session_id", sessionId),
    ]);

    if (questionsRes.error) throw questionsRes.error;

    const allQuestions = questionsRes.data || [];
    const currentQuestion = allQuestions.find((q) => q.id === questionId);

    if (!currentQuestion) {
      return NextResponse.json(
        { success: false, error: "Câu hỏi không thuộc buổi phỏng vấn này." },
        { status: 404 }
      );
    }

    // Tránh gửi trùng câu trả lời nếu câu hỏi này đã có đánh giá
    const existingAnswer = (answersRes.data || []).find(
      (a) => a.question_id === questionId
    );
    const existingEval = (evalsRes.data || []).find(
      (e) => e.question_id === questionId
    );

    if (existingAnswer && existingEval) {
      const nextQ =
        allQuestions.find(
          (q) => q.question_index === currentQuestion.question_index + 1
        ) || null;
      return NextResponse.json({
        success: true,
        answer: existingAnswer,
        evaluation: existingEval,
        nextQuestion: nextQ,
        isLastQuestion:
          currentQuestion.question_index >= session.total_questions,
      });
    }

    // Xây dựng lịch sử các câu hỏi - trả lời trước đó để AI hỏi nối tiếp thông minh
    const answerByQuestionId = new Map(
      (answersRes.data || []).map((a) => [String(a.question_id), a])
    );

    const previousQA = allQuestions
      .filter((q) => q.question_index < currentQuestion.question_index)
      .map((q) => ({
        index: Number(q.question_index),
        question: String(q.question_text),
        answer: String(answerByQuestionId.get(String(q.id))?.answer_text || ""),
      }))
      .filter((item) => item.answer);

    // 3. Gọi AI đánh giá câu trả lời theo 6 tiêu chí + sinh câu hỏi tiếp theo
    const aiResult = await evaluateAndGenerateNextQuestion({
      position: String(session.position),
      level: session.level as InterviewLevel,
      language: session.language as InterviewLanguage,
      interviewType: session.interview_type as InterviewType,
      totalQuestions: Number(session.total_questions),
      currentQuestionIndex: Number(currentQuestion.question_index),
      currentQuestionText: String(currentQuestion.question_text),
      currentAnswerText: answerText,
      cvSummary: session.cv_summary,
      jdText: session.jd_text,
      previousQA,
    });

    // 4. Lưu câu trả lời vào interview_answers
    const { data: savedAnswer, error: answerInsertErr } = await serviceClient
      .from("interview_answers")
      .upsert(
        {
          question_id: questionId,
          session_id: sessionId,
          user_id: user.id,
          answer_text: answerText,
          answer_mode: answerMode,
          time_spent_seconds: timeSpentSeconds,
        },
        { onConflict: "question_id" }
      )
      .select("*")
      .single();

    if (answerInsertErr || !savedAnswer) {
      throw answerInsertErr || new Error("ANSWER_SAVE_FAILED");
    }

    // 5. Lưu kết quả chấm điểm vào interview_evaluations
    const ev = aiResult.evaluation;
    const { data: savedEval, error: evalInsertErr } = await serviceClient
      .from("interview_evaluations")
      .upsert(
        {
          answer_id: savedAnswer.id,
          question_id: questionId,
          session_id: sessionId,
          overall_score: ev.overallScore,
          relevance_score: ev.relevanceScore,
          technical_score: ev.technicalScore,
          logic_score: ev.logicScore,
          problem_solving_score: ev.problemSolvingScore,
          communication_score: ev.communicationScore,
          jd_fit_score: ev.jdFitScore,
          ai_comment: ev.aiComment,
          strengths: ev.strengths,
          weaknesses: ev.weaknesses,
          missing_points: ev.missingPoints,
          recruiter_expectations: ev.recruiterExpectations,
          better_answer: ev.betterAnswer,
        },
        { onConflict: "question_id" }
      )
      .select("*")
      .single();

    if (evalInsertErr || !savedEval) {
      throw evalInsertErr || new Error("EVALUATION_SAVE_FAILED");
    }

    // 6. Nếu còn câu hỏi tiếp theo, lưu vào interview_questions và cập nhật chỉ số
    const isLastQuestion =
      Number(currentQuestion.question_index) >= Number(session.total_questions);
    let savedNextQuestion = null;

    if (!isLastQuestion && aiResult.nextQuestion) {
      const nextIdx = Number(currentQuestion.question_index) + 1;
      const { data: nextQRow, error: nextQErr } = await serviceClient
        .from("interview_questions")
        .upsert(
          {
            session_id: sessionId,
            question_index: nextIdx,
            question_text: aiResult.nextQuestion.questionText,
            question_category: aiResult.nextQuestion.category,
            interviewer_intent: aiResult.nextQuestion.intent,
            is_follow_up: aiResult.nextQuestion.isFollowUp,
          },
          { onConflict: "session_id,question_index" }
        )
        .select("*")
        .single();

      if (nextQErr) throw nextQErr;
      savedNextQuestion = nextQRow;

      await serviceClient
        .from("interview_sessions")
        .update({
          current_question_index: nextIdx,
          duration_seconds: Math.max(
            Number(session.duration_seconds) || 0,
            totalElapsedSeconds
          ),
        })
        .eq("id", sessionId);
    } else {
      await serviceClient
        .from("interview_sessions")
        .update({
          duration_seconds: Math.max(
            Number(session.duration_seconds) || 0,
            totalElapsedSeconds
          ),
        })
        .eq("id", sessionId);
    }

    return NextResponse.json({
      success: true,
      answer: savedAnswer,
      evaluation: savedEval,
      nextQuestion: savedNextQuestion,
      isLastQuestion,
    });
  } catch (error) {
    console.error("[D-CAREER] Submit interview answer error:", error);
    const friendly = getFriendlyAiError(
      error,
      "AI đang bận nên chưa chấm xong câu trả lời này. Bạn hãy bấm Gửi lại nhé."
    );
    return NextResponse.json(
      { success: false, error: friendly.message },
      { status: friendly.status }
    );
  }
}
