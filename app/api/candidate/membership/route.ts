import { NextRequest, NextResponse } from "next/server";
import {
  getActiveUserMembership,
  verifyBearerUser,
} from "@/lib/server-auth";

export async function GET(request: NextRequest) {
  // Đọc header ngoài khối try/catch để Next.js 16 (cacheComponents) nhận diện Dynamic Route sạch sẽ khi build.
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

    if (auth.role === "admin" || auth.role === "recruiter") {
      return NextResponse.json(
        {
          success: true,
          role: auth.role,
          membership: {
            id: "staff-unlimited",
            plan: "pro",
            billing_cycle: null,
            status: "active",
            start_at: null,
            end_at: null,
          },
        },
        {
          headers: {
            "Cache-Control": "no-store, max-age=0",
          },
        }
      );
    }

    const membership = await getActiveUserMembership(
      auth.serviceClient,
      auth.user.id
    );

    return NextResponse.json(
      {
        success: true,
        role: auth.role,
        membership,
      },
      {
        headers: {
          "Cache-Control": "no-store, max-age=0",
        },
      }
    );
  } catch (error) {
    console.error("[D-CAREER] Candidate membership GET error:", error);
    return NextResponse.json(
      {
        success: false,
        error: "Không thể tải thông tin gói thành viên.",
      },
      { status: 500 }
    );
  }
}
