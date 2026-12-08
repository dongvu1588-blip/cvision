
import { NextRequest, NextResponse } from "next/server";
import { createClient } from "@supabase/supabase-js";

function getAdminClient() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;

  const serviceKey =
    process.env.SUPABASE_SERVICE_ROLE_KEY ||
    process.env.SUPABASE_SECRET_KEY;

  if (!url || !serviceKey) {
    throw new Error("Thiếu cấu hình Supabase server.");
  }

  return createClient(url, serviceKey, {
    auth: {
      autoRefreshToken: false,
      persistSession: false,
      detectSessionInUrl: false,
    },
  });
}

async function verifyAdmin(request: NextRequest) {
  const authorization = request.headers.get("authorization") || "";

  const token = authorization.startsWith("Bearer ")
    ? authorization.slice(7).trim()
    : "";

  if (!token) {
    return {
      error: "Bạn chưa đăng nhập.",
      status: 401 as const,
    };
  }

  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const anonKey =
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY ||
    process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;

  if (!url || !anonKey) {
    return {
      error: "Thiếu cấu hình Supabase.",
      status: 500 as const,
    };
  }

  const authClient = createClient(url, anonKey, {
    auth: {
      autoRefreshToken: false,
      persistSession: false,
      detectSessionInUrl: false,
    },
  });

  const { data, error } = await authClient.auth.getUser(token);

  if (error || !data.user) {
    return {
      error: "Phiên đăng nhập không hợp lệ.",
      status: 401 as const,
    };
  }

  const adminClient = getAdminClient();

  const {
    data: profile,
    error: profileError,
  } = await adminClient
    .from("profiles")
    .select("id, role")
    .eq("id", data.user.id)
    .maybeSingle();

  if (profileError) {
    console.error("Verify admin error:", profileError);

    return {
      error: "Không thể kiểm tra quyền quản trị.",
      status: 500 as const,
    };
  }

  if (profile?.role !== "admin") {
    return {
      error: "Chỉ Admin mới được quản lý tài khoản.",
      status: 403 as const,
    };
  }

  return {
    adminClient,
    user: data.user,
  };
}

// GET: Danh sách tài khoản Admin và Recruiter.
export async function GET(request: NextRequest) {
  try {
    const auth = await verifyAdmin(request);

    if ("error" in auth) {
      return NextResponse.json(
        { error: auth.error },
        { status: auth.status }
      );
    }

    const {
      data,
      error,
    } = await auth.adminClient
      .from("profiles")
      .select("id, full_name, role")
      .in("role", ["admin", "recruiter"])
      .order("full_name", { ascending: true });

    if (error) {
      throw new Error(error.message);
    }

    return NextResponse.json({
      users: data || [],
    });
  } catch (error) {
    const message =
      error instanceof Error ? error.message : "Lỗi máy chủ.";

    console.error("Admin users GET error:", error);

    return NextResponse.json(
      { error: message },
      { status: 500 }
    );
  }
}

// POST: Admin tạo tài khoản Admin, Recruiter hoặc Candidate.
export async function POST(request: NextRequest) {
  try {
    const auth = await verifyAdmin(request);

    if ("error" in auth) {
      return NextResponse.json(
        { error: auth.error },
        { status: auth.status }
      );
    }

    const body = await request.json();

    const fullName = String(body.full_name || "").trim();
    const email = String(body.email || "").trim().toLowerCase();
    const password = String(body.password || "");
    const role = String(body.role || "recruiter").toLowerCase();

    if (!fullName || !email || !password) {
      return NextResponse.json(
        {
          error: "Vui lòng nhập đầy đủ họ tên, email và mật khẩu.",
        },
        { status: 400 }
      );
    }

    if (!["admin", "recruiter", "candidate"].includes(role)) {
      return NextResponse.json(
        { error: "Vai trò tài khoản không hợp lệ." },
        { status: 400 }
      );
    }

    if (password.length < 8) {
      return NextResponse.json(
        { error: "Mật khẩu phải có ít nhất 8 ký tự." },
        { status: 400 }
      );
    }

    // Tạo tài khoản trong Supabase Auth.
    const {
      data: created,
      error: createError,
    } = await auth.adminClient.auth.admin.createUser({
      email,
      password,
      email_confirm: true,
      user_metadata: {
        full_name: fullName,
        role,
      },
    });

    if (createError || !created.user) {
      const message =
        createError?.message || "Không tạo được tài khoản.";

      if (
        message.toLowerCase().includes("already") ||
        message.toLowerCase().includes("registered") ||
        message.toLowerCase().includes("exists")
      ) {
        return NextResponse.json(
          { error: "Email này đã được đăng ký trong hệ thống." },
          { status: 409 }
        );
      }

      return NextResponse.json(
        { error: message },
        { status: 400 }
      );
    }

    // Tạo hồ sơ và gán đúng vai trò.
    const {
      error: profileError,
    } = await auth.adminClient
      .from("profiles")
      .upsert(
        {
          id: created.user.id,
          full_name: fullName,
          role,
        },
        {
          onConflict: "id",
        }
      );

    if (profileError) {
      // Xóa tài khoản Auth nếu không tạo được hồ sơ.
      const { error: deleteError } =
        await auth.adminClient.auth.admin.deleteUser(
          created.user.id
        );

      if (deleteError) {
        console.error(
          "Rollback created auth user failed:",
          deleteError
        );
      }

      throw new Error(
        "Tạo hồ sơ tài khoản thất bại: " + profileError.message
      );
    }

    const roleName =
      role === "candidate"
        ? "khách hàng"
        : role === "admin"
          ? "Admin"
          : "Recruiter";

    return NextResponse.json(
      {
        success: true,
        message: `Tạo tài khoản ${roleName} thành công.`,
        user: {
          id: created.user.id,
          email,
          full_name: fullName,
          role,
        },
      },
      { status: 201 }
    );
  } catch (error) {
    const message =
      error instanceof Error ? error.message : "Lỗi máy chủ.";

    console.error("Admin users POST error:", error);

    return NextResponse.json(
      { error: message },
      { status: 500 }
    );
  }
}

// PATCH: Admin đổi mật khẩu tài khoản Recruiter.
export async function PATCH(request: NextRequest) {
  try {
    const auth = await verifyAdmin(request);

    if ("error" in auth) {
      return NextResponse.json(
        { error: auth.error },
        { status: auth.status }
      );
    }

    const body = await request.json();

    const userId = String(body.user_id || "").trim();
    const newPassword = String(body.new_password || "");

    if (!userId || !newPassword) {
      return NextResponse.json(
        {
          error: "Vui lòng cung cấp tài khoản và mật khẩu mới.",
        },
        { status: 400 }
      );
    }

    if (newPassword.length < 8) {
      return NextResponse.json(
        {
          error: "Mật khẩu mới phải có ít nhất 8 ký tự.",
        },
        { status: 400 }
      );
    }

    const {
      data: targetUser,
      error: targetError,
    } = await auth.adminClient
      .from("profiles")
      .select("id, role")
      .eq("id", userId)
      .maybeSingle();

    if (targetError || !targetUser) {
      return NextResponse.json(
        { error: "Không tìm thấy tài khoản." },
        { status: 404 }
      );
    }

    if (targetUser.role !== "recruiter") {
      return NextResponse.json(
        {
          error: "Chỉ được đổi mật khẩu tài khoản Recruiter.",
        },
        { status: 403 }
      );
    }

    const {
      error: updateError,
    } = await auth.adminClient.auth.admin.updateUserById(
      userId,
      { password: newPassword }
    );

    if (updateError) {
      return NextResponse.json(
        { error: updateError.message },
        { status: 400 }
      );
    }

    return NextResponse.json({
      success: true,
      message: "Đổi mật khẩu nhân viên thành công.",
    });
  } catch (error) {
    const message =
      error instanceof Error ? error.message : "Lỗi máy chủ.";

    console.error("Admin users PATCH error:", error);

    return NextResponse.json(
      { error: message },
      { status: 500 }
    );
  }
}
