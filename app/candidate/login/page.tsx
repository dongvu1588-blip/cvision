"use client";

import Link from "next/link";
import { FormEvent, useEffect, useState } from "react";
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
  const [forgotMode, setForgotMode] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  useEffect(() => {
    let active = true;

    async function checkExistingSession() {
      const {
        data: { session },
      } = await supabase.auth.getSession();

      if (!active || !session?.user) return;

      const { data: profile } = await supabase
        .from("profiles")
        .select("role")
        .eq("id", session.user.id)
        .maybeSingle();

      if (!active) return;

      const role = String(profile?.role || "").trim().toLowerCase();
      if (role === "admin" || role === "recruiter") {
        router.replace("/admin/dashboard");
      } else if (role === "candidate") {
        router.replace("/candidate/dashboard");
      }
    }

    void checkExistingSession();

    return () => {
      active = false;
    };
  }, [router]);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setLoading(true);
    setError("");
    setNotice("");

    try {
      const { data, error: loginError } =
        await supabase.auth.signInWithPassword({
          email: email.trim().toLowerCase(),
          password,
        });

      if (loginError || !data.user) {
        setError(
          loginError?.message === "Invalid login credentials"
            ? "Email hoặc mật khẩu chưa chính xác."
            : loginError?.message || "Không thể đăng nhập."
        );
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

      const role = String(profile.role || "").trim().toLowerCase();

      if (!ROLE_LABELS[role]) {
        setError(
          "Tài khoản chưa được cấp quyền sử dụng D-CAREER. Vui lòng liên hệ quản trị viên."
        );
        await supabase.auth.signOut();
        return;
      }

      if (role === "admin" || role === "recruiter") {
        router.replace("/admin/dashboard");
      } else {
        router.replace("/candidate/dashboard");
      }
      router.refresh();
    } catch (err) {
      console.error("Login error:", err);
      setError("Có lỗi xảy ra khi đăng nhập. Vui lòng thử lại.");
    } finally {
      setLoading(false);
    }
  }

  async function handleForgotPassword(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!email.trim()) {
      setError("Vui lòng nhập địa chỉ email tài khoản.");
      return;
    }

    setLoading(true);
    setError("");
    setNotice("");

    try {
      const redirectUrl = `${window.location.origin}/admin/reset-password`;
      const { error: resetError } = await supabase.auth.resetPasswordForEmail(
        email.trim().toLowerCase(),
        { redirectTo: redirectUrl }
      );

      if (resetError) {
        throw new Error(resetError.message);
      }

      setNotice(
        "Nếu email đã đăng ký trên D-CAREER, liên kết đặt lại mật khẩu đã được gửi vào hộp thư của bạn (kiểm tra cả mục Thư rác/Spam)."
      );
      setForgotMode(false);
    } catch (err) {
      setError(
        err instanceof Error
          ? "Không thể gửi email khôi phục: " + err.message
          : "Đã xảy ra lỗi khi gửi yêu cầu khôi phục."
      );
    } finally {
      setLoading(false);
    }
  }

  return (
    <main className="flex min-h-screen items-center justify-center bg-gradient-to-br from-emerald-50 via-white to-sky-50 px-4 py-10">
      <section className="w-full max-w-md rounded-3xl border border-slate-200 bg-white p-7 shadow-xl shadow-slate-200/50 sm:p-9">
        <Link
          href="/"
          className="inline-flex items-center gap-1.5 text-sm font-semibold text-emerald-700 hover:text-emerald-800"
        >
          ← Về trang chủ D-CAREER
        </Link>

        <p className="mt-6 text-xs font-bold uppercase tracking-[0.2em] text-emerald-700">
          D-CAREER ACCOUNT
        </p>

        <h1 className="mt-2 text-3xl font-black text-slate-900">
          {forgotMode ? "Khôi phục mật khẩu" : "Đăng nhập"}
        </h1>

        <p className="mt-2 text-sm leading-6 text-slate-500">
          {forgotMode
            ? "Nhập email đăng nhập của bạn để nhận đường dẫn tạo mật khẩu mới."
            : "Một tài khoản duy nhất cho Ứng viên, Recruiter và Quản trị viên trên hệ thống D-CAREER."}
        </p>

        <form
          onSubmit={forgotMode ? handleForgotPassword : handleSubmit}
          className="mt-6 space-y-4"
        >
          <label className="block text-sm font-semibold text-slate-700">
            Email
            <input
              type="email"
              required
              autoComplete="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              className="mt-2 w-full rounded-xl border border-slate-300 px-4 py-3 font-normal text-slate-800 outline-none transition focus:border-emerald-600 focus:ring-4 focus:ring-emerald-50"
              placeholder="Nhập email tài khoản"
            />
          </label>

          {!forgotMode && (
            <label className="block text-sm font-semibold text-slate-700">
              <div className="flex items-center justify-between">
                <span>Mật khẩu</span>
                <button
                  type="button"
                  onClick={() => {
                    setForgotMode(true);
                    setError("");
                    setNotice("");
                  }}
                  className="text-xs font-bold text-emerald-700 hover:underline"
                >
                  Quên mật khẩu?
                </button>
              </div>
              <input
                type="password"
                required
                autoComplete="current-password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                className="mt-2 w-full rounded-xl border border-slate-300 px-4 py-3 font-normal text-slate-800 outline-none transition focus:border-emerald-600 focus:ring-4 focus:ring-emerald-50"
                placeholder="Nhập mật khẩu"
              />
            </label>
          )}

          {error && (
            <p
              role="alert"
              className="rounded-xl border border-red-100 bg-red-50 p-3 text-sm text-red-700"
            >
              {error}
            </p>
          )}

          {notice && (
            <p
              role="status"
              className="rounded-xl border border-emerald-200 bg-emerald-50 p-3 text-sm text-emerald-800"
            >
              {notice}
            </p>
          )}

          <button
            type="submit"
            disabled={loading}
            className="w-full rounded-xl bg-emerald-700 px-4 py-3.5 font-bold text-white shadow-md shadow-emerald-700/15 transition hover:bg-emerald-800 disabled:opacity-60"
          >
            {loading
              ? "Đang xử lý..."
              : forgotMode
                ? "Gửi liên kết khôi phục →"
                : "Đăng nhập →"}
          </button>

          {forgotMode && (
            <button
              type="button"
              onClick={() => {
                setForgotMode(false);
                setError("");
              }}
              className="w-full py-2 text-sm font-semibold text-slate-500 hover:text-emerald-700"
            >
              ← Quay lại đăng nhập
            </button>
          )}
        </form>

        <p className="mt-6 text-center text-sm text-slate-600">
          Chưa có tài khoản ứng viên?{" "}
          <Link
            className="font-bold text-emerald-700 hover:underline"
            href="/candidate/register"
          >
            Đăng ký miễn phí
          </Link>
        </p>
      </section>
    </main>
  );
}
