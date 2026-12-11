
import { NextRequest, NextResponse } from "next/server";
import { createClient } from "@supabase/supabase-js";
import {
  BillingCycle,
  getPlanPriceVnd,
  MembershipPlanId,
} from "@/lib/membership-plans";

function getAdminClient() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;

  const serviceKey =
    process.env.SUPABASE_SERVICE_ROLE_KEY ||
    process.env.SUPABASE_SECRET_KEY;

  if (!url || !serviceKey) {
    throw new Error(
      "Thiếu cấu hình Supabase URL hoặc Service Role/Secret Key trên server."
    );
  }

  return createClient(url, serviceKey, {
    auth: {
      persistSession: false,
      autoRefreshToken: false,
      detectSessionInUrl: false,
    },
  });
}

async function verifyAdmin(request: NextRequest) {
  const authorization = request.headers.get("authorization") || "";

  if (!authorization.startsWith("Bearer ")) {
    return {
      error: "Bạn chưa đăng nhập.",
      status: 401 as const,
    };
  }

  const token = authorization.slice(7).trim();

  if (!token) {
    return {
      error: "Token đăng nhập không hợp lệ.",
      status: 401 as const,
    };
  }

  const adminClient = getAdminClient();

  const { data, error } = await adminClient.auth.getUser(token);

  if (error || !data.user) {
    return {
      error: "Phiên đăng nhập không hợp lệ hoặc đã hết hạn.",
      status: 401 as const,
    };
  }

  const { data: profile, error: profileError } = await adminClient
    .from("profiles")
    .select("id, role")
    .eq("id", data.user.id)
    .maybeSingle();

  if (profileError) {
    console.error("Verify admin profile error:", profileError);

    return {
      error: "Không thể kiểm tra quyền quản trị trong profiles.",
      status: 500 as const,
    };
  }

  if (profile?.role !== "admin") {
    return {
      error: "Chỉ Admin mới được quản lý gói thành viên.",
      status: 403 as const,
    };
  }

  return {
    adminClient,
    user: data.user,
  };
}

function addBillingPeriod(
  start: Date,
  cycle: "monthly" | "yearly"
) {
  const end = new Date(start);

  if (cycle === "monthly") {
    const originalDay = end.getUTCDate();

    end.setUTCDate(1);
    end.setUTCMonth(end.getUTCMonth() + 1);

    const lastDay = new Date(
      Date.UTC(
        end.getUTCFullYear(),
        end.getUTCMonth() + 1,
        0
      )
    ).getUTCDate();

    end.setUTCDate(Math.min(originalDay, lastDay));
  } else {
    const originalMonth = end.getUTCMonth();
    const originalDay = end.getUTCDate();

    end.setUTCDate(1);
    end.setUTCFullYear(end.getUTCFullYear() + 1);
    end.setUTCMonth(originalMonth);

    const lastDay = new Date(
      Date.UTC(
        end.getUTCFullYear(),
        originalMonth + 1,
        0
      )
    ).getUTCDate();

    end.setUTCDate(Math.min(originalDay, lastDay));
  }

  return end;
}

async function getAllAuthUsers(
  adminClient: ReturnType<typeof getAdminClient>
) {
  const users = new Map<string, string>();

  for (let page = 1; page <= 100; page++) {
    const { data, error } = await adminClient.auth.admin.listUsers({
      page,
      perPage: 100,
    });

    if (error) {
      throw new Error(
        `Không thể lấy email từ Supabase Auth: ${error.message}`
      );
    }

    for (const user of data.users) {
      users.set(user.id, user.email || "");
    }

    if (data.users.length < 100) {
      break;
    }
  }

  return users;
}

// GET: Lấy danh sách khách hàng và gói thành viên.
export async function GET(request: NextRequest) {
  try {
    const auth = await verifyAdmin(request);

    if ("error" in auth) {
      return NextResponse.json(
        { error: auth.error },
        { status: auth.status }
      );
    }

    const { adminClient } = auth;

    const {
      data: profiles,
      error: profileError,
    } = await adminClient
      .from("profiles")
      .select("id, full_name, role")
      .eq("role", "candidate")
      .order("full_name", { ascending: true });

    if (profileError) {
      console.error("Load candidate profiles error:", profileError);

      throw new Error(
        `Không thể tải hồ sơ khách hàng: ${profileError.message}`
      );
    }

    const {
      data: subscriptions,
      error: subscriptionError,
    } = await adminClient
      .from("membership_subscriptions")
      .select(
        "id, user_id, plan, billing_cycle, status, start_at, end_at, created_at"
      )
      .order("created_at", { ascending: false });

    if (subscriptionError) {
      console.error("Load memberships error:", subscriptionError);

      throw new Error(
        `Không thể tải dữ liệu gói thành viên: ${subscriptionError.message}`
      );
    }

    const authUsers = await getAllAuthUsers(adminClient);

    // Lấy gói mới nhất của từng khách hàng.
    const latestByUser = new Map<
      string,
      (typeof subscriptions)[number]
    >();

    for (const subscription of subscriptions || []) {
      if (!latestByUser.has(subscription.user_id)) {
        latestByUser.set(subscription.user_id, subscription);
      }
    }

    const customers = (profiles || []).map((profile) => ({
      id: profile.id,
      full_name: profile.full_name || "",
      role: profile.role,
      email: authUsers.get(profile.id) || "",
      membership: latestByUser.get(profile.id) || null,
    }));

    return NextResponse.json(
      {
        success: true,
        customers,
        total: customers.length,
      },
      {
        status: 200,
        headers: {
          "Cache-Control": "no-store, max-age=0",
        },
      }
    );
  } catch (error) {
    console.error("Admin memberships GET error:", error);

    return NextResponse.json(
      {
        error:
          error instanceof Error
            ? error.message
            : "Không thể tải danh sách khách hàng.",
      },
      { status: 500 }
    );
  }
}

// POST: Admin cấp gói thành viên cho khách hàng.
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

    const userId = String(body.user_id || "").trim();
    const plan = String(body.plan || "").toLowerCase();
    const billingCycle = String(body.billing_cycle || "").toLowerCase();

    if (!userId || !["student", "pro"].includes(plan)) {
      return NextResponse.json(
        {
          error:
            "Vui lòng chọn khách hàng và gói STUDENT hoặc PRO.",
        },
        { status: 400 }
      );
    }

    if (!["monthly", "yearly"].includes(billingCycle)) {
      return NextResponse.json(
        { error: "Chu kỳ gói không hợp lệ." },
        { status: 400 }
      );
    }

    const { adminClient } = auth;

    // Chỉ cấp gói cho tài khoản có role candidate.
    const {
      data: customer,
      error: customerError,
    } = await adminClient
      .from("profiles")
      .select("id, role")
      .eq("id", userId)
      .maybeSingle();

    if (customerError) {
      throw new Error(
        `Không thể kiểm tra tài khoản khách hàng: ${customerError.message}`
      );
    }

    if (!customer || customer.role !== "candidate") {
      return NextResponse.json(
        {
          error:
            "Không tìm thấy tài khoản khách hàng hợp lệ. Tài khoản cần có role = candidate.",
        },
        { status: 404 }
      );
    }

    const now = new Date();

    const endAt = addBillingPeriod(
      now,
      billingCycle as "monthly" | "yearly"
    );

    const appliedPriceVnd = getPlanPriceVnd(
      plan as MembershipPlanId,
      billingCycle as BillingCycle
    );

    const {
      data: subscription,
      error: insertError,
    } = await adminClient
      .from("membership_subscriptions")
      .insert({
        user_id: userId,
        plan,
        billing_cycle: billingCycle,
        status: "active",
        start_at: now.toISOString(),
        end_at: endAt.toISOString(),
        assigned_by: auth.user.id,
      })
      .select()
      .single();

    if (insertError) {
      throw new Error(
        `Không thể lưu gói thành viên: ${insertError.message}`
      );
    }

    return NextResponse.json(
      {
        success: true,
        message: `Đã cấp gói ${plan.toUpperCase()} thành công.`,
        applied_price_vnd: appliedPriceVnd,
        subscription,
      },
      { status: 201 }
    );
  } catch (error) {
    console.error("Admin memberships POST error:", error);

    return NextResponse.json(
      {
        error:
          error instanceof Error
            ? error.message
            : "Không thể cấp gói thành viên.",
      },
      { status: 500 }
    );
  }
}
