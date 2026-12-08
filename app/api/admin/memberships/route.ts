
import { NextRequest, NextResponse } from "next/server";
import { createClient } from "@supabase/supabase-js";

function getClients() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const anonKey =
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY ||
    process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
  const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;

  if (!url || !anonKey || !serviceKey) {
    throw new Error("Thiếu cấu hình Supabase server.");
  }

  return {
    authClient: createClient(url, anonKey, {
      auth: { persistSession: false, autoRefreshToken: false },
    }),
    adminClient: createClient(url, serviceKey, {
      auth: { persistSession: false, autoRefreshToken: false },
    }),
  };
}

async function verifyAdmin(request: NextRequest) {
  const authorization = request.headers.get("authorization") || "";
  const token = authorization.startsWith("Bearer ")
    ? authorization.slice(7)
    : "";

  if (!token) {
    return { error: "Bạn chưa đăng nhập.", status: 401 as const };
  }

  const { authClient, adminClient } = getClients();
  const { data, error } = await authClient.auth.getUser(token);

  if (error || !data.user) {
    return { error: "Phiên đăng nhập không hợp lệ.", status: 401 as const };
  }

  const { data: profile, error: profileError } = await adminClient
    .from("profiles")
    .select("id, role")
    .eq("id", data.user.id)
    .maybeSingle();

  if (profileError || profile?.role !== "admin") {
    return {
      error: "Chỉ Admin mới được quản lý gói thành viên.",
      status: 403 as const,
    };
  }

  return { adminClient, user: data.user };
}

function addBillingPeriod(start: Date, cycle: "monthly" | "yearly") {
  const end = new Date(start);

  if (cycle === "monthly") {
    end.setUTCMonth(end.getUTCMonth() + 1);
  } else {
    end.setUTCFullYear(end.getUTCFullYear() + 1);
  }

  return end;
}

export async function GET(request: NextRequest) {
  try {
    const auth = await verifyAdmin(request);

    if ("error" in auth) {
      return NextResponse.json(
        { error: auth.error },
        { status: auth.status }
      );
    }

    const { data: profiles, error: profileError } = await auth.adminClient
      .from("profiles")
      .select("id, full_name, role")
      .eq("role", "candidate")
      .order("full_name", { ascending: true });

    if (profileError) throw profileError;

    const { data: subscriptions, error: subscriptionError } =
      await auth.adminClient
        .from("membership_subscriptions")
        .select("*")
        .order("created_at", { ascending: false });

    if (subscriptionError) throw subscriptionError;

    const authUsers = new Map<string, string>();

    for (let page = 1; page <= 20; page++) {
      const { data, error } = await auth.adminClient.auth.admin.listUsers({
        page,
        perPage: 100,
      });

      if (error) throw error;

      for (const user of data.users) {
        authUsers.set(user.id, user.email || "");
      }

      if (data.users.length < 100) break;
    }

    const latestByUser = new Map<string, (typeof subscriptions)[number]>();

    for (const subscription of subscriptions || []) {
      if (!latestByUser.has(subscription.user_id)) {
        latestByUser.set(subscription.user_id, subscription);
      }
    }

    const customers = (profiles || []).map((profile) => ({
      ...profile,
      email: authUsers.get(profile.id) || "",
      membership: latestByUser.get(profile.id) || null,
    }));

    return NextResponse.json({ customers });
  } catch (error) {
    console.error("Admin memberships GET error:", error);

    return NextResponse.json(
      {
        error: error instanceof Error
          ? error.message
          : "Không thể tải danh sách khách hàng.",
      },
      { status: 500 }
    );
  }
}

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
        { error: "Vui lòng chọn khách hàng và gói STUDENT hoặc PRO." },
        { status: 400 }
      );
    }

    if (!["monthly", "yearly"].includes(billingCycle)) {
      return NextResponse.json(
        { error: "Chu kỳ gói không hợp lệ." },
        { status: 400 }
      );
    }

    const { data: customer, error: customerError } = await auth.adminClient
      .from("profiles")
      .select("id, role")
      .eq("id", userId)
      .maybeSingle();

    if (customerError) throw customerError;

    if (!customer || customer.role !== "candidate") {
      return NextResponse.json(
        { error: "Không tìm thấy tài khoản khách hàng hợp lệ." },
        { status: 404 }
      );
    }

    const now = new Date();
    const endAt = addBillingPeriod(
      now,
      billingCycle as "monthly" | "yearly"
    );

    const { data: subscription, error: insertError } =
      await auth.adminClient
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

    if (insertError) throw insertError;

    return NextResponse.json(
      {
        success: true,
        message: `Đã cấp gói ${plan.toUpperCase()} thành công.`,
        subscription,
      },
      { status: 201 }
    );
  } catch (error) {
    console.error("Admin memberships POST error:", error);

    return NextResponse.json(
      {
        error: error instanceof Error
          ? error.message
          : "Không thể cấp gói thành viên.",
      },
      { status: 500 }
    );
  }
}
