
import { NextRequest, NextResponse } from "next/server";
import { createClient } from "@supabase/supabase-js";

const ALLOWED_ROLES = ["admin", "recruiter", "candidate"] as const;

type UserRole = (typeof ALLOWED_ROLES)[number];

function getClients(token: string) {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const anonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;

  if (!url || !anonKey || !serviceKey) {
    throw new Error("Supabase chưa được cấu hình đầy đủ.");
  }

  const authClient = createClient(url, anonKey, {
    auth: {
      persistSession: false,
      autoRefreshToken: false,
    },
    global: {
      headers: {
        Authorization: `Bearer ${token}`,
      },
    },
  });

  const adminClient = createClient(url, serviceKey, {
    auth: {
      persistSession: false,
      autoRefreshToken: false,
    },
  });

  return { authClient, adminClient };
}

async function authenticate(request: NextRequest) {
  const authorization = request.headers.get("authorization") || "";

  if (!authorization.startsWith("Bearer ")) {
    return null;
  }

  const token = authorization.slice(7).trim();

  if (!token) return null;

  const { authClient, adminClient } = getClients(token);

  // Xác minh token với Supabase Auth.
  const { data, error } = await authClient.auth.getUser(token);

  if (error || !data.user) {
    return null;
  }

  return {
    user: data.user,
    adminClient,
  };
}

async function getUserProfile(
  auth: NonNullable<Awaited<ReturnType<typeof authenticate>>>
) {
  const { data, error } = await auth.adminClient
    .from("profiles")
    .select(
      "id, full_name, role, phone, birth_date, address, avatar_url, created_at"
    )
    .eq("id", auth.user.id)
    .maybeSingle();

  if (error) {
    console.error("Profile database error:", error);
    throw error;
  }

  if (!data) {
    return {
      profile: null,
      error: "Không tìm thấy hồ sơ tài khoản trong D-CAREER.",
      status: 404,
    };
  }

  const role = String(data.role || "").trim().toLowerCase();

  if (!ALLOWED_ROLES.includes(role as UserRole)) {
    return {
      profile: null,
      error: `Tài khoản chưa được cấp quyền sử dụng D-CAREER. Vai trò hiện tại: ${role || "chưa xác định"}.`,
      status: 403,
    };
  }

  return {
    profile: {
      ...data,
      role,
      email: auth.user.email ?? "",
    },
    error: null,
    status: 200,
  };
}

// GET: Lấy hồ sơ của tài khoản đang đăng nhập.
export async function GET(request: NextRequest) {
  try {
    const auth = await authenticate(request);

    if (!auth) {
      return NextResponse.json(
        { error: "Phiên đăng nhập không hợp lệ. Vui lòng đăng nhập lại." },
        { status: 401 }
      );
    }

    const result = await getUserProfile(auth);

    if (!result.profile) {
      return NextResponse.json(
        { error: result.error },
        { status: result.status }
      );
    }

    return NextResponse.json({
      success: true,
      profile: result.profile,
    });
  } catch (error) {
    console.error("D-CAREER profile GET error:", error);

    return NextResponse.json(
      { error: "Không thể tải hồ sơ tài khoản." },
      { status: 500 }
    );
  }
}

// PATCH: Cập nhật hồ sơ của chính tài khoản đang đăng nhập.
export async function PATCH(request: NextRequest) {
  try {
    const auth = await authenticate(request);

    if (!auth) {
      return NextResponse.json(
        { error: "Phiên đăng nhập không hợp lệ. Vui lòng đăng nhập lại." },
        { status: 401 }
      );
    }

    const result = await getUserProfile(auth);

    if (!result.profile) {
      return NextResponse.json(
        { error: result.error },
        { status: result.status }
      );
    }

    const body = await request.json();

    const full_name = String(body.full_name ?? "")
      .trim()
      .slice(0, 200);

    const phone =
      String(body.phone ?? "").trim().slice(0, 50) || null;

    const address =
      String(body.address ?? "").trim().slice(0, 500) || null;

    const birth_date = body.birth_date
      ? String(body.birth_date)
      : null;

    if (!full_name) {
      return NextResponse.json(
        { error: "Họ tên không được để trống." },
        { status: 400 }
      );
    }

    if (birth_date && !/^\d{4}-\d{2}-\d{2}$/.test(birth_date)) {
      return NextResponse.json(
        { error: "Ngày sinh không hợp lệ." },
        { status: 400 }
      );
    }

    // Không cho phép người dùng tự thay đổi role.
    // Chỉ cập nhật hồ sơ của chính tài khoản đang đăng nhập.
    const { data, error } = await auth.adminClient
      .from("profiles")
      .update({
        full_name,
        phone,
        address,
        birth_date,
      })
      .eq("id", auth.user.id)
      .select(
        "id, full_name, role, phone, birth_date, address, avatar_url, created_at"
      )
      .single();

    if (error) {
      console.error("Profile update error:", error);
      throw error;
    }

    return NextResponse.json({
      success: true,
      profile: {
        ...data,
        email: auth.user.email ?? "",
      },
      message: "Cập nhật hồ sơ thành công.",
    });
  } catch (error) {
    console.error("D-CAREER profile PATCH error:", error);

    return NextResponse.json(
      { error: "Không thể cập nhật hồ sơ tài khoản." },
      { status: 500 }
    );
  }
}
