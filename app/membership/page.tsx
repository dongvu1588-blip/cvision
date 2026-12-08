
"use client";

import Link from "next/link";
import { useState } from "react";
import SiteLogo from "@/components/SiteLogo";

type Billing = "monthly" | "yearly";

const plans = [
  {
    id: "free",
    name: "FREE",
    subtitle: "Bắt đầu khám phá D-CAREER",
    monthly: 0,
    yearly: 0,
    featured: false,
    features: [
      "Tìm kiếm và khám phá việc làm",
      "Trải nghiệm phân tích CV AI cơ bản",
      "Khám phá định hướng nghề nghiệp",
      "Sử dụng Career Mentor AI giới hạn",
    ],
    limits: "Hạn mức AI cơ bản",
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
      "Phân tích CV AI nâng cao",
      "Gợi ý việc làm phù hợp với hồ sơ",
      "Career Mentor AI mở rộng",
      "Định hướng nghề nghiệp cá nhân hóa",
      "Lưu nhiều phiên bản CV",
    ],
    limits: "Hạn mức AI cao hơn FREE",
  },
  {
    id: "pro",
    name: "PRO",
    subtitle: "Dành cho người muốn phát triển sự nghiệp",
    monthly: 39000,
    yearly: 390000,
    featured: false,
    features: [
      "Tất cả quyền lợi gói STUDENT",
      "Phân tích CV và JD chuyên sâu",
      "Career Mentor AI nâng cao",
      "Lộ trình phát triển nghề nghiệp",
      "Ưu tiên hạn mức sử dụng AI",
      "Công cụ tối ưu CV chuyên sâu",
    ],
    limits: "Hạn mức AI cao nhất trong 3 gói",
  },
];

function money(value: number) {
  return new Intl.NumberFormat("vi-VN").format(value) + "đ";
}

export default function MembershipPage() {
  const [billing, setBilling] = useState<Billing>("monthly");

  return (
    <main className="min-h-screen bg-slate-50 text-slate-900">
      <header className="border-b border-slate-200 bg-white">
        <div className="mx-auto flex max-w-7xl items-center justify-between px-4 py-4 sm:px-6 lg:px-8">
          <Link href="/" aria-label="D-CAREER - Trang chủ">
            <SiteLogo size="large" />
          </Link>

          <nav className="flex items-center gap-3 text-sm font-semibold">
            <Link
              href="/"
              className="hidden text-slate-600 hover:text-emerald-700 sm:inline"
            >
              Trang chủ
            </Link>

            <Link
              href="/candidate/login"
              className="rounded-xl border border-slate-200 px-4 py-2.5 text-slate-700 hover:border-emerald-300 hover:text-emerald-700"
            >
              Đăng nhập
            </Link>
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

          <div className="mt-8 inline-flex rounded-2xl border border-white/15 bg-black/15 p-1.5">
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
      </section>

      <section className="mx-auto max-w-7xl px-4 py-12 sm:px-6 sm:py-16 lg:px-8">
        <div className="grid items-stretch gap-6 lg:grid-cols-3">
          {plans.map((plan) => {
            const price =
              billing === "monthly" ? plan.monthly : plan.yearly;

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
                  <p className="text-sm font-black tracking-[0.18em] text-emerald-700">
                    {plan.name}
                  </p>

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

                <Link
                  href={`/candidate/register?plan=${plan.id}`}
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
              </article>
            );
          })}
        </div>

        <div className="mx-auto mt-12 max-w-3xl rounded-2xl border border-amber-200 bg-amber-50 p-5 text-center">
          <p className="text-sm font-bold text-amber-900">
            Thông tin về thanh toán
          </p>

          <p className="mt-1 text-sm leading-6 text-amber-800">
            Đây là bảng giá dự kiến. Chức năng thanh toán trực tuyến và kích
            hoạt quyền lợi trả phí chưa được bật; bạn chưa bị thu tiền khi
            chọn gói ở giai đoạn này.
          </p>
        </div>
      </section>

      <footer className="border-t border-slate-200 bg-white px-4 py-8 text-center text-sm text-slate-500">
        © 2026 D-CAREER. Đồng hành cùng hành trình phát triển sự nghiệp.
      </footer>
    </main>
  );
}
