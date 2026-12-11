import { NextRequest, NextResponse } from "next/server";
import { getFriendlyAiError } from "@/lib/ai-provider";
import {
  generateFinalInterviewReport,
  InterviewLanguage,
  InterviewLevel,
  InterviewType,
} from "@/lib/ai-interview-engine";
import { checkRateLimit } from "@/lib/rate-limit";
import { verifyBearerUser } from "@/lib/server-auth";

export async function POST(request: NextRequest) {
  try {
    const rate = checkRateLimit(request, "ai-interview-complete", 10, 60_000);
    if (!rate.allowed) {
      return NextResponse.json(
        {
          success: false,
          error: `Hệ thống đang tổng hợp báo cáo. Vui lòng đợi ${rate.retryAfterSeconds} giây.`,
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
    const durationSeconds = Math.max(
      0,
      Math.min(14400, Math.round(Number(body?.durationSeconds) || 0))
    );

    if (!sessionId) {
      return NextResponse.json(
        { success: false, error: "Thiếu mã buổi phỏng vấn." },
        { status: 400 }
      );
    }

    const { data: session, error: sessionErr } = await serviceClient
      .from("interview_sessions")
      .select("*")
      .eq("id", sessionId)
      .maybeSingle();

    if (sessionErr || !session) {
      return NextResponse.json(
        { success: false, error: "Không tìm thấy buổi phỏng vấn." },
        { status: 404 }
      );
    }

    if (session.user_id !== user.id) {
      return NextResponse.json(
        {
          success: false,
          error: "Bạn không có quyền xem báo cáo buổi phỏng vấn này.",
        },
        { status: 403 }
      );
    }

    // Nếu đã có báo cáo rồi thì trả lại ngay (Idempotent)
    const { data: existingReport } = await serviceClient
      .from("interview_reports")
      .select("*")
      .eq("session_id", sessionId)
      .maybeSingle();

    if (existingReport) {
      return NextResponse.json({
        success: true,
        report: existingReport,
      });
    }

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

    const answerMap = new Map(
      (answersRes.data || []).map((a) => [String(a.question_id), a])
    );
    const evalMap = new Map(
      (evalsRes.data || []).map((e) => [String(e.question_id), e])
    );

    const answeredItems = (questionsRes.data || [])
      .map((q) => {
        const ans = answerMap.get(String(q.id));
        const ev = evalMap.get(String(q.id));
        if (!ans || !ev) return null;
        return {
          questionIndex: Number(q.question_index),
          questionText: String(q.question_text),
          answerText: String(ans.answer_text),
          evaluation: {
            overall_score: Number(ev.overall_score) || 0,
            relevance_score: Number(ev.relevance_score) || 0,
            technical_score: Number(ev.technical_score) || 0,
            logic_score: Number(ev.logic_score) || 0,
            problem_solving_score: Number(ev.problem_solving_score) || 0,
            communication_score: Number(ev.communication_score) || 0,
            jd_fit_score: Number(ev.jd_fit_score) || 0,
            ai_comment: String(ev.ai_comment || ""),
            better_answer: String(ev.better_answer || ""),
          },
        };
      })
      .filter((item): item is NonNullable<typeof item> => item !== null);

    // Nếu người dùng bấm kết thúc ngay khi chưa trả lời câu nào -> đánh dấu abandoned
    if (answeredItems.length === 0) {
      await serviceClient
        .from("interview_sessions")
        .update({
          status: "abandoned",
          duration_seconds: Math.max(
            Number(session.duration_seconds) || 0,
            durationSeconds
          ),
          completed_at: new Date().toISOString(),
        })
        .eq("id", sessionId);

      return NextResponse.json(
        {
          success: false,
          abandoned: true,
          error:
            "Buổi phỏng vấn kết thúc khi chưa có câu trả lời nào nên chưa thể tạo báo cáo chấm điểm.",
        },
        { status: 400 }
      );
    }

    const reportPayload = await generateFinalInterviewReport({
      position: String(session.position),
      level: session.level as InterviewLevel,
      language: session.language as InterviewLanguage,
      interviewType: session.interview_type as InterviewType,
      totalQuestions: Number(session.total_questions),
      jdText: session.jd_text,
      answeredItems,
    });

    const { data: savedReport, error: reportErr } = await serviceClient
      .from("interview_reports")
      .upsert(
        {
          session_id: sessionId,
          user_id: user.id,
          overall_score: reportPayload.overallScore,
          relevance_score: reportPayload.relevanceScore,
          technical_score: reportPayload.technicalScore,
          logic_score: reportPayload.logicScore,
          problem_solving_score: reportPayload.problemSolvingScore,
          communication_score: reportPayload.communicationScore,
          jd_fit_score: reportPayload.jdFitScore,
          executive_summary: reportPayload.executiveSummary,
          question_scores: reportPayload.questionScores,
          strengths: reportPayload.strengths,
          weaknesses: reportPayload.weaknesses,
          weak_answers: reportPayload.weakAnswers,
          recommendations: reportPayload.recommendations,
          practice_roadmap: reportPayload.practiceRoadmap,
        },
        { onConflict: "session_id" }
      )
      .select("*")
      .single();

    if (reportErr || !savedReport) {
      throw reportErr || new Error("REPORT_SAVE_FAILED");
    }

    await serviceClient
      .from("interview_sessions")
      .update({
        status: "completed",
        overall_score: reportPayload.overallScore,
        duration_seconds: Math.max(
          Number(session.duration_seconds) || 0,
          durationSeconds
        ),
        completed_at: new Date().toISOString(),
      })
      .eq("id", sessionId);

    return NextResponse.json({
      success: true,
      report: savedReport,
    });
  } catch (error) {
    console.error("[D-CAREER] Complete interview report error:", error);
    const friendly = getFriendlyAiError(
      error,
      "Hệ thống AI chưa tổng hợp xong báo cáo. Bạn vui lòng bấm Kết thúc & Tạo báo cáo lại nhé."
    );
    return NextResponse.json(
      { success: false, error: friendly.message },
      { status: friendly.status }
    );
  }
}
