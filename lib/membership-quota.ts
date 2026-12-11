import { NextRequest, NextResponse } from "next/server";
import { randomUUID } from "crypto";
import {
  extractBearerToken,
  getAnonSupabase,
  getServiceSupabase,
} from "@/lib/server-auth";

export type AiFeature = "cv_analysis" | "job_match" | "chat_message";

export type QuotaResult = {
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
  userId?: string | null;
  role?: "admin" | "recruiter" | "candidate" | null;
};

const VISITOR_COOKIE = "dcareer_visitor_id";
const UNLIMITED_QUOTA = 1000000000;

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
    const service = getServiceSupabase();
    const rawToken = extractBearerToken(request);

    let userId: string | null = null;
    let visitorId: string | null = null;
    let visitorCookie: string | undefined;

    if (rawToken === "") {
      return {
        success: false,
        status: 401,
        error: "Thông tin đăng nhập không hợp lệ. Vui lòng đăng nhập lại.",
      };
    }

    if (rawToken) {
      const authClient = getAnonSupabase();
      const { data, error } = await authClient.auth.getUser(rawToken);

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

      const role = String(profile?.role || "").trim().toLowerCase();

      // Nhân sự nội bộ (Admin & Recruiter) được sử dụng không giới hạn trong công cụ tuyển dụng.
      if (role === "admin" || role === "recruiter") {
        const now = new Date();
        const periodStart = new Date(
          Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), 1)
        ).toISOString();
        const resetAt = new Date(
          Date.UTC(now.getUTCFullYear(), now.getUTCMonth() + 1, 1)
        ).toISOString();

        return {
          success: true,
          status: 200,
          userId,
          role,
          quota: {
            allowed: true,
            plan: "pro",
            feature,
            limit: UNLIMITED_QUOTA,
            used: 0,
            remaining: UNLIMITED_QUOTA,
            period_start: periodStart,
            reset_at: resetAt,
          },
        };
      }

      if (role !== "candidate") {
        return {
          success: false,
          status: 403,
          error: "Tài khoản chưa được cấp quyền sử dụng tính năng AI.",
        };
      }
    } else {
      const existingVisitorId = request.cookies.get(VISITOR_COOKIE)?.value;

      if (isUuid(existingVisitorId)) {
        visitorId = existingVisitorId;
      } else {
        visitorId = randomUUID();
        visitorCookie = visitorId;
      }
    }

    const { data, error } = await service.rpc("consume_membership_quota", {
      p_user_id: userId,
      p_visitor_id: visitorId,
      p_feature: feature,
    });

    if (error) {
      console.error("[D-CAREER] Quota RPC error:", error);
      throw error;
    }

    return {
      success: true,
      status: 200,
      quota: data as QuotaResult,
      visitorCookie,
      userId,
      role: userId ? "candidate" : null,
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
