"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import SiteLogo from "@/components/SiteLogo";
import PublicAuthActions from "@/components/PublicAuthActions";
import { supabase } from "@/lib/supabase";
import {
  BillingCycle,
  formatVnd,
  MEMBERSHIP_PLANS,
  MembershipPlanConfig,
  MembershipPlanId,
} from "@/lib/membership-plans";

const CONTACT_PHONE = "0865023960";
const CONTACT_ZALO = "https://zalo.me/0865023960";

export default function MembershipPage() {
  const [billing, setBilling] = useState<BillingCycle>("monthly");
  const [userEmail, setUserEmail] = useState<string | null>(null);
  const [currentPlan, setCurrentPlan] = useState<MembershipPlanId>("free");
  const [endAt, setEndAt] = useState<string | null>(null);
  const [selectedUpgrade, setSelectedUpgrade] =
    useState<MembershipPlanConfig | null>(null);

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
              href="/ai-interview"
              className="hidden text-emerald-700 hover:text-emerald-800 sm:inline"
            >
              🎙️ AI Interview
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
            D-CAREER MEMBERSHIP · BAO GỒM AI INTERVIEW
          </span>

          <h1 className="mt-6 text-4xl font-black tracking-tight sm:text-5xl lg:text-6xl">
            Đầu tư nhỏ, phát triển{" "}
            <span className="text-emerald-300">sự nghiệp lớn</span>
          </h1>

          <p className="mx-auto mt-5 max-w-2xl text-base leading-7 text-emerald-50/85 sm:text-lg">
            Sở hữu trọn bộ công cụ AI Phân tích CV, Career Mentor và{" "}
            <strong className="text-white">D-CAREER AI Interview</strong> – Mô
            phỏng phỏng vấn tuyển dụng thực chiến.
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
                <span className="ml-1 text-emerald-600">Tiết kiệm</span>
              </button>
            </div>
          </div>
        </div>
      </section>

      <section className="mx-auto max-w-7xl px-4 py-12 sm:px-6 sm:py-16 lg:px-8">
        <div className="grid items-stretch gap-6 lg:grid-cols-3">
          {MEMBERSHIP_PLANS.map((plan) => {
            const price = billing === "monthly" ? plan.monthly : plan.yearly;
            const isCurrentUserPlan =
              Boolean(userEmail) && currentPlan === plan.id;

            // Giữ nguyên danh sách quyền lợi gốc, đồng thời nổi bật quyền lợi AI Interview mới
            const standardFeatures = plan.features.filter(
              (f) => !f.startsWith("AI Interview –")
            );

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
                      {formatVnd(price)}
                    </span>

                    {price > 0 && (
                      <span className="pb-1 text-sm text-slate-500">
                        /{billing === "monthly" ? "tháng" : "năm"}
                      </span>
                    )}
                  </div>

                  {billing === "yearly" && plan.id !== "free" && (
                    <p className="mt-2 text-xs font-semibold text-emerald-700">
                      Tương đương {formatVnd(Math.round(price / 12))}/tháng
                    </p>
                  )}
                </div>

                {/* QUYỀN LỢI NỔI BẬT MỚI: AI INTERVIEW */}
                <div
                  className={`mt-6 rounded-2xl border p-4 ${
                    plan.id === "free"
                      ? "border-slate-200 bg-slate-50"
                      : "border-emerald-200 bg-emerald-50/70"
                  }`}
                >
                  <div className="flex items-center gap-2">
                    <span className="rounded-md bg-emerald-700 px-2 py-0.5 text-[10px] font-extrabold uppercase tracking-wider text-white">
                      MỚI · AI INTERVIEW
                    </span>
                  </div>
                  <p className="mt-2 text-xs font-semibold leading-5 text-slate-800">
                    AI Interview – Mô phỏng phỏng vấn tuyển dụng bằng AI, đánh
                    giá câu trả lời và nhận báo cáo năng lực.
                  </p>
                  <p
                    className={`mt-1.5 text-xs font-extrabold ${
                      plan.id === "free"
                        ? "text-slate-600"
                        : "text-emerald-800"
                    }`}
                  >
                    ✦ {plan.aiInterviewBenefit}
                  </p>
                </div>

                <div className="my-6 h-px bg-slate-100" />

                <p className="mb-4 text-sm font-bold text-slate-800">
                  Quyền lợi bao gồm
                </p>

                <ul className="flex-1 space-y-3">
                  {standardFeatures.map((feature) => (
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
                      href="/ai-interview"
                      className="mt-5 inline-flex min-h-12 items-center justify-center rounded-xl border border-emerald-200 bg-emerald-50 px-5 py-3 text-sm font-extrabold text-emerald-800 transition hover:bg-emerald-100"
                    >
                      ✓ Đang sử dụng · Vào AI Interview
                    </Link>
                  ) : plan.id === "free" ? (
                    <Link
                      href="/ai-interview"
                      className="mt-5 inline-flex min-h-12 items-center justify-center rounded-xl border border-slate-200 bg-white px-5 py-3 text-sm font-extrabold text-slate-700 transition hover:bg-slate-50"
                    >
                      Trải nghiệm AI Interview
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
            Thông tin về thanh toán & quyền lợi lịch sử
          </p>

          <p className="mt-1 text-sm leading-6 text-amber-800">
            Các gói đã kích hoạt trước đây giữ nguyên giá trị lịch sử và thời
            hạn hiệu lực. Thành viên nâng cấp mới gói STUDENT hoặc PRO được mở
            khóa đầy đủ quyền lợi <strong>D-CAREER AI Interview</strong>.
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
                  YÊU CẦU NÂNG CẤP THÀNH VIÊN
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
                {billing === "monthly" ? "Theo tháng" : "Theo năm"}
              </p>
              <p className="mt-1">
                <strong>Số tiền thanh toán:</strong>{" "}
                <span className="font-extrabold text-emerald-800">
                  {formatVnd(
                    billing === "monthly"
                      ? selectedUpgrade.monthly
                      : selectedUpgrade.yearly
                  )}
                </span>
              </p>
              <p className="mt-1 text-xs text-emerald-800">
                ✓ Bao gồm quyền sử dụng D-CAREER AI Interview theo quyền lợi
                thành viên
              </p>
            </div>

            <p className="mt-4 text-sm leading-6 text-slate-600">
              Nhắn tin xác nhận email tài khoản qua Zalo tư vấn để Quản trị viên
              D-CAREER đối soát và kích hoạt gói{" "}
              <strong>{selectedUpgrade.name}</strong> ngay trên tài khoản của
              bạn.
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
