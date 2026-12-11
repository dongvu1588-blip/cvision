import { NextRequest, NextResponse } from "next/server";
import { verifyBearerUser } from "@/lib/server-auth";

export async function GET(
  request: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  request.headers.get("authorization");

  try {
    const auth = await verifyBearerUser(request);
    if (!auth.authenticated) {
      return NextResponse.json(
        { success: false, error: auth.error },
        { status: auth.status }
      );
    }

    const { id } = await context.params;
    const sessionId = String(id || "").trim();

    if (!sessionId) {
      return NextResponse.json(
        { success: false, error: "Mã phiên phỏng vấn không hợp lệ." },
        { status: 400 }
      );
    }

    const { user, serviceClient } = auth;

    const { data: session, error: sessionErr } = await serviceClient
      .from("interview_sessions")
      .select("*")
      .eq("id", sessionId)
      .maybeSingle();

    if (sessionErr || !session) {
      return NextResponse.json(
        { success: false, error: "Không tìm thấy phiên phỏng vấn." },
        { status: 404 }
      );
    }

    // Tuyệt đối không cho xem dữ liệu/báo cáo của người dùng khác
    if (session.user_id !== user.id) {
      return NextResponse.json(
        {
          success: false,
          error: "Bạn không có quyền xem dữ liệu phỏng vấn của tài khoản khác.",
        },
        { status: 403 }
      );
    }

    const [questionsRes, answersRes, evalsRes, reportRes] = await Promise.all([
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
      serviceClient
        .from("interview_reports")
        .select("*")
        .eq("session_id", sessionId)
        .maybeSingle(),
    ]);

    return NextResponse.json(
      {
        success: true,
        session,
        questions: questionsRes.data || [],
        answers: answersRes.data || [],
        evaluations: evalsRes.data || [],
        report: reportRes.data || null,
      },
      {
        headers: { "Cache-Control": "no-store, max-age=0" },
      }
    );
  } catch (error) {
    console.error("[D-CAREER] Interview session GET error:", error);
    return NextResponse.json(
      { success: false, error: "Không thể tải chi tiết buổi phỏng vấn." },
      { status: 500 }
    );
  }
}

export async function DELETE(
  request: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const auth = await verifyBearerUser(request);
    if (!auth.authenticated) {
      return NextResponse.json(
        { success: false, error: auth.error },
        { status: auth.status }
      );
    }

    const { id } = await context.params;
    const sessionId = String(id || "").trim();

    const { user, serviceClient } = auth;

    const { data: session, error: sessionErr } = await serviceClient
      .from("interview_sessions")
      .select("id, user_id")
      .eq("id", sessionId)
      .maybeSingle();

    if (sessionErr || !session) {
      return NextResponse.json(
        { success: false, error: "Không tìm thấy phiên phỏng vấn." },
        { status: 404 }
      );
    }

    if (session.user_id !== user.id) {
      return NextResponse.json(
        {
          success: false,
          error: "Bạn không có quyền xóa dữ liệu phỏng vấn của người khác.",
        },
        { status: 403 }
      );
    }

    // Xóa phiên phỏng vấn (cascade câu hỏi, câu trả lời, đánh giá, báo cáo).
    // Lưu ý: Bảng interview_free_trials có ON DELETE SET NULL trên first_session_id
    // nên việc xóa lịch sử KHÔNG BAO GIỜ reset lượt dùng thử miễn phí của gói FREE!
    const { error: deleteErr } = await serviceClient
      .from("interview_sessions")
      .delete()
      .eq("id", sessionId)
      .eq("user_id", user.id);

    if (deleteErr) throw deleteErr;

    return NextResponse.json({
      success: true,
      message: "Đã xóa phiên phỏng vấn khỏi lịch sử tài khoản.",
    });
  } catch (error) {
    console.error("[D-CAREER] Interview session DELETE error:", error);
    return NextResponse.json(
      { success: false, error: "Không thể xóa dữ liệu phỏng vấn lúc này." },
      { status: 500 }
    );
  }
}
