import { NextRequest } from "next/server";
import { createClient, SupabaseClient, User } from "@supabase/supabase-js";

export type AppRole = "admin" | "recruiter" | "candidate";

export type ActiveMembership = {
  id: string;
  plan: "free" | "student" | "pro";
  billing_cycle: "monthly" | "yearly" | null;
  status: string;
  start_at: string | null;
  end_at: string | null;
};

export function getServiceSupabase(): SupabaseClient {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const serviceKey =
    process.env.SUPABASE_SERVICE_ROLE_KEY || process.env.SUPABASE_SECRET_KEY;

  if (!url || !serviceKey) {
    throw new Error("SUPABASE_SERVER_ENV_MISSING");
  }

  return createClient(url, serviceKey, {
    auth: {
      autoRefreshToken: false,
      persistSession: false,
      detectSessionInUrl: false,
    },
  });
}

export function getAnonSupabase(): SupabaseClient {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const anonKey =
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY ||
    process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;

  if (!url || !anonKey) {
    throw new Error("SUPABASE_AUTH_ENV_MISSING");
  }

  return createClient(url, anonKey, {
    auth: {
      autoRefreshToken: false,
      persistSession: false,
      detectSessionInUrl: false,
    },
  });
}

export function extractBearerToken(request: NextRequest): string | null {
  const authorization = request.headers.get("authorization");
  if (!authorization) return null;
  if (!authorization.startsWith("Bearer ")) return "";
  return authorization.slice(7).trim();
}

export async function verifyBearerUser(request: NextRequest): Promise<
  | {
      authenticated: false;
      hasInvalidHeader: boolean;
      status: 401 | 403 | 500;
      error: string;
    }
  | {
      authenticated: true;
      user: User;
      role: AppRole;
      fullName: string | null;
      serviceClient: SupabaseClient;
    }
> {
  const token = extractBearerToken(request);

  if (token === null) {
    return {
      authenticated: false,
      hasInvalidHeader: false,
      status: 401,
      error: "Bạn chưa đăng nhập.",
    };
  }

  if (!token) {
    return {
      authenticated: false,
      hasInvalidHeader: true,
      status: 401,
      error: "Thông tin đăng nhập không hợp lệ. Vui lòng đăng nhập lại.",
    };
  }

  try {
    const authClient = getAnonSupabase();
    const serviceClient = getServiceSupabase();

    const { data, error } = await authClient.auth.getUser(token);
    if (error || !data.user) {
      return {
        authenticated: false,
        hasInvalidHeader: true,
        status: 401,
        error: "Phiên đăng nhập đã hết hạn. Vui lòng đăng nhập lại.",
      };
    }

    const { data: profile, error: profileError } = await serviceClient
      .from("profiles")
      .select("id, full_name, role")
      .eq("id", data.user.id)
      .maybeSingle();

    if (profileError) {
      console.error("[D-CAREER] Profile lookup error:", profileError);
      return {
        authenticated: false,
        hasInvalidHeader: false,
        status: 500,
        error: "Không thể xác minh quyền tài khoản.",
      };
    }

    const role = String(profile?.role || "").trim().toLowerCase();
    if (role !== "admin" && role !== "recruiter" && role !== "candidate") {
      return {
        authenticated: false,
        hasInvalidHeader: false,
        status: 403,
        error: "Tài khoản chưa được cấp quyền truy cập hệ thống.",
      };
    }

    return {
      authenticated: true,
      user: data.user,
      role,
      fullName: profile?.full_name ?? null,
      serviceClient,
    };
  } catch (err) {
    console.error("[D-CAREER] Auth verification error:", err);
    return {
      authenticated: false,
      hasInvalidHeader: false,
      status: 500,
      error: "Máy chủ chưa cấu hình đầy đủ xác thực.",
    };
  }
}

export async function verifyStaffRequest(
  request: NextRequest,
  allowedRoles: AppRole[] = ["admin", "recruiter"]
) {
  const result = await verifyBearerUser(request);
  if (!result.authenticated) {
    return {
      ok: false as const,
      status: result.status,
      error: result.error,
    };
  }

  if (!allowedRoles.includes(result.role)) {
    return {
      ok: false as const,
      status: 403 as const,
      error: "Chức năng này chỉ dành cho nhân sự nội bộ D-CAREER.",
    };
  }

  return {
    ok: true as const,
    user: result.user,
    role: result.role,
    fullName: result.fullName,
    serviceClient: result.serviceClient,
  };
}

export async function getActiveUserMembership(
  serviceClient: SupabaseClient,
  userId: string
): Promise<ActiveMembership> {
  const nowIso = new Date().toISOString();

  const { data: rows, error } = await serviceClient
    .from("membership_subscriptions")
    .select("id, plan, billing_cycle, status, start_at, end_at, created_at")
    .eq("user_id", userId)
    .eq("status", "active")
    .order("created_at", { ascending: false })
    .limit(5);

  if (error) {
    console.warn("[D-CAREER] Membership lookup warning:", error.message);
  }

  const active = (rows || []).find((row) => {
    if (!row.end_at) return true;
    return row.end_at > nowIso;
  });

  if (!active) {
    return {
      id: "free-default",
      plan: "free",
      billing_cycle: null,
      status: "active",
      start_at: null,
      end_at: null,
    };
  }

  const normalizedPlan = String(active.plan || "free").toLowerCase();
  const plan: "free" | "student" | "pro" =
    normalizedPlan === "pro"
      ? "pro"
      : normalizedPlan === "student"
        ? "student"
        : "free";

  const cycle =
    active.billing_cycle === "monthly" || active.billing_cycle === "yearly"
      ? active.billing_cycle
      : null;

  return {
    id: String(active.id),
    plan,
    billing_cycle: cycle,
    status: String(active.status || "active"),
    start_at: active.start_at || null,
    end_at: active.end_at || null,
  };
}
