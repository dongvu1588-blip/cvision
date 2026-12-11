import { NextRequest, NextResponse } from "next/server";
import { getFriendlyAiError } from "@/lib/ai-provider";
import {
  checkUserInterviewEntitlement,
  claimFreeTrialAtomically,
  FREE_LIMIT_EXHAUSTED_MESSAGE,
  generateInitialInterview,
  INTERVIEW_LEVELS,
  InterviewLanguage,
  InterviewLevel,
  InterviewType,
  isMissingInterviewTableError,
  QUESTION_COUNT_OPTIONS,
  TotalQuestionsOption,
} from "@/lib/ai-interview-engine";
import { checkRateLimit } from "@/lib/rate-limit";
import { verifyBearerUser } from "@/lib/server-auth";

export async function POST(request: NextRequest) {
  let claimedFreeTrialInThisRequest = false;
  let createdSessionId: string | null = null;
  let userIdForRollback: string | null = null;
  let serviceClientForRollback: Awaited<
    ReturnType<typeof verifyBearerUser>
  > extends infer R
    ? R extends { authenticated: true; serviceClient: infer S }
      ? S
      : null
    : null = null;

  try {
    const rate = checkRateLimit(request, "ai-interview-start", 8, 60_000);
    if (!rate.allowed) {
      return NextResponse.json(
        {
          success: false,
          error: `Hệ thống đang xử lý yêu cầu khởi tạo. Vui lòng đợi ${rate.retryAfterSeconds} giây rồi thử lại.`,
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

    const { user, role, serviceClient } = auth;
    userIdForRollback = user.id;
    serviceClientForRollback = serviceClient;

    const body = await request.json();

    const position = String(body?.position || "").trim().slice(0, 160);
    const level = String(body?.level || "").trim() as InterviewLevel;
    const language = String(body?.language || "vi")
      .trim()
      .toLowerCase() as InterviewLanguage;
    const interviewType = String(body?.interviewType || "comprehensive")
      .trim()
      .toLowerCase() as InterviewType;
    const totalQuestions = Number(
      body?.totalQuestions
    ) as TotalQuestionsOption;
    const cvSummary =
      typeof body?.cvSummary === "string"
        ? body.cvSummary.trim().slice(0, 8000) || null
        : null;
    const cvFileName =
      typeof body?.cvFileName === "string"
        ? body.cvFileName.trim().slice(0, 200) || null
        : null;
    const jdText =
      typeof body?.jdText === "string"
        ? body.jdText.trim().slice(0, 8000) || null
        : null;
    const sourceJobId =
      typeof body?.sourceJobId === "string" &&
      /^[0-9a-f-]{36}$/i.test(body.sourceJobId.trim())
        ? body.sourceJobId.trim()
        : null;
    const consent = Boolean(body?.consent);

    if (!position) {
      return NextResponse.json(
        { success: false, error: "Vui lòng chọn hoặc nhập vị trí ứng tuyển." },
        { status: 400 }
      );
    }

    if (!INTERVIEW_LEVELS.includes(level)) {
      return NextResponse.json(
        { success: false, error: "Cấp bậc ứng tuyển không hợp lệ." },
        { status: 400 }
      );
    }

    if (!["vi", "en", "zh"].includes(language)) {
      return NextResponse.json(
        { success: false, error: "Ngôn ngữ phỏng vấn không hợp lệ." },
        { status: 400 }
      );
    }

    if (
      !["hr", "technical", "situational", "comprehensive"].includes(
        interviewType
      )
    ) {
      return NextResponse.json(
        { success: false, error: "Loại phỏng vấn không hợp lệ." },
        { status: 400 }
      );
    }

    if (!QUESTION_COUNT_OPTIONS.includes(totalQuestions)) {
      return NextResponse.json(
        {
          success: false,
          error: "Số lượng câu hỏi phải là 5, 10, 15 hoặc 20 câu.",
        },
        { status: 400 }
      );
    }

    if ((cvSummary || jdText) && !consent) {
      return NextResponse.json(
        {
          success: false,
          error:
            "Vui lòng đồng ý cho phép D-CAREER AI xử lý thông tin CV/JD cho buổi phỏng vấn.",
        },
        { status: 400 }
      );
    }

    // 1. Kiểm tra quyền thành viên trên Server (KHÔNG tin dữ liệu từ client)
    const entitlement = await checkUserInterviewEntitlement(
      serviceClient,
      user.id,
      role
    );

    if (!entitlement.dbReady) {
      return NextResponse.json(
        {
          success: false,
          code: "DB_MIGRATION_REQUIRED",
          error:
            "Hệ thống cơ sở dữ liệu chưa chạy migration cho bảng AI Interview. Vui lòng thực thi file supabase/migrations/20261211_dcareer_ai_interview.sql trên Supabase.",
        },
        { status: 503 }
      );
    }

    let usedFreeTrial = false;

    if (!entitlement.isPaidActive) {
      if (entitlement.freeTrialUsed) {
        return NextResponse.json(
          {
            success: false,
            code: "FREE_TRIAL_EXHAUSTED",
            error: FREE_LIMIT_EXHAUSTED_MESSAGE,
          },
          { status: 403 }
        );
      }

      // Chiếm lượt miễn phí một cách nguyên tử (atomic) để chống gọi song song nhiều request
      const claimResult = await claimFreeTrialAtomically(
        serviceClient,
        user.id
      );

      if (claimResult.dbNotMigrated) {
        return NextResponse.json(
          {
            success: false,
            code: "DB_MIGRATION_REQUIRED",
            error:
              "Vui lòng chạy SQL Migration 20261211_dcareer_ai_interview.sql trên Supabase trước khi khởi tạo buổi phỏng vấn.",
          },
          { status: 503 }
        );
      }

      if (!claimResult.claimed) {
        return NextResponse.json(
          {
            success: false,
            code: "FREE_TRIAL_EXHAUSTED",
            error: FREE_LIMIT_EXHAUSTED_MESSAGE,
          },
          { status: 403 }
        );
      }

      claimedFreeTrialInThisRequest = true;
      usedFreeTrial = true;
    }

    // 2. Gọi AI tạo lời chào nhà tuyển dụng và câu hỏi mở đầu số 1
    const initialAi = await generateInitialInterview({
      position,
      level,
      language,
      interviewType,
      totalQuestions,
      cvSummary,
      jdText,
    });

    // 3. Lưu phiên phỏng vấn vào interview_sessions
    const { data: sessionRow, error: sessionInsertError } = await serviceClient
      .from("interview_sessions")
      .insert({
        user_id: user.id,
        position,
        level,
        language,
        interview_type: interviewType,
        total_questions: totalQuestions,
        current_question_index: 1,
        cv_file_name: cvFileName,
        cv_summary: cvSummary,
        jd_text: jdText,
        source_job_id: sourceJobId,
        greeting_message: initialAi.greeting,
        plan_at_creation: entitlement.isStaff ? "staff" : entitlement.plan,
        used_free_trial: usedFreeTrial,
        status: "in_progress",
      })
      .select("*")
      .single();

    if (sessionInsertError || !sessionRow) {
      throw sessionInsertError || new Error("SESSION_CREATE_FAILED");
    }

    createdSessionId = String(sessionRow.id);

    // 4. Lưu Câu hỏi số 1 vào interview_questions
    const { data: questionRow, error: questionInsertError } =
      await serviceClient
        .from("interview_questions")
        .insert({
          session_id: createdSessionId,
          question_index: 1,
          question_text: initialAi.firstQuestion.questionText,
          question_category: initialAi.firstQuestion.category,
          interviewer_intent: initialAi.firstQuestion.intent,
          is_follow_up: false,
        })
        .select("*")
        .single();

    if (questionInsertError || !questionRow) {
      throw questionInsertError || new Error("QUESTION_CREATE_FAILED");
    }

    // 5. Gắn first_session_id vào bản ghi lượt miễn phí đã khởi tạo thành công
    if (claimedFreeTrialInThisRequest) {
      await serviceClient
        .from("interview_free_trials")
        .update({ first_session_id: createdSessionId })
        .eq("user_id", user.id);
    }

    return NextResponse.json(
      {
        success: true,
        session: sessionRow,
        currentQuestion: questionRow,
        usedFreeTrial,
      },
      { status: 201 }
    );
  } catch (error) {
    console.error("[D-CAREER] Start AI Interview error:", error);

    // Hoàn trả lượt miễn phí nếu quá trình khởi tạo AI/DB gặp sự cố kỹ thuật
    if (serviceClientForRollback && userIdForRollback) {
      if (createdSessionId) {
        await serviceClientForRollback
          .from("interview_sessions")
          .delete()
          .eq("id", createdSessionId);
      }
      if (claimedFreeTrialInThisRequest) {
        await serviceClientForRollback
          .from("interview_free_trials")
          .delete()
          .eq("user_id", userIdForRollback);
      }
    }

    if (isMissingInterviewTableError(error)) {
      return NextResponse.json(
        {
          success: false,
          code: "DB_MIGRATION_REQUIRED",
          error:
            "Vui lòng chạy file supabase/migrations/20261211_dcareer_ai_interview.sql trên Supabase SQL Editor để tạo bảng AI Interview.",
        },
        { status: 503 }
      );
    }

    const friendly = getFriendlyAiError(
      error,
      "Chưa thể khởi tạo phòng phỏng vấn AI lúc này. Lượt dùng của bạn chưa bị trừ, vui lòng thử lại sau ít phút."
    );
    return NextResponse.json(
      { success: false, error: friendly.message },
      { status: friendly.status }
    );
  }
}
