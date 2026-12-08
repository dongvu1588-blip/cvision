
"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { supabase } from "@/lib/supabase";

type UserRole = "admin" | "recruiter" | "candidate";

type UserProfile = {
  full_name: string | null;
  email: string;
  role: UserRole;
  phone: string | null;
  address: string | null;
  birth_date: string | null;
  avatar_url: string | null;
};

const ROLE_LABELS: Record<UserRole, string> = {
  admin: "Quản trị viên",
  recruiter: "Nhân viên tuyển dụng",
  candidate: "Ứng viên",
};

const quickLinks = [
  {
    title: "Hồ sơ cá nhân",
    description: "Cập nhật thông tin cá nhân và liên hệ.",
    href: "/candidate/profile",
  },
  {
    title: "AI phân tích CV",
    description: "Phân tích CV và tìm việc phù hợp.",
    href: "/ai-career",
  },
  {
    title: "Khám phá nghề nghiệp",
    description: "Khám phá thế mạnh và hướng đi nghề nghiệp.",
    href: "/career-discovery",
  },
  {
    title: "Career Mentor",
    description: "Nhận tư vấn và xây dựng lộ trình phát triển.",
    href: "/career-mentor",
  },
  {
    title: "Tìm việc làm",
    description: "Khám phá các cơ hội đang tuyển dụng.",
    href: "/jobs",
  },
];

export default function CandidateDashboardPage() {
  const router = useRouter();

  const [profile, setProfile] = useState<UserProfile | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  useEffect(() => {
    let active = true;

    async function load() {
      try {
        const {
          data: { session },
        } = await supabase.auth.getSession();

        if (!session) {
          router.replace("/candidate/login");
          return;
        }

        const response = await fetch("/api/candidate/profile", {
          headers: {
            Authorization: `Bearer ${session.access_token}`,
          },
          cache: "no-store",
        });

        const result = await response.json();

        if (!active) return;

        if (!response.ok) {
          setError(result.error || "Không thể tải hồ sơ.");

          if (response.status === 401) {
            await supabase.auth.signOut();
            router.replace("/candidate/login");
          }

          return;
        }

        const validRoles = ["admin", "recruiter", "candidate"];

        if (!validRoles.includes(result.profile?.role)) {
          setError("Tài khoản chưa được cấp quyền sử dụng hệ thống.");
          return;
        }

        setProfile(result.profile);
      } catch (err) {
        console.error("Dashboard loading error:", err);

        if (active) {
          setError("Không thể kết nối đến máy chủ. Vui lòng thử lại.");
        }
      } finally {
        if (active) setLoading(false);
      }
    }

    load();

    return () => {
      active = false;
    };
  }, [router]);

  async function logout() {
    await supabase.auth.signOut();
    router.replace("/candidate/login");
    router.refresh();
  }

  if (loading) {
    return (
      <main className="flex min-h-screen items-center justify-center text-slate-500">
        Đang tải không gian D-CAREER...
      </main>
    );
  }

  if (!profile) {
    return (
      <main className="flex min-h-screen items-center justify-center bg-slate-50 px-4">
        <section className="w-full max-w-md rounded-2xl border border-slate-200 bg-white p-7 text-center">
          <h1 className="text-xl font-bold text-slate-900">
            Không thể tải tài khoản
          </h1>
          <p className="mt-3 text-sm text-red-600">
            {error || "Không tìm thấy hồ sơ tài khoản."}
          </p>
          <button
            onClick={logout}
            className="mt-6 rounded-xl bg-emerald-700 px-5 py-3 font-bold text-white"
          >
            Đăng nhập lại
          </button>
        </section>
      </main>
    );
  }

  const role = profile.role;

  return (
    <main className="min-h-screen bg-slate-50">
      <header className="border-b border-slate-200 bg-white">
        <div className="mx-auto flex max-w-6xl items-center justify-between gap-3 px-4 py-4">
          <Link
            href="/"
            className="text-xl font-black tracking-tight text-emerald-800"
          >
            D-CAREER
          </Link>

          <div className="flex items-center gap-3">
            <div className="hidden text-right sm:block">
              <p className="text-sm font-semibold text-slate-800">
                {profile.email}
              </p>
              <p className="text-xs text-emerald-700">
                {ROLE_LABELS[role]}
              </p>
            </div>

            <button
              onClick={logout}
              className="rounded-lg border border-slate-300 px-3 py-2 text-sm font-semibold text-slate-700 hover:bg-slate-50"
            >
              Đăng xuất
            </button>
          </div>
        </div>
      </header>

      <div className="mx-auto max-w-6xl px-4 py-8 sm:py-10">
        {error && (
          <p
            role="alert"
            className="mb-5 rounded-xl bg-red-50 p-4 text-sm text-red-700"
          >
            {error}
          </p>
        )}

        <section className="rounded-3xl bg-gradient-to-r from-emerald-900 to-emerald-700 p-6 text-white sm:p-9">
          <div className="flex flex-wrap items-center gap-2">
            <p className="text-sm font-semibold text-emerald-100">
              D-CAREER ACCOUNT
            </p>
            <span className="rounded-full bg-white/15 px-3 py-1 text-xs font-bold text-white">
              {ROLE_LABELS[role]}
            </span>
          </div>

          <h1 className="mt-3 text-3xl font-black sm:text-4xl">
            Xin chào, {profile.full_name || "bạn"}!
          </h1>

          <p className="mt-3 max-w-2xl text-sm leading-6 text-emerald-50 sm:text-base">
            Chào mừng bạn đến với D-CAREER. Sử dụng một tài khoản
            để truy cập các công cụ và dịch vụ phù hợp với công việc
            của bạn.
          </p>

          <Link
            href="/candidate/profile"
            className="mt-6 inline-flex rounded-xl bg-white px-5 py-3 text-sm font-bold text-emerald-900 hover:bg-emerald-50"
          >
            Cập nhật hồ sơ
          </Link>
        </section>

        <section className="mt-8">
          <div className="mb-4">
            <h2 className="text-xl font-black text-slate-900">
              Không gian làm việc
            </h2>
            <p className="mt-1 text-sm text-slate-500">
              Truy cập các công cụ và dịch vụ của D-CAREER.
            </p>
          </div>

          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {quickLinks.map((item) => (
              <Link
                key={item.href}
                href={item.href}
                className="rounded-2xl border border-slate-200 bg-white p-5 transition hover:-translate-y-0.5 hover:border-emerald-300 hover:shadow-md"
              >
                <h3 className="font-bold text-slate-900">
                  {item.title}
                </h3>
                <p className="mt-2 text-sm leading-6 text-slate-500">
                  {item.description}
                </p>
                <span className="mt-4 inline-block text-sm font-bold text-emerald-700">
                  Truy cập →
                </span>
              </Link>
            ))}
          </div>
        </section>
      </div>
    </main>
  );
}
