
import { NextRequest, NextResponse } from "next/server";
import { createClient } from "@supabase/supabase-js";

function getClients() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const anon = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  const service = process.env.SUPABASE_SERVICE_ROLE_KEY;

  if (!url || !anon || !service) {
    throw new Error("Supabase environment variables are missing.");
  }

  const publicClient = createClient(url, anon, {
    auth: { persistSession: false, autoRefreshToken: false },
  });

  const adminClient = createClient(url, service, {
    auth: { persistSession: false, autoRefreshToken: false },
  });

  return { publicClient, adminClient };
}

export async function POST(request: NextRequest) {
  try {
    const body = await request.json();

    const fullName = String(body.fullName ?? "").trim().slice(0, 200);
    const email = String(body.email ?? "").trim().toLowerCase();
    const password = String(body.password ?? "");

    if (!fullName || !email || password.length < 8) {
      return NextResponse.json(
        { error: "Vui lòng nhập họ tên, email hợp lệ và mật khẩu ít nhất 8 ký tự." },
        { status: 400 }
      );
    }

    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      return NextResponse.json(
        { error: "Email không hợp lệ." },
        { status: 400 }
      );
    }

    const { publicClient, adminClient } = getClients();

    const { data, error } = await publicClient.auth.signUp({
      email,
      password,
      options: {
        data: { full_name: fullName },
      },
    });

    if (error) {
      return NextResponse.json(
        { error: error.message },
        { status: 400 }
      );
    }

    if (!data.user) {
      return NextResponse.json(
        { error: "Không thể tạo tài khoản. Vui lòng thử lại." },
        { status: 400 }
      );
    }

    // Phát hiện trường hợp email đã tồn tại.
    if (data.user.identities?.length === 0) {
      return NextResponse.json(
        { error: "Email này đã được đăng ký. Vui lòng đăng nhập hoặc sử dụng email khác." },
        { status: 409 }
      );
    }

    // Xác minh User thực sự tồn tại trong Supabase Auth.
    const { data: authUser, error: authError } =
      await adminClient.auth.admin.getUserById(data.user.id);

    if (authError || !authUser.user) {
      return NextResponse.json(
        { error: "Không tìm thấy tài khoản trong hệ thống xác thực. Vui lòng thử lại." },
        { status: 500 }
      );
    }

    // Tạo hồ sơ ứng viên bằng đúng ID từ Auth.
    const { error: profileError } = await adminClient
      .from("profiles")
      .upsert(
        {
          id: authUser.user.id,
          full_name: fullName,
          role: "candidate",
        },
        { onConflict: "id" }
      );

    if (profileError) {
      console.error("Candidate profile creation failed:", {
        code: profileError.code,
        message: profileError.message,
        details: profileError.details,
        hint: profileError.hint,
      });

      return NextResponse.json(
        {
          error: `Không tạo được hồ sơ tài khoản: ${profileError.message}`,
          code: profileError.code,
          details: profileError.details,
        },
        { status: 500 }
      );
    }

    return NextResponse.json({
      success: true,
      requiresEmailConfirmation: !data.session,
      message: data.session
        ? "Đăng ký thành công. Bạn có thể đăng nhập."
        : "Đăng ký thành công. Vui lòng kiểm tra email để xác nhận tài khoản.",
    });

  } catch (error) {
    console.error("Candidate registration error:", error);

    return NextResponse.json(
      {
        error: error instanceof Error
          ? error.message
          : "Có lỗi máy chủ.",
      },
      { status: 500 }
    );
  }
}
