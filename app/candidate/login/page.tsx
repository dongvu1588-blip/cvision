
"use client";

import Link from "next/link";
import { FormEvent, useState } from "react";
import { useRouter } from "next/navigation";
import { supabase } from "@/lib/supabase";

const ROLE_LABELS: Record<string, string> = {
  admin: "Quản trị viên",
  recruiter: "Nhân viên tuyển dụng",
  candidate: "Ứng viên",
};

export default function CandidateLoginPage() {
  const router = useRouter();

  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setLoading(true);
    setError("");

    try {
      const { data, error: loginError } =
        await supabase.auth.signInWithPassword({
          email: email.trim().toLowerCase(),
          password,
        });

      if (loginError || !data.user) {
        setError(loginError?.message || "Không thể đăng nhập.");
        return;
      }

      const { data: profile, error: profileError } = await supabase
        .from("profiles")
        .select("role")
        .eq("id", data.user.id)
        .maybeSingle();

      if (profileError) {
        setError("Không thể kiểm tra quyền tài khoản. Vui lòng thử lại.");
        await supabase.auth.signOut();
        return;
      }

      if (!profile) {
        setError(
          "Tài khoản chưa có hồ sơ D-CAREER. Vui lòng liên hệ quản trị viên."
        );
        await supabase.auth.signOut();
        return;
      }

      const role = String(profile.role || "").toLowerCase();

      if (!ROLE_LABELS[role]) {
        setError(
          "Tài khoản chưa được cấp quyền sử dụng D-CAREER. Vui lòng liên hệ quản trị viên."
        );
        await supabase.auth.signOut();
        return;
      }

      // Admin, Recruiter và Candidate dùng chung một tài khoản.
      // Quyền thực tế vẫn được xác định bởi role trong Database.
      router.replace("/candidate/dashboard");
      router.refresh();
    } catch (err) {
      console.error("Login error:", err);
      setError("Có lỗi xảy ra khi đăng nhập. Vui lòng thử lại.");
    } finally {
      setLoading(false);
    }
  }

  return (
    <main className="flex min-h-screen items-center justify-center bg-slate-50 px-4 py-10">
      <section className="w-full max-w-md rounded-3xl border border-slate-200 bg-white p-7 shadow-sm sm:p-9">
        <Link
          href="/"
          className="text-sm font-semibold text-emerald-700"
        >
          ← D-CAREER
        </Link>

        <p className="mt-7 text-xs font-bold uppercase tracking-[0.2em] text-emerald-700">
          D-CAREER ACCOUNT
        </p>

        <h1 className="mt-2 text-3xl font-black text-slate-900">
          Đăng nhập
        </h1>

        <p className="mt-2 text-sm leading-6 text-slate-500">
          Sử dụng tài khoản D-CAREER hiện có để truy cập hệ thống.
          Admin, Recruiter và ứng viên không cần tạo tài khoản riêng.
        </p>

        <form onSubmit={handleSubmit} className="mt-7 space-y-4">
          <label className="block text-sm font-semibold text-slate-700">
            Email
            <input
              type="email"
              required
              autoComplete="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              className="mt-2 w-full rounded-xl border border-slate-300 px-4 py-3 font-normal outline-none focus:border-emerald-600"
              placeholder="Nhập email"
            />
          </label>

          <label className="block text-sm font-semibold text-slate-700">
            Mật khẩu
            <input
              type="password"
              required
              autoComplete="current-password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              className="mt-2 w-full rounded-xl border border-slate-300 px-4 py-3 font-normal outline-none focus:border-emerald-600"
              placeholder="Nhập mật khẩu"
            />
          </label>

          {error && (
            <p
              role="alert"
              className="rounded-xl bg-red-50 p-3 text-sm text-red-700"
            >
              {error}
            </p>
          )}

          <button
            type="submit"
            disabled={loading}
            className="w-full rounded-xl bg-emerald-700 px-4 py-3 font-bold text-white hover:bg-emerald-800 disabled:opacity-60"
          >
            {loading ? "Đang đăng nhập..." : "Đăng nhập"}
          </button>
        </form>

        <p className="mt-6 text-center text-sm text-slate-600">
          Chưa có tài khoản ứng viên?{" "}
          <Link
            className="font-bold text-emerald-700"
            href="/candidate/register"
          >
            Đăng ký
          </Link>
        </p>
      </section>
    </main>
  );
}
