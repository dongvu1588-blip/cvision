
import { NextRequest, NextResponse } from "next/server";
import { createClient } from "@supabase/supabase-js";
import { randomUUID } from "crypto";

export type AiFeature =
  | "cv_analysis"
  | "job_match"
  | "chat_message";

type QuotaResult = {
  allowed: boolean;
  plan: "free" | "student" | "pro";
  feature: AiFeature;
  limit: number;
  used: number;
  remaining: number;
  period_start: string;
  reset_at: string;
};

type QuotaAccess = {
  success: boolean;
  status: number;
  error?: string;
  quota?: QuotaResult;
  visitorCookie?: string;
};

const VISITOR_COOKIE = "dcareer_visitor_id";

function getServiceClient() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;

  if (!url || !serviceKey) {
    throw new Error("SUPABASE_SERVER_ENV_MISSING");
  }

  return createClient(url, serviceKey, {
    auth: {
      autoRefreshToken: false,
      persistSession: false,
    },
  });
}

function getAuthClient() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const anonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;

  if (!url || !anonKey) {
    throw new Error("SUPABASE_AUTH_ENV_MISSING");
  }

  return createClient(url, anonKey, {
    auth: {
      autoRefreshToken: false,
      persistSession: false,
    },
  });
}

function isUuid(value: string | undefined): value is string {
  return Boolean(
    value &&
      /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(
        value
      )
  );
}

export async function consumeAiQuota(
  request: NextRequest,
  feature: AiFeature
): Promise<QuotaAccess> {
  try {
    const service = getServiceClient();

    const authorization = request.headers.get("authorization");
    const token = authorization?.startsWith("Bearer ")
      ? authorization.slice(7).trim()
      : null;

    let userId: string | null = null;
    let visitorId: string | null = null;
    let visitorCookie: string | undefined;

    if (authorization && !token) {
      return {
        success: false,
        status: 401,
        error: "Thông tin đăng nhập không hợp lệ. Vui lòng đăng nhập lại.",
      };
    }

    if (token) {
      const authClient = getAuthClient();
      const { data, error } = await authClient.auth.getUser(token);

      if (error || !data.user) {
        return {
          success: false,
          status: 401,
          error: "Phiên đăng nhập đã hết hạn. Vui lòng đăng nhập lại.",
        };
      }

      userId = data.user.id;

      const { data: profile, error: profileError } = await service
        .from("profiles")
        .select("id, role")
        .eq("id", userId)
        .maybeSingle();

      if (profileError) {
        throw profileError;
      }

      if (!profile || profile.role !== "candidate") {
        return {
          success: false,
          status: 403,
          error: "Tính năng AI dành cho tài khoản ứng viên.",
        };
      }
    } else {
      const existingVisitorId =
        request.cookies.get(VISITOR_COOKIE)?.value;

      if (isUuid(existingVisitorId)) {
        visitorId = existingVisitorId;
      } else {
        visitorId = randomUUID();
        visitorCookie = visitorId;
      }
    }

    const { data, error } = await service.rpc(
      "consume_membership_quota",
      {
        p_user_id: userId,
        p_visitor_id: visitorId,
        p_feature: feature,
      }
    );

    if (error) {
      console.error("[D-CAREER] Quota RPC error:", error);
      throw error;
    }

    return {
      success: true,
      status: 200,
      quota: data as QuotaResult,
      visitorCookie,
    };
  } catch (error) {
    console.error("[D-CAREER] Membership quota error:", error);

    return {
      success: false,
      status: 500,
      error: "Không thể kiểm tra hạn mức AI. Vui lòng thử lại sau.",
    };
  }
}

export function attachVisitorCookie(
  response: NextResponse,
  visitorCookie?: string
) {
  if (visitorCookie) {
    response.cookies.set(VISITOR_COOKIE, visitorCookie, {
      httpOnly: true,
      secure: process.env.NODE_ENV === "production",
      sameSite: "lax",
      path: "/",
      maxAge: 60 * 60 * 24 * 365,
    });
  }

  return response;
}
