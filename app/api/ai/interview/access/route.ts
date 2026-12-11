import { NextRequest, NextResponse } from "next/server";
import {
  checkUserInterviewEntitlement,
  FREE_LIMIT_EXHAUSTED_MESSAGE,
  isMissingInterviewTableError,
} from "@/lib/ai-interview-engine";
import { verifyBearerUser } from "@/lib/server-auth";

export async function GET(request: NextRequest) {
  request.headers.get("authorization");

  try {
    const auth = await verifyBearerUser(request);
    if (!auth.authenticated) {
      return NextResponse.json(
        {
          success: false,
          error: auth.error,
        },
        { status: auth.status }
      );
    }

    const entitlement = await checkUserInterviewEntitlement(
      auth.serviceClient,
      auth.user.id,
      auth.role
    );

    if (!entitlement.dbReady) {
      return NextResponse.json(
        {
          success: true,
          dbReady: false,
          migrationRequiredMessage:
            "Cơ sở dữ liệu Supabase chưa chạy bản cập nhật bảng AI Interview (supabase/migrations/20261211_dcareer_ai_interview.sql). Vui lòng chạy SQL Migration trên Supabase để kích hoạt lưu trữ.",
          entitlement,
          sessions: [],
        },
        {
          headers: { "Cache-Control": "no-store, max-age=0" },
        }
      );
    }

    const { data: sessions, error: sessionsError } = await auth.serviceClient
      .from("interview_sessions")
      .select(
        "id, position, level, language, interview_type, total_questions, current_question_index, duration_seconds, overall_score, status, used_free_trial, created_at, completed_at"
      )
      .eq("user_id", auth.user.id)
      .order("created_at", { ascending: false })
      .limit(30);

    if (sessionsError) {
      if (isMissingInterviewTableError(sessionsError)) {
        return NextResponse.json({
          success: true,
          dbReady: false,
          entitlement: { ...entitlement, dbReady: false, canStartNew: false },
          sessions: [],
        });
      }
      throw sessionsError;
    }

    return NextResponse.json(
      {
        success: true,
        dbReady: true,
        entitlement,
        freeLimitMessage: entitlement.canStartNew
          ? null
          : FREE_LIMIT_EXHAUSTED_MESSAGE,
        sessions: sessions || [],
      },
      {
        headers: { "Cache-Control": "no-store, max-age=0" },
      }
    );
  } catch (error) {
    console.error("[D-CAREER] AI Interview access GET error:", error);
    return NextResponse.json(
      {
        success: false,
        error: `Không thể kiểm tra quyền truy cập D-CAREER AI Interview. Chi tiết: ${
          error && typeof error === "object"
            ? JSON.stringify({
                code: (error as { code?: string }).code,
                message: (error as { message?: string }).message,
                hint: (error as { hint?: string }).hint,
              })
            : String(error)
        }`,
      },
      { status: 500 }
    );
  }
}
