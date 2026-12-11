import { NextRequest, NextResponse } from "next/server";
import { checkRateLimit } from "@/lib/rate-limit";
import { getAnonSupabase, getServiceSupabase } from "@/lib/server-auth";

export async function POST(request: NextRequest) {
  try {
    const rate = checkRateLimit(request, "candidate-register", 8, 10 * 60_000);
    if (!rate.allowed) {
      return NextResponse.json(
        {
          error: `Bạn gửi yêu cầu đăng ký quá nhiều lần. Vui lòng đợi ${rate.retryAfterSeconds} giây rồi thử lại.`,
        },
        { status: 429 }
      );
    }

    const body = await request.json();

    const fullName = String(body.fullName ?? "").trim().slice(0, 200);
    const email = String(body.email ?? "").trim().toLowerCase();
    const password = String(body.password ?? "");

    if (!fullName || !email || password.length < 8) {
      return NextResponse.json(
        {
          error:
            "Vui lòng nhập họ tên, email hợp lệ và mật khẩu ít nhất 8 ký tự.",
        },
        { status: 400 }
      );
    }

    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      return NextResponse.json(
        { error: "Email không hợp lệ." },
        { status: 400 }
      );
    }

    const publicClient = getAnonSupabase();
    const adminClient = getServiceSupabase();

    const { data, error } = await publicClient.auth.signUp({
      email,
      password,
      options: {
        data: { full_name: fullName },
      },
    });

    if (error) {
      const lower = error.message.toLowerCase();
      if (lower.includes("already") || lower.includes("registered")) {
        return NextResponse.json(
          {
            error:
              "Email này đã được đăng ký. Vui lòng đăng nhập hoặc sử dụng email khác.",
          },
          { status: 409 }
        );
      }

      return NextResponse.json({ error: error.message }, { status: 400 });
    }

    if (!data.user) {
      return NextResponse.json(
        { error: "Không thể tạo tài khoản. Vui lòng thử lại." },
        { status: 400 }
      );
    }

    if (data.user.identities?.length === 0) {
      return NextResponse.json(
        {
          error:
            "Email này đã được đăng ký. Vui lòng đăng nhập hoặc sử dụng email khác.",
        },
        { status: 409 }
      );
    }

    const { data: authUser, error: authError } =
      await adminClient.auth.admin.getUserById(data.user.id);

    if (authError || !authUser.user) {
      return NextResponse.json(
        {
          error:
            "Không tìm thấy tài khoản trong hệ thống xác thực. Vui lòng thử lại.",
        },
        { status: 500 }
      );
    }

    const { error: profileError } = await adminClient.from("profiles").upsert(
      {
        id: authUser.user.id,
        full_name: fullName,
        role: "candidate",
      },
      { onConflict: "id" }
    );

    if (profileError) {
      console.error("Candidate profile creation failed:", profileError);
      await adminClient.auth.admin
        .deleteUser(authUser.user.id)
        .catch(() => undefined);

      return NextResponse.json(
        {
          error: "Không tạo được hồ sơ tài khoản. Vui lòng thử lại sau.",
        },
        { status: 500 }
      );
    }

    return NextResponse.json({
      success: true,
      requiresEmailConfirmation: !data.session,
      message: data.session
        ? "Đăng ký thành công. Bạn có thể đăng nhập ngay."
        : "Đăng ký thành công. Vui lòng kiểm tra email để xác nhận tài khoản.",
    });
  } catch (error) {
    console.error("Candidate registration error:", error);

    return NextResponse.json(
      {
        error: "Có lỗi máy chủ khi tạo tài khoản. Vui lòng thử lại.",
      },
      { status: 500 }
    );
  }
}
