"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import SiteLogo from "@/components/SiteLogo";
import PublicAuthActions from "@/components/PublicAuthActions";
import { supabase } from "@/lib/supabase";

type Billing = "monthly" | "yearly";

type PlanItem = {
  id: "free" | "student" | "pro";
  name: string;
  subtitle: string;
  monthly: number;
  yearly: number;
  featured: boolean;
  features: string[];
  limits: string;
};

const CONTACT_PHONE = "0865023960";
const CONTACT_ZALO = "https://zalo.me/0865023960";

const plans: PlanItem[] = [
  {
    id: "free",
    name: "FREE",
    subtitle: "Bắt đầu khám phá D-CAREER",
    monthly: 0,
    yearly: 0,
    featured: false,
    features: [
      "Tìm kiếm, lọc và lưu việc làm yêu thích",
      "Trải nghiệm phân tích CV AI cơ bản",
      "Làm bài trắc nghiệm hướng nghiệp RIASEC",
      "Sử dụng Career Mentor AI giới hạn",
    ],
    limits: "Hạn mức AI khởi đầu hàng tháng",
  },
  {
    id: "student",
    name: "STUDENT",
    subtitle: "Dành cho sinh viên và người mới đi làm",
    monthly: 19000,
    yearly: 190000,
    featured: true,
    features: [
      "Tất cả quyền lợi gói FREE",
      "Hạn mức Phân tích CV & Khớp việc làm AI mở rộng",
      "Cố vấn Career Mentor & Phân tích Skill Gap chi tiết",
      "Định hướng lộ trình phát triển 30 – 90 ngày",
      "Lưu lịch sử đánh giá & theo dõi hồ sơ ứng tuyển",
    ],
    limits: "Hạn mức AI mở rộng cho sinh viên",
  },
  {
    id: "pro",
    name: "PRO",
    subtitle: "Dành cho người muốn bứt phá sự nghiệp",
    monthly: 39000,
    yearly: 390000,
    featured: false,
    features: [
      "Tất cả quyền lợi gói STUDENT",
      "Hạn mức sử dụng AI cao nhất trên toàn hệ thống",
      "Phân tích & dịch thuật CV đa ngôn ngữ chuyên sâu",
      "Cố vấn lộ trình thăng tiến 1 – 3 năm cùng AI",
      "Ưu tiên hỗ trợ tư vấn hồ sơ từ đội ngũ D-CAREER",
    ],
    limits: "Hạn mức AI tối đa & ưu tiên hỗ trợ",
  },
];

function money(value: number) {
  return new Intl.NumberFormat("vi-VN").format(value) + "đ";
}

export default function MembershipPage() {
  const [billing, setBilling] = useState<Billing>("monthly");
  const [userEmail, setUserEmail] = useState<string | null>(null);
  const [currentPlan, setCurrentPlan] = useState<"free" | "student" | "pro">(
    "free"
  );
  const [endAt, setEndAt] = useState<string | null>(null);
  const [selectedUpgrade, setSelectedUpgrade] = useState<PlanItem | null>(null);

  useEffect(() => {
    let active = true;

    async function loadSessionPlan() {
      const {
        data: { session },
      } = await supabase.auth.getSession();

      if (!active || !session?.user) return;

      setUserEmail(session.user.email || null);

      try {
        const res = await fetch("/api/candidate/membership", {
          headers: {
            Authorization: `Bearer ${session.access_token}`,
          },
          cache: "no-store",
        });
        const data = await res.json();
        if (active && res.ok && data.success && data.membership) {
          setCurrentPlan(data.membership.plan || "free");
          setEndAt(data.membership.end_at || null);
        }
      } catch {
        // Ignore
      }
    }

    void loadSessionPlan();

    return () => {
      active = false;
    };
  }, []);

  return (
    <main className="min-h-screen bg-slate-50 text-slate-900">
      <header className="border-b border-slate-200 bg-white">
        <div className="mx-auto flex max-w-7xl items-center justify-between px-4 py-4 sm:px-6 lg:px-8">
          <Link href="/" aria-label="D-CAREER - Trang chủ">
            <SiteLogo size="large" />
          </Link>

          <nav className="flex items-center gap-4 text-sm font-semibold">
            <Link
              href="/"
              className="hidden text-slate-600 hover:text-emerald-700 sm:inline"
            >
              Trang chủ
            </Link>
            <Link
              href="/jobs"
              className="hidden text-slate-600 hover:text-emerald-700 sm:inline"
            >
              Việc làm
            </Link>
            <PublicAuthActions variant="emerald" />
          </nav>
        </div>
      </header>

      <section className="relative overflow-hidden bg-gradient-to-br from-emerald-950 via-emerald-900 to-teal-800 px-4 py-16 text-white sm:py-20">
        <div className="pointer-events-none absolute -right-24 -top-32 h-96 w-96 rounded-full bg-emerald-400/15 blur-3xl" />
        <div className="pointer-events-none absolute -bottom-40 -left-20 h-96 w-96 rounded-full bg-cyan-300/10 blur-3xl" />

        <div className="relative mx-auto max-w-4xl text-center">
          <span className="inline-flex rounded-full border border-emerald-200/25 bg-white/10 px-4 py-2 text-xs font-bold tracking-[0.2em] text-emerald-100">
            D-CAREER MEMBERSHIP
          </span>

          <h1 className="mt-6 text-4xl font-black tracking-tight sm:text-5xl lg:text-6xl">
            Đầu tư nhỏ, phát triển{" "}
            <span className="text-emerald-300">sự nghiệp lớn</span>
          </h1>

          <p className="mx-auto mt-5 max-w-2xl text-base leading-7 text-emerald-50/85 sm:text-lg">
            Chọn gói công cụ phù hợp để phân tích CV, khám phá nghề nghiệp và
            phát triển bản thân cùng AI.
          </p>

          {userEmail && (
            <div className="mt-5 inline-flex flex-wrap items-center justify-center gap-2 rounded-full border border-emerald-300/30 bg-emerald-900/60 px-4 py-2 text-xs font-semibold text-emerald-100">
              <span>Tài khoản: {userEmail}</span>
              <span>·</span>
              <span className="font-extrabold text-white">
                Gói hiện tại: {currentPlan.toUpperCase()}
              </span>
              {endAt && (
                <span>
                  (đến {new Date(endAt).toLocaleDateString("vi-VN")})
                </span>
              )}
            </div>
          )}

          <div className="mt-8 flex justify-center">
            <div className="inline-flex rounded-2xl border border-white/15 bg-black/15 p-1.5">
              <button
                type="button"
                onClick={() => setBilling("monthly")}
                aria-pressed={billing === "monthly"}
                className={`rounded-xl px-5 py-3 text-sm font-bold transition ${
                  billing === "monthly"
                    ? "bg-white text-emerald-900 shadow"
                    : "text-white/80 hover:text-white"
                }`}
              >
                Theo tháng
              </button>

              <button
                type="button"
                onClick={() => setBilling("yearly")}
                aria-pressed={billing === "yearly"}
                className={`rounded-xl px-5 py-3 text-sm font-bold transition ${
                  billing === "yearly"
                    ? "bg-white text-emerald-900 shadow"
                    : "text-white/80 hover:text-white"
                }`}
              >
                Theo năm{" "}
                <span className="ml-1 text-emerald-600">Tiết kiệm 2 tháng</span>
              </button>
            </div>
          </div>
        </div>
      </section>

      <section className="mx-auto max-w-7xl px-4 py-12 sm:px-6 sm:py-16 lg:px-8">
        <div className="grid items-stretch gap-6 lg:grid-cols-3">
          {plans.map((plan) => {
            const price = billing === "monthly" ? plan.monthly : plan.yearly;
            const isCurrentUserPlan =
              Boolean(userEmail) && currentPlan === plan.id;

            return (
              <article
                key={plan.id}
                className={`relative flex flex-col rounded-3xl border bg-white p-6 shadow-sm transition hover:-translate-y-1 hover:shadow-xl sm:p-8 ${
                  plan.featured
                    ? "border-emerald-500 ring-2 ring-emerald-500/15 lg:scale-[1.03]"
                    : "border-slate-200"
                }`}
              >
                {plan.featured && (
                  <span className="absolute -top-3 left-1/2 -translate-x-1/2 rounded-full bg-emerald-600 px-4 py-1.5 text-xs font-extrabold text-white shadow">
                    ĐƯỢC ĐỀ XUẤT
                  </span>
                )}

                <div>
                  <div className="flex items-center justify-between gap-2">
                    <p className="text-sm font-black tracking-[0.18em] text-emerald-700">
                      {plan.name}
                    </p>
                    {isCurrentUserPlan && (
                      <span className="rounded-full bg-emerald-100 px-3 py-1 text-[11px] font-extrabold text-emerald-800">
                        GÓI ĐANG DÙNG
                      </span>
                    )}
                  </div>

                  <p className="mt-2 min-h-10 text-sm leading-6 text-slate-500">
                    {plan.subtitle}
                  </p>

                  <div className="mt-6 flex items-end gap-2">
                    <span className="text-4xl font-black tracking-tight text-slate-950">
                      {money(price)}
                    </span>

                    {price > 0 && (
                      <span className="pb-1 text-sm text-slate-500">
                        /{billing === "monthly" ? "tháng" : "năm"}
                      </span>
                    )}
                  </div>

                  {billing === "yearly" && plan.id !== "free" && (
                    <p className="mt-2 text-xs font-semibold text-emerald-700">
                      Tương đương {money(Math.round(price / 12))}/tháng
                    </p>
                  )}
                </div>

                <div className="my-7 h-px bg-slate-100" />

                <p className="mb-4 text-sm font-bold text-slate-800">
                  Quyền lợi bao gồm
                </p>

                <ul className="flex-1 space-y-3">
                  {plan.features.map((feature) => (
                    <li
                      key={feature}
                      className="flex gap-3 text-sm leading-6 text-slate-600"
                    >
                      <span className="mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-emerald-50 text-xs font-black text-emerald-700">
                        ✓
                      </span>
                      {feature}
                    </li>
                  ))}
                </ul>

                <p className="mt-6 rounded-xl bg-slate-50 px-3 py-2.5 text-xs font-medium text-slate-500">
                  {plan.limits}
                </p>

                {userEmail ? (
                  isCurrentUserPlan ? (
                    <Link
                      href="/candidate/dashboard"
                      className="mt-5 inline-flex min-h-12 items-center justify-center rounded-xl border border-emerald-200 bg-emerald-50 px-5 py-3 text-sm font-extrabold text-emerald-800 transition hover:bg-emerald-100"
                    >
                      ✓ Đang sử dụng · Vào Dashboard
                    </Link>
                  ) : plan.id === "free" ? (
                    <Link
                      href="/candidate/dashboard"
                      className="mt-5 inline-flex min-h-12 items-center justify-center rounded-xl border border-slate-200 bg-white px-5 py-3 text-sm font-extrabold text-slate-700 transition hover:bg-slate-50"
                    >
                      Vào không gian thành viên
                    </Link>
                  ) : (
                    <button
                      type="button"
                      onClick={() => setSelectedUpgrade(plan)}
                      className={`mt-5 inline-flex min-h-12 items-center justify-center rounded-xl px-5 py-3 text-sm font-extrabold transition ${
                        plan.featured
                          ? "bg-emerald-700 text-white shadow-lg shadow-emerald-700/20 hover:bg-emerald-800"
                          : "border border-slate-200 bg-white text-slate-800 hover:border-emerald-300 hover:text-emerald-700"
                      }`}
                    >
                      Nâng cấp lên {plan.name}
                    </button>
                  )
                ) : (
                  <Link
                    href={`/candidate/register?plan=${plan.id}&cycle=${billing}`}
                    className={`mt-5 inline-flex min-h-12 items-center justify-center rounded-xl px-5 py-3 text-sm font-extrabold transition ${
                      plan.featured
                        ? "bg-emerald-700 text-white shadow-lg shadow-emerald-700/20 hover:bg-emerald-800"
                        : "border border-slate-200 bg-white text-slate-800 hover:border-emerald-300 hover:text-emerald-700"
                    }`}
                  >
                    {plan.id === "free"
                      ? "Bắt đầu miễn phí"
                      : `Chọn gói ${plan.name}`}
                  </Link>
                )}
              </article>
            );
          })}
        </div>

        <div className="mx-auto mt-12 max-w-3xl rounded-2xl border border-amber-200 bg-amber-50 p-5 text-center">
          <p className="text-sm font-bold text-amber-900">
            Thông tin kích hoạt gói thành viên
          </p>

          <p className="mt-1 text-sm leading-6 text-amber-800">
            Trong giai đoạn Beta, cổng thanh toán tự động đang được hoàn thiện.
            Thành viên cần nâng cấp gói STUDENT hoặc PRO sẽ được đội ngũ
            D-CAREER hỗ trợ kích hoạt trực tiếp trên tài khoản mà chưa tự động
            trừ phí trực tuyến.
          </p>
        </div>
      </section>

      {/* MODAL NÂNG CẤP CHO THÀNH VIÊN ĐÃ ĐĂNG NHẬP */}
      {selectedUpgrade && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4 backdrop-blur-sm"
          role="dialog"
          aria-modal="true"
          onClick={(e) => {
            if (e.target === e.currentTarget) setSelectedUpgrade(null);
          }}
        >
          <div className="w-full max-w-lg rounded-3xl bg-white p-6 shadow-2xl sm:p-8">
            <div className="flex items-start justify-between gap-4">
              <div>
                <span className="rounded-full bg-emerald-100 px-3 py-1 text-xs font-extrabold text-emerald-800">
                  YÊU CẦU KÍCH HOẠT GÓI
                </span>
                <h2 className="mt-3 text-2xl font-black text-slate-900">
                  Nâng cấp gói {selectedUpgrade.name}
                </h2>
              </div>
              <button
                type="button"
                onClick={() => setSelectedUpgrade(null)}
                className="rounded-full bg-slate-100 px-3 py-1.5 font-bold text-slate-600 hover:bg-slate-200"
              >
                ✕
              </button>
            </div>

            <div className="mt-5 rounded-2xl bg-emerald-50/70 p-4 text-sm text-slate-700">
              <p>
                <strong>Tài khoản:</strong> {userEmail}
              </p>
              <p className="mt-1">
                <strong>Chu kỳ:</strong>{" "}
                {billing === "monthly" ? "Theo tháng" : "Theo năm"} (
                {money(
                  billing === "monthly"
                    ? selectedUpgrade.monthly
                    : selectedUpgrade.yearly
                )}
                )
              </p>
            </div>

            <p className="mt-4 text-sm leading-6 text-slate-600">
              Hệ thống thanh toán trực tuyến đang trong giai đoạn thử nghiệm.
              Bạn chỉ cần nhắn email tài khoản qua Zalo tư vấn để Quản trị viên
              kích hoạt gói <strong>{selectedUpgrade.name}</strong> ngay lập
              tức!
            </p>

            <div className="mt-6 flex flex-col gap-3 sm:flex-row">
              <a
                href={CONTACT_ZALO}
                target="_blank"
                rel="noopener noreferrer"
                className="flex-1 rounded-xl bg-emerald-700 px-5 py-3.5 text-center text-sm font-extrabold text-white transition hover:bg-emerald-800"
              >
                Liên hệ Zalo kích hoạt ({CONTACT_PHONE}) →
              </a>
              <button
                type="button"
                onClick={() => setSelectedUpgrade(null)}
                className="rounded-xl border border-slate-200 px-5 py-3.5 text-sm font-bold text-slate-600 hover:bg-slate-50"
              >
                Đóng
              </button>
            </div>
          </div>
        </div>
      )}

      <footer className="border-t border-slate-200 bg-white px-4 py-8 text-center text-sm text-slate-500">
        © 2026 D-CAREER. Đồng hành cùng hành trình phát triển sự nghiệp.
      </footer>
    </main>
  );
}
