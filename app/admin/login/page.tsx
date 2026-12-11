
"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import Image from "next/image";
import { useRouter } from "next/navigation";
import { supabase } from "@/lib/supabase";

type UserRole = "admin" | "recruiter" | "candidate";

export default function LoginPage() {
  const router = useRouter();

  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [loading, setLoading] = useState(false);
  const [forgotMode, setForgotMode] = useState(false);
  const [logoUrl, setLogoUrl] = useState<string | null>(null);

  useEffect(() => {
    let active = true;

    async function loadLogo() {
      const { data, error } = await supabase
        .from("site_settings")
        .select("logo_url")
        .eq("id", 1)
        .maybeSingle();

      if (active && !error && data?.logo_url) {
        setLogoUrl(data.logo_url);
      }
    }

    loadLogo();

    return () => {
      active = false;
    };
  }, []);

  async function handleLogin(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();

    if (loading) return;

    setLoading(true);

    let timeoutId: ReturnType<typeof setTimeout> | undefined;

    try {
      const loginPromise = supabase.auth.signInWithPassword({
        email: email.trim().toLowerCase(),
        password,
      });

      const timeoutPromise = new Promise<never>((_, reject) => {
        timeoutId = setTimeout(() => {
          reject(
            new Error(
              "Kết nối Supabase quá thời gian chờ. Vui lòng kiểm tra mạng và thử lại."
            )
          );
        }, 15000);
      });

      const { data, error } = await Promise.race([
        loginPromise,
        timeoutPromise,
      ]);

      if (error || !data.user) {
        alert("Đăng nhập thất bại: " + (error?.message || "Không tìm thấy tài khoản."));
        return;
      }

      // Lấy quyền từ Database, không nhận role từ trình duyệt.
      const { data: profile, error: profileError } = await supabase
        .from("profiles")
        .select("role")
        .eq("id", data.user.id)
        .maybeSingle();

      if (profileError) {
        await supabase.auth.signOut();
        alert("Không thể kiểm tra quyền tài khoản: " + profileError.message);
        return;
      }

      if (!profile) {
        await supabase.auth.signOut();
        alert("Tài khoản chưa có hồ sơ D-CAREER. Vui lòng liên hệ quản trị viên.");
        return;
      }

      const role = String(profile.role || "").trim().toLowerCase();

      if (role === "admin" || role === "recruiter") {
        router.replace("/admin/dashboard");
        router.refresh();
        return;
      }

      if (role === "candidate") {
        router.replace("/candidate/dashboard");
        router.refresh();
        return;
      }

      await supabase.auth.signOut();

      alert(
        "Tài khoản chưa được cấp quyền truy cập D-CAREER. Vui lòng liên hệ quản trị viên."
      );
    } catch (error) {
      const message =
        error instanceof Error
          ? error.message
          : "Đã xảy ra lỗi không xác định.";

      alert("Không thể đăng nhập: " + message);
    } finally {
      if (timeoutId) clearTimeout(timeoutId);
      setLoading(false);
    }
  }

  async function handleForgotPassword(
    e: React.FormEvent<HTMLFormElement>
  ) {
    e.preventDefault();

    if (loading) return;

    if (!email.trim()) {
      alert("Vui lòng nhập email tài khoản của bạn.");
      return;
    }

    setLoading(true);

    try {
      const redirectUrl = `${window.location.origin}/admin/reset-password`;

      const { error } = await supabase.auth.resetPasswordForEmail(
        email.trim().toLowerCase(),
        { redirectTo: redirectUrl }
      );

      if (error) throw new Error(error.message);

      alert(
        "Nếu email đã đăng ký, hệ thống sẽ gửi hướng dẫn khôi phục mật khẩu. Vui lòng kiểm tra hộp thư đến và thư rác."
      );

      setForgotMode(false);
    } catch (error) {
      alert(
        error instanceof Error
          ? "Không thể gửi email khôi phục: " + error.message
          : "Đã xảy ra lỗi. Vui lòng thử lại."
      );
    } finally {
      setLoading(false);
    }
  }

  return (
    <main className="relative flex min-h-screen items-center justify-center overflow-hidden bg-[#07172f] p-4 sm:p-6">
      <div className="absolute inset-0 bg-[linear-gradient(115deg,rgba(3,15,34,0.92),rgba(5,35,76,0.72),rgba(5,20,45,0.84))]" />
      <div className="pointer-events-none absolute -left-32 -top-32 h-96 w-96 rounded-full bg-sky-400/20 blur-3xl" />
      <div className="pointer-events-none absolute -bottom-40 -right-20 h-[500px] w-[500px] rounded-full bg-blue-500/25 blur-3xl" />
      <div className="pointer-events-none absolute inset-0 opacity-20 [background-image:radial-gradient(#7dd3fc_1px,transparent_1px)] [background-size:25px_25px]" />

      <div className="relative z-10 grid w-full max-w-5xl overflow-hidden rounded-[28px] border border-white/25 bg-white shadow-[0_30px_100px_rgba(0,0,0,0.38)] md:grid-cols-[1fr_1.04fr]">
        <section className="relative hidden min-h-[590px] flex-col justify-between overflow-hidden bg-gradient-to-br from-[#079de8] via-[#1260e9] to-[#173fbd] p-10 text-white md:flex lg:p-12">
          <div className="pointer-events-none absolute -right-24 -top-24 h-72 w-72 rounded-full border-[35px] border-white/10" />
          <div className="pointer-events-none absolute -bottom-28 -left-20 h-80 w-80 rounded-full border-[45px] border-white/10" />
          <div className="pointer-events-none absolute inset-0 opacity-15 [background-image:radial-gradient(#ffffff_1px,transparent_1px)] [background-size:22px_22px]" />

          <div className="relative">
            <div className="flex h-[76px] w-[76px] items-center justify-center rounded-[22px] border border-white/80 bg-white p-2.5 shadow-[0_12px_30px_rgba(4,22,75,0.22)] ring-4 ring-white/10">
              {logoUrl ? (
                <div className="relative h-full w-full">
                  <Image
                    src={logoUrl}
                    alt="Logo D-CAREER"
                    fill
                    unoptimized
                    sizes="76px"
                    onError={() => setLogoUrl(null)}
                    className="object-contain"
                  />
                </div>
              ) : (
                <span className="flex h-full w-full items-center justify-center rounded-xl bg-gradient-to-br from-sky-500 to-blue-700 text-3xl font-black text-white">
                  D
                </span>
              )}
            </div>

            <h1 className="mt-6 text-4xl font-black tracking-tight">
              D-CAREER
            </h1>
            <p className="mt-2 text-xs font-bold tracking-[0.32em] text-sky-100">
              CAREER CONNECTION
            </p>
          </div>

          <div className="relative my-12 max-w-md">
            <span className="mb-4 inline-flex items-center gap-2 rounded-full border border-white/25 bg-white/10 px-3 py-1.5 text-[10px] font-bold uppercase tracking-[0.18em] text-sky-50">
              <span className="h-1.5 w-1.5 rounded-full bg-cyan-200" />
              ONE ACCOUNT · ALL SERVICES
            </span>

            <h2 className="text-3xl font-extrabold leading-tight lg:text-[34px]">
              Một tài khoản.
              <span className="mt-1 block text-cyan-200">
                Kết nối toàn diện.
              </span>
            </h2>

            <p className="mt-5 max-w-sm text-sm leading-7 text-blue-100">
              Đăng nhập một lần để truy cập khu vực làm việc nội bộ
              hoặc không gian thành viên theo quyền tài khoản D-CAREER.
            </p>
          </div>

          <div className="relative flex items-center gap-3 border-t border-white/20 pt-6 text-xs text-blue-100">
            <span className="flex h-9 w-9 items-center justify-center rounded-full border border-white/20 bg-white/10 text-base">
              ✦
            </span>
            <span>D-CAREER © 2026 – Kết nối nhân tài và doanh nghiệp.</span>
          </div>
        </section>

        <section className="flex min-h-[590px] items-center justify-center bg-white px-6 py-10 sm:px-10 md:px-12 lg:px-14">
          <form
            onSubmit={forgotMode ? handleForgotPassword : handleLogin}
            className="w-full max-w-md"
          >
            <div className="mb-8">
              <div className="mb-4">
                <Link
                  href="/"
                  className="inline-flex items-center gap-1.5 text-xs font-bold text-sky-600 transition hover:text-blue-700"
                >
                  ← Về trang chủ D-CAREER
                </Link>
              </div>
              <div className="mb-6 flex items-center gap-3 md:hidden">
                <div className="flex h-[58px] w-[58px] items-center justify-center rounded-2xl border border-slate-100 bg-white p-2 shadow-md shadow-slate-200/70">
                  {logoUrl ? (
                    <div className="relative h-full w-full">
                      <Image
                        src={logoUrl}
                        alt="Logo D-CAREER"
                        fill
                        unoptimized
                        sizes="58px"
                        onError={() => setLogoUrl(null)}
                        className="object-contain"
                      />
                    </div>
                  ) : (
                    <span className="flex h-full w-full items-center justify-center rounded-xl bg-gradient-to-br from-sky-500 to-blue-700 text-2xl font-black text-white">
                      D
                    </span>
                  )}
                </div>

                <div>
                  <p className="text-xl font-black tracking-tight text-slate-900">
                    D-CAREER
                  </p>
                  <p className="text-[9px] font-bold tracking-[0.22em] text-blue-600">
                    CAREER CONNECTION
                  </p>
                </div>
              </div>

              <span className="inline-flex items-center gap-2 text-[11px] font-extrabold uppercase tracking-[0.22em] text-sky-600">
                <span className="h-1.5 w-1.5 rounded-full bg-sky-500" />
                D-CAREER ACCOUNT
              </span>

              <h2 className="mt-3 text-3xl font-black tracking-tight text-slate-900 sm:text-[34px]">
                {forgotMode ? "Khôi phục mật khẩu" : "Đăng nhập"}
              </h2>

              <p className="mt-2 text-sm leading-6 text-slate-500">
                {forgotMode
                  ? "Nhập email đăng nhập. D-CAREER sẽ gửi liên kết để bạn đặt lại mật khẩu."
                  : "Sử dụng tài khoản hiện có. Hệ thống sẽ tự chuyển bạn đến khu vực phù hợp với quyền tài khoản."}
              </p>
            </div>

            <div className="space-y-5">
              <div>
                <label className="mb-2 block text-sm font-bold text-slate-700">
                  Email
                </label>
                <input
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="Nhập email tài khoản"
                  autoComplete="username"
                  className="w-full rounded-xl border border-slate-200 bg-slate-50 px-4 py-3.5 text-slate-800 outline-none transition placeholder:text-slate-400 focus:border-sky-400 focus:bg-white focus:ring-4 focus:ring-sky-100"
                />
              </div>

              {!forgotMode && (
                <div>
                  <label className="mb-2 block text-sm font-bold text-slate-700">
                    Mật khẩu
                  </label>
                  <input
                    type="password"
                    required
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="Nhập mật khẩu"
                    autoComplete="current-password"
                    className="w-full rounded-xl border border-slate-200 bg-slate-50 px-4 py-3.5 text-slate-800 outline-none transition placeholder:text-slate-400 focus:border-sky-400 focus:bg-white focus:ring-4 focus:ring-sky-100"
                  />

                  <div className="mt-3 text-right">
                    <button
                      type="button"
                      onClick={() => setForgotMode(true)}
                      className="text-sm font-bold text-sky-600 transition hover:text-blue-700 hover:underline"
                    >
                      Quên mật khẩu?
                    </button>
                  </div>
                </div>
              )}
            </div>

            <button
              type="submit"
              disabled={loading}
              className="mt-7 flex w-full items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-sky-500 to-blue-600 px-5 py-4 font-extrabold text-white shadow-lg shadow-blue-200/70 transition hover:-translate-y-0.5 hover:from-sky-600 hover:to-blue-700 hover:shadow-xl disabled:cursor-not-allowed disabled:opacity-50"
            >
              {loading
                ? "Đang xử lý..."
                : forgotMode
                  ? "Gửi liên kết khôi phục →"
                  : "Đăng nhập D-CAREER →"}
            </button>

            {forgotMode && (
              <button
                type="button"
                onClick={() => setForgotMode(false)}
                className="mt-4 w-full text-sm font-semibold text-slate-500 transition hover:text-sky-600"
              >
                ← Quay lại đăng nhập
              </button>
            )}

            <p className="mt-6 text-center text-sm text-slate-600">
              Chưa có tài khoản ứng viên?{" "}
              <Link
                href="/candidate/register"
                className="font-bold text-sky-600 hover:text-blue-700 hover:underline"
              >
                Đăng ký ngay
              </Link>
            </p>

            <p className="mt-4 text-center text-xs leading-5 text-slate-400">
              © 2026 D-CAREER. Một tài khoản cho toàn hệ thống.
            </p>
          </form>
        </section>
      </div>
    </main>
  );
}
