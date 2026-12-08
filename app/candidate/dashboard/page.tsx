"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { supabase } from "@/lib/supabase";

type CandidateProfile = {
  full_name: string | null;
  email: string;
  role: string;
  phone: string | null;
  address: string | null;
  birth_date: string | null;
  avatar_url: string | null;
};

const quickLinks = [
  { title: "Hồ sơ cá nhân", description: "Cập nhật thông tin liên hệ và hồ sơ.", href: "/candidate/profile" },
  { title: "AI phân tích CV", description: "Phân tích CV và tìm việc phù hợp.", href: "/ai-career" },
  { title: "Khám phá nghề nghiệp", description: "Khám phá thế mạnh và hướng đi nghề nghiệp.", href: "/career-discovery" },
  { title: "Career Mentor", description: "Nhận tư vấn và xây dựng lộ trình phát triển.", href: "/career-mentor" },
  { title: "Tìm việc làm", description: "Khám phá các cơ hội đang tuyển dụng.", href: "/jobs" },
];

export default function CandidateDashboardPage() {
  const router = useRouter();
  const [profile, setProfile] = useState<CandidateProfile | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  useEffect(() => {
    let active = true;

    async function load() {
      const { data: { session } } = await supabase.auth.getSession();
      if (!session) {
        router.replace("/candidate/login");
        return;
      }

      const response = await fetch("/api/candidate/profile", {
        headers: { Authorization: `Bearer ${session.access_token}` },
        cache: "no-store",
      });
      const result = await response.json();

      if (!active) return;
      if (!response.ok) {
        setError(result.error || "Không thể tải hồ sơ.");
        if (response.status === 401 || response.status === 403) {
          await supabase.auth.signOut();
          router.replace("/candidate/login");
        }
      } else {
        setProfile(result.profile);
      }
      setLoading(false);
    }

    load();
    return () => { active = false; };
  }, [router]);

  async function logout() {
    await supabase.auth.signOut();
    router.replace("/candidate/login");
    router.refresh();
  }

  if (loading) {
    return <main className="flex min-h-screen items-center justify-center text-slate-500">Đang tải không gian ứng viên...</main>;
  }

  return (
    <main className="min-h-screen bg-slate-50">
      <header className="border-b border-slate-200 bg-white">
        <div className="mx-auto flex max-w-6xl items-center justify-between px-4 py-4">
          <Link href="/" className="text-xl font-black tracking-tight text-emerald-800">D-CAREER</Link>
          <div className="flex items-center gap-3">
            <span className="hidden text-sm text-slate-600 sm:inline">{profile?.email}</span>
            <button onClick={logout} className="rounded-lg border border-slate-300 px-3 py-2 text-sm font-semibold text-slate-700 hover:bg-slate-50">Đăng xuất</button>
          </div>
        </div>
      </header>

      <div className="mx-auto max-w-6xl px-4 py-8 sm:py-10">
        {error && <p role="alert" className="mb-5 rounded-xl bg-red-50 p-4 text-sm text-red-700">{error}</p>}
        <section className="rounded-3xl bg-gradient-to-r from-emerald-900 to-emerald-700 p-6 text-white sm:p-9">
          <p className="text-sm font-semibold text-emerald-100">CANDIDATE DASHBOARD</p>
          <h1 className="mt-2 text-3xl font-black sm:text-4xl">Xin chào, {profile?.full_name || "bạn"}!</h1>
          <p className="mt-3 max-w-2xl text-sm leading-6 text-emerald-50 sm:text-base">
            Quản lý hồ sơ, khám phá cơ hội việc làm và tiếp tục phát triển sự nghiệp cùng D-CAREER.
          </p>
          <Link href="/candidate/profile" className="mt-6 inline-flex rounded-xl bg-white px-5 py-3 text-sm font-bold text-emerald-900 hover:bg-emerald-50">
            Hoàn thiện hồ sơ
          </Link>
        </section>

        <section className="mt-8">
          <div className="mb-4">
            <h2 className="text-xl font-black text-slate-900">Không gian sự nghiệp</h2>
            <p className="mt-1 text-sm text-slate-500">Truy cập các công cụ và dịch vụ của D-CAREER.</p>
          </div>
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {quickLinks.map((item) => (
              <Link key={item.href} href={item.href} className="rounded-2xl border border-slate-200 bg-white p-5 transition hover:-translate-y-0.5 hover:border-emerald-300 hover:shadow-md">
                <h3 className="font-bold text-slate-900">{item.title}</h3>
                <p className="mt-2 text-sm leading-6 text-slate-500">{item.description}</p>
                <span className="mt-4 inline-block text-sm font-bold text-emerald-700">Truy cập →</span>
              </Link>
            ))}
          </div>
        </section>
      </div>
    </main>
  );
}
