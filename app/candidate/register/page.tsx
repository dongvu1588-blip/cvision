"use client";

import Link from "next/link";
import { FormEvent, useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { supabase } from "@/lib/supabase";

export default function CandidateRegisterPage() {
  const router = useRouter();
  const [fullName, setFullName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [selectedPlan, setSelectedPlan] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const planParam = params.get("plan")?.toLowerCase();
    if (planParam && ["free", "student", "pro"].includes(planParam)) {
      setSelectedPlan(planParam.toUpperCase());
    }

    let active = true;
    supabase.auth.getSession().then(({ data: { session } }) => {
      if (active && session?.user) {
        router.replace("/candidate/dashboard");
      }
    });

    return () => {
      active = false;
    };
  }, [router]);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError("");
    setSuccess("");

    if (password.length < 8) {
      setError("Mật khẩu cần có ít nhất 8 ký tự.");
      return;
    }
    if (password !== confirmPassword) {
      setError("Mật khẩu xác nhận không khớp.");
      return;
    }

    setLoading(true);
    try {
      const response = await fetch("/api/candidate/register", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ fullName, email, password }),
      });
      const result = await response.json();

      if (!response.ok) throw new Error(result.error || "Đăng ký thất bại.");

      if (result.requiresEmailConfirmation) {
        setSuccess(
          result.message ||
            "Vui lòng kiểm tra email để xác nhận tài khoản trước khi đăng nhập."
        );
      } else {
        setSuccess(result.message || "Đăng ký thành công.");
        router.push("/candidate/login");
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : "Có lỗi xảy ra.");
    } finally {
      setLoading(false);
    }
  }

  return (
    <main className="flex min-h-screen items-center justify-center bg-gradient-to-br from-emerald-50 via-white to-sky-50 px-4 py-10">
      <section className="w-full max-w-md rounded-3xl border border-slate-200 bg-white p-7 shadow-xl shadow-slate-200/50 sm:p-9">
        <Link
          href="/"
          className="text-sm font-semibold text-emerald-700 hover:text-emerald-800"
        >
          ← Về trang chủ D-CAREER
        </Link>

        <div className="mt-6 flex flex-wrap items-center gap-2">
          <p className="text-xs font-bold uppercase tracking-[0.2em] text-emerald-700">
            Candidate Portal
          </p>
          {selectedPlan && (
            <span className="rounded-full bg-emerald-100 px-2.5 py-0.5 text-[11px] font-extrabold text-emerald-800">
              Gói quan tâm: {selectedPlan}
            </span>
          )}
        </div>

        <h1 className="mt-2 text-3xl font-black text-slate-900">
          Tạo tài khoản
        </h1>
        <p className="mt-2 text-sm text-slate-500">
          Bắt đầu quản lý hồ sơ, lưu lịch sử phân tích AI và phát triển sự
          nghiệp cùng D-CAREER.
        </p>

        <form onSubmit={handleSubmit} className="mt-6 space-y-4">
          <label className="block text-sm font-semibold text-slate-700">
            Họ và tên *
            <input
              required
              maxLength={200}
              value={fullName}
              onChange={(e) => setFullName(e.target.value)}
              placeholder="Nhập họ và tên đầy đủ"
              className="mt-2 w-full rounded-xl border border-slate-300 px-4 py-3 font-normal text-slate-800 outline-none focus:border-emerald-600 focus:ring-4 focus:ring-emerald-50"
            />
          </label>
          <label className="block text-sm font-semibold text-slate-700">
            Email *
            <input
              type="email"
              required
              autoComplete="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="example@gmail.com"
              className="mt-2 w-full rounded-xl border border-slate-300 px-4 py-3 font-normal text-slate-800 outline-none focus:border-emerald-600 focus:ring-4 focus:ring-emerald-50"
            />
          </label>
          <label className="block text-sm font-semibold text-slate-700">
            Mật khẩu (tối thiểu 8 ký tự) *
            <input
              type="password"
              required
              minLength={8}
              autoComplete="new-password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="••••••••"
              className="mt-2 w-full rounded-xl border border-slate-300 px-4 py-3 font-normal text-slate-800 outline-none focus:border-emerald-600 focus:ring-4 focus:ring-emerald-50"
            />
          </label>
          <label className="block text-sm font-semibold text-slate-700">
            Nhập lại mật khẩu *
            <input
              type="password"
              required
              minLength={8}
              autoComplete="new-password"
              value={confirmPassword}
              onChange={(e) => setConfirmPassword(e.target.value)}
              placeholder="••••••••"
              className="mt-2 w-full rounded-xl border border-slate-300 px-4 py-3 font-normal text-slate-800 outline-none focus:border-emerald-600 focus:ring-4 focus:ring-emerald-50"
            />
          </label>
          {error && (
            <p
              role="alert"
              className="rounded-xl border border-red-100 bg-red-50 p-3 text-sm text-red-700"
            >
              {error}
            </p>
          )}
          {success && (
            <p
              role="status"
              className="rounded-xl border border-emerald-200 bg-emerald-50 p-3 text-sm text-emerald-800"
            >
              {success}
            </p>
          )}
          <button
            disabled={loading}
            className="w-full rounded-xl bg-emerald-700 px-4 py-3.5 font-bold text-white shadow-md shadow-emerald-700/15 transition hover:bg-emerald-800 disabled:opacity-60"
          >
            {loading ? "Đang tạo tài khoản..." : "Đăng ký tài khoản →"}
          </button>
        </form>

        <p className="mt-6 text-center text-sm text-slate-600">
          Đã có tài khoản?{" "}
          <Link
            className="font-bold text-emerald-700 hover:underline"
            href="/candidate/login"
          >
            Đăng nhập
          </Link>
        </p>
      </section>
    </main>
  );
}
