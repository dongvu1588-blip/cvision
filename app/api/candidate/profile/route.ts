import { NextRequest, NextResponse } from "next/server";
import { createClient } from "@supabase/supabase-js";

function clientsForToken(token: string) {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const anon = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  const service = process.env.SUPABASE_SERVICE_ROLE_KEY;

  if (!url || !anon || !service) throw new Error("Supabase chưa được cấu hình.");

  const authClient = createClient(url, anon, {
    auth: { persistSession: false, autoRefreshToken: false },
    global: { headers: { Authorization: `Bearer ${token}` } },
  });
  const adminClient = createClient(url, service, {
    auth: { persistSession: false, autoRefreshToken: false },
  });

  return { authClient, adminClient };
}

async function authenticate(request: NextRequest) {
  const authorization = request.headers.get("authorization") || "";
  const token = authorization.startsWith("Bearer ") ? authorization.slice(7) : "";
  if (!token) return null;

  const { authClient, adminClient } = clientsForToken(token);
  const { data, error } = await authClient.auth.getUser(token);
  if (error || !data.user) return null;

  return { user: data.user, adminClient };
}

export async function GET(request: NextRequest) {
  try {
    const auth = await authenticate(request);
    if (!auth) {
      return NextResponse.json({ error: "Phiên đăng nhập không hợp lệ." }, { status: 401 });
    }

    const { data, error } = await auth.adminClient
      .from("profiles")
      .select("id, full_name, role, phone, birth_date, address, avatar_url, created_at")
      .eq("id", auth.user.id)
      .maybeSingle();

    if (error) throw error;

    if (!data) {
      return NextResponse.json({ error: "Không tìm thấy hồ sơ tài khoản." }, { status: 404 });
    }

    if (data.role !== "candidate") {
      return NextResponse.json({ error: "Tài khoản không có quyền ứng viên." }, { status: 403 });
    }

    return NextResponse.json({ profile: { ...data, email: auth.user.email ?? "" } });
  } catch (error) {
    console.error("Candidate profile GET error:", error);
    return NextResponse.json({ error: "Không thể tải hồ sơ." }, { status: 500 });
  }
}

export async function PATCH(request: NextRequest) {
  try {
    const auth = await authenticate(request);
    if (!auth) {
      return NextResponse.json({ error: "Phiên đăng nhập không hợp lệ." }, { status: 401 });
    }

    const { data: existing, error: existingError } = await auth.adminClient
      .from("profiles")
      .select("id, role")
      .eq("id", auth.user.id)
      .maybeSingle();

    if (existingError) throw existingError;
    if (!existing || existing.role !== "candidate") {
      return NextResponse.json({ error: "Không có quyền cập nhật hồ sơ ứng viên." }, { status: 403 });
    }

    const body = await request.json();
    const full_name = String(body.full_name ?? "").trim().slice(0, 200);
    const phone = String(body.phone ?? "").trim().slice(0, 50) || null;
    const address = String(body.address ?? "").trim().slice(0, 500) || null;
    const birth_date = body.birth_date ? String(body.birth_date) : null;

    if (!full_name) {
      return NextResponse.json({ error: "Họ tên không được để trống." }, { status: 400 });
    }

    if (birth_date && !/^\d{4}-\d{2}-\d{2}$/.test(birth_date)) {
      return NextResponse.json({ error: "Ngày sinh không hợp lệ." }, { status: 400 });
    }

    const { data, error } = await auth.adminClient
      .from("profiles")
      .update({ full_name, phone, address, birth_date })
      .eq("id", auth.user.id)
      .select("id, full_name, role, phone, birth_date, address, avatar_url, created_at")
      .single();

    if (error) throw error;

    return NextResponse.json({ profile: { ...data, email: auth.user.email ?? "" } });
  } catch (error) {
    console.error("Candidate profile PATCH error:", error);
    return NextResponse.json({ error: "Không thể lưu hồ sơ." }, { status: 500 });
  }
}
