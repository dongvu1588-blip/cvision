"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { supabase } from "@/lib/supabase";
import SiteLogo from "@/components/SiteLogo";
import {
  AppliedJobItem,
  getAppliedJobs,
  getLatestCvAnalysisHistory,
  getLatestMentorHistory,
  getLatestRiasecHistory,
  getSavedJobs,
  SavedCvAnalysisHistory,
  SavedJobItem,
  SavedMentorHistory,
  SavedRiasecHistory,
  toggleSavedJob,
} from "@/lib/career-storage";

type UserRole = "admin" | "recruiter" | "candidate";

type UserProfile = {
  id?: string;
  full_name: string | null;
  email: string;
  role: UserRole;
  phone: string | null;
  address: string | null;
  birth_date: string | null;
  avatar_url: string | null;
};

type MembershipInfo = {
  plan: "free" | "student" | "pro";
  billing_cycle: "monthly" | "yearly" | null;
  end_at: string | null;
};

const ROLE_LABELS: Record<UserRole, string> = {
  admin: "Quản trị viên",
  recruiter: "Nhân viên tuyển dụng",
  candidate: "Ứng viên",
};

const quickLinks = [
  {
    icon: "👤",
    title: "Hồ sơ & Bảo mật",
    description: "Cập nhật thông tin cá nhân, định hướng nghề nghiệp và đổi mật khẩu.",
    href: "/candidate/profile",
  },
  {
    icon: "📄",
    title: "AI Phân tích CV",
    description: "Đọc, dịch CV đa ngôn ngữ và khớp tự động với việc làm đang tuyển.",
    href: "/ai-career",
  },
  {
    icon: "🎙️",
    title: "AI Interview",
    description: "Luyện phỏng vấn với AI theo CV & JD thực tế, nhận báo cáo năng lực.",
    href: "/ai-interview",
  },
  {
    icon: "🧭",
    title: "Khám phá nghề nghiệp",
    description: "Trắc nghiệm 12 câu RIASEC tìm nhóm ngành và thế mạnh bản thân.",
    href: "/career-discovery",
  },
  {
    icon: "🎯",
    title: "AI Career Mentor",
    description: "Phân tích khoảng cách kỹ năng (Skill Gap) và lộ trình 30–90 ngày.",
    href: "/career-mentor",
  },
  {
    icon: "💼",
    title: "Cổng Việc làm",
    description: "Tìm kiếm, lưu tin yêu thích và nộp hồ sơ ứng tuyển trực tuyến.",
    href: "/jobs",
  },
  {
    icon: "💎",
    title: "Gói Thành viên",
    description: "Xem quyền lợi gói hiện tại và nâng cấp hạn mức sử dụng AI.",
    href: "/membership",
  },
];

export default function CandidateDashboardPage() {
  const router = useRouter();

  const [profile, setProfile] = useState<UserProfile | null>(null);
  const [membership, setMembership] = useState<MembershipInfo>({
    plan: "free",
    billing_cycle: null,
    end_at: null,
  });
  const [savedJobs, setSavedJobs] = useState<SavedJobItem[]>([]);
  const [appliedJobs, setAppliedJobs] = useState<AppliedJobItem[]>([]);
  const [riasecHistory, setRiasecHistory] =
    useState<SavedRiasecHistory | null>(null);
  const [mentorHistory, setMentorHistory] =
    useState<SavedMentorHistory | null>(null);
  const [cvHistory, setCvHistory] = useState<SavedCvAnalysisHistory | null>(
    null
  );

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  useEffect(() => {
    setSavedJobs(getSavedJobs());
    setAppliedJobs(getAppliedJobs());
    setRiasecHistory(getLatestRiasecHistory());
    setMentorHistory(getLatestMentorHistory());
    setCvHistory(getLatestCvAnalysisHistory());
  }, []);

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

        const headers = {
          Authorization: `Bearer ${session.access_token}`,
        };

        const [profileRes, membershipRes] = await Promise.all([
          fetch("/api/candidate/profile", { headers, cache: "no-store" }),
          fetch("/api/candidate/membership", { headers, cache: "no-store" }),
        ]);

        const result = await profileRes.json();
        const membershipData = await membershipRes.json().catch(() => null);

        if (!active) return;

        if (!profileRes.ok) {
          setError(result.error || "Không thể tải hồ sơ.");

          if (profileRes.status === 401) {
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

        if (membershipRes.ok && membershipData?.membership) {
          setMembership({
            plan: membershipData.membership.plan || "free",
            billing_cycle: membershipData.membership.billing_cycle || null,
            end_at: membershipData.membership.end_at || null,
          });
        }
      } catch (err) {
        console.error("Dashboard loading error:", err);

        if (active) {
          setError("Không thể kết nối đến máy chủ. Vui lòng thử lại.");
        }
      } finally {
        if (active) setLoading(false);
      }
    }

    void load();

    return () => {
      active = false;
    };
  }, [router]);

  async function logout() {
    await supabase.auth.signOut();
    router.replace("/candidate/login");
    router.refresh();
  }

  function handleRemoveSavedJob(job: SavedJobItem) {
    const updated = toggleSavedJob({
      id: job.id,
      title: job.title,
      company: job.company,
      location: job.location,
      salary: job.salary,
    });
    setSavedJobs(updated.items);
  }

  if (loading) {
    return (
      <main className="flex min-h-screen items-center justify-center bg-slate-50 text-sm font-semibold text-slate-500">
        Đang tải không gian thành viên D-CAREER...
      </main>
    );
  }

  if (!profile) {
    return (
      <main className="flex min-h-screen items-center justify-center bg-slate-50 px-4">
        <section className="w-full max-w-md rounded-2xl border border-slate-200 bg-white p-7 text-center shadow-sm">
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
  const isStaff = role === "admin" || role === "recruiter";

  return (
    <main className="min-h-screen bg-slate-50 text-slate-900">
      <header className="border-b border-slate-200 bg-white">
        <div className="mx-auto flex max-w-6xl items-center justify-between gap-3 px-4 py-4">
          <Link href="/" aria-label="D-CAREER - Trang chủ">
            <SiteLogo size="small" />
          </Link>

          <div className="flex items-center gap-3">
            <div className="hidden text-right sm:block">
              <p className="text-sm font-semibold text-slate-800">
                {profile.email}
              </p>
              <p className="text-xs font-bold text-emerald-700">
                {ROLE_LABELS[role]} · Gói {membership.plan.toUpperCase()}
              </p>
            </div>

            {isStaff && (
              <Link
                href="/admin/dashboard"
                className="rounded-lg bg-blue-600 px-3.5 py-2 text-xs font-bold text-white transition hover:bg-blue-700"
              >
                Cổng Quản trị →
              </Link>
            )}

            <button
              onClick={logout}
              className="rounded-lg border border-slate-300 px-3 py-2 text-sm font-semibold text-slate-700 transition hover:bg-slate-50"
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

        <section className="rounded-3xl bg-gradient-to-r from-emerald-900 via-emerald-800 to-teal-800 p-6 text-white shadow-lg sm:p-9">
          <div className="flex flex-wrap items-center gap-2">
            <p className="text-xs font-bold uppercase tracking-widest text-emerald-200">
              D-CAREER MEMBER WORKSPACE
            </p>
            <span className="rounded-full bg-white/15 px-3 py-1 text-xs font-bold text-white">
              {ROLE_LABELS[role]}
            </span>
            <span className="rounded-full bg-amber-300/20 px-3 py-1 text-xs font-extrabold text-amber-200">
              GÓI {membership.plan.toUpperCase()}
              {membership.end_at
                ? ` · đến ${new Date(membership.end_at).toLocaleDateString("vi-VN")}`
                : ""}
            </span>
          </div>

          <h1 className="mt-3 text-3xl font-black sm:text-4xl">
            Xin chào, {profile.full_name || "bạn"}!
          </h1>

          <p className="mt-3 max-w-2xl text-sm leading-6 text-emerald-50 sm:text-base">
            Chào mừng bạn đến với không gian phát triển sự nghiệp D-CAREER. Mọi
            kết quả đánh giá AI, việc làm yêu thích và hồ sơ ứng tuyển gần đây
            đều được tổng hợp tại đây.
          </p>

          <div className="mt-6 flex flex-wrap gap-3">
            <Link
              href="/candidate/profile"
              className="inline-flex rounded-xl bg-white px-5 py-3 text-sm font-bold text-emerald-900 transition hover:bg-emerald-50"
            >
              Cập nhật hồ sơ & Mật khẩu
            </Link>
            {membership.plan === "free" && !isStaff && (
              <Link
                href="/membership"
                className="inline-flex rounded-xl border border-white/40 bg-white/10 px-5 py-3 text-sm font-bold text-white transition hover:bg-white/20"
              >
                💎 Nâng cấp gói STUDENT / PRO
              </Link>
            )}
          </div>
        </section>

        {/* CÔNG CỤ CHÍNH - 6 THẺ CÂN ĐỐI 3x2 */}
        <section className="mt-8">
          <div className="mb-4">
            <h2 className="text-xl font-black text-slate-900">
              Không gian làm việc
            </h2>
            <p className="mt-1 text-sm text-slate-500">
              Truy cập đầy đủ bộ công cụ AI và dịch vụ phát triển sự nghiệp.
            </p>
          </div>

          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {quickLinks.map((item) => (
              <Link
                key={item.href}
                href={item.href}
                className="flex flex-col rounded-2xl border border-slate-200 bg-white p-5 transition hover:-translate-y-0.5 hover:border-emerald-400 hover:shadow-md"
              >
                <div className="flex items-center gap-3">
                  <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-emerald-50 text-lg">
                    {item.icon}
                  </span>
                  <h3 className="font-bold text-slate-900">{item.title}</h3>
                </div>
                <p className="mt-3 flex-1 text-sm leading-6 text-slate-500">
                  {item.description}
                </p>
                <span className="mt-4 inline-block text-sm font-bold text-emerald-700">
                  Truy cập →
                </span>
              </Link>
            ))}
          </div>
        </section>

        {/* TỔNG QUAN LỊCH SỬ AI & HOẠT ĐỘNG CÁ NHÂN */}
        <section className="mt-10 grid gap-6 lg:grid-cols-2">
          {/* LỊCH SỬ ĐÁNH GIÁ AI */}
          <div className="rounded-3xl border border-slate-200 bg-white p-6 shadow-sm">
            <div className="flex items-center justify-between gap-2">
              <h2 className="text-lg font-black text-slate-900">
                🧠 Hồ sơ phân tích AI gần nhất
              </h2>
              <span className="rounded-full bg-sky-50 px-3 py-1 text-xs font-bold text-sky-700">
                Tự động lưu
              </span>
            </div>

            <div className="mt-5 space-y-4">
              {riasecHistory ? (
                <div className="rounded-2xl border border-sky-100 bg-sky-50/50 p-4">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <p className="text-xs font-extrabold uppercase tracking-wider text-sky-700">
                      Trắc nghiệm RIASEC
                    </p>
                    <span className="text-xs text-slate-400">
                      {new Date(riasecHistory.completedAt).toLocaleDateString(
                        "vi-VN"
                      )}
                    </span>
                  </div>
                  <div className="mt-2 flex flex-wrap gap-1.5">
                    {riasecHistory.topThree.map((d) => (
                      <span
                        key={d.key}
                        className="rounded-lg bg-white px-2.5 py-1 text-xs font-bold text-blue-900 shadow-xs"
                      >
                        {d.short} · {d.name} ({d.score}%)
                      </span>
                    ))}
                  </div>
                  {riasecHistory.profileSummary && (
                    <p className="mt-2 line-clamp-2 text-xs leading-5 text-slate-600">
                      {riasecHistory.profileSummary}
                    </p>
                  )}
                </div>
              ) : (
                <div className="rounded-2xl border border-dashed border-slate-200 p-4 text-sm text-slate-500">
                  Chưa có kết quả khám phá nghề nghiệp.{" "}
                  <Link
                    href="/career-discovery"
                    className="font-bold text-emerald-700 hover:underline"
                  >
                    Làm bài test 3 phút →
                  </Link>
                </div>
              )}

              {mentorHistory ? (
                <div className="rounded-2xl border border-indigo-100 bg-indigo-50/50 p-4">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <p className="text-xs font-extrabold uppercase tracking-wider text-indigo-700">
                      AI Career Mentor · Sẵn sàng:{" "}
                      {mentorHistory.readinessScore}/100
                    </p>
                    <span className="text-xs text-slate-400">
                      {new Date(mentorHistory.analyzedAt).toLocaleDateString(
                        "vi-VN"
                      )}
                    </span>
                  </div>
                  <p className="mt-1.5 line-clamp-2 text-xs leading-5 text-slate-600">
                    {mentorHistory.profileSummary}
                  </p>
                  {mentorHistory.suggestedRoles.length > 0 && (
                    <p className="mt-2 text-xs font-semibold text-indigo-900">
                      Gợi ý: {mentorHistory.suggestedRoles.slice(0, 3).join(", ")}
                    </p>
                  )}
                </div>
              ) : (
                <div className="rounded-2xl border border-dashed border-slate-200 p-4 text-sm text-slate-500">
                  Chưa có lộ trình Career Mentor.{" "}
                  <Link
                    href="/career-mentor"
                    className="font-bold text-emerald-700 hover:underline"
                  >
                    Nhận tư vấn lộ trình →
                  </Link>
                </div>
              )}

              {cvHistory && (
                <div className="rounded-2xl border border-violet-100 bg-violet-50/50 p-4">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <p className="text-xs font-extrabold uppercase tracking-wider text-violet-700">
                      CV đã phân tích: {cvHistory.fileName}
                    </p>
                    <span className="text-xs font-bold text-emerald-700">
                      {cvHistory.matchedJobsCount} việc làm phù hợp
                    </span>
                  </div>
                  {cvHistory.skills.length > 0 && (
                    <p className="mt-1.5 line-clamp-1 text-xs text-slate-600">
                      Kỹ năng nhận diện: {cvHistory.skills.join(", ")}
                    </p>
                  )}
                </div>
              )}
            </div>
          </div>

          {/* VIỆC LÀM ĐÃ LƯU & ĐÃ ỨNG TUYỂN */}
          <div className="rounded-3xl border border-slate-200 bg-white p-6 shadow-sm">
            <div className="flex items-center justify-between gap-2">
              <h2 className="text-lg font-black text-slate-900">
                💼 Việc làm của tôi
              </h2>
              <Link
                href="/jobs"
                className="text-xs font-bold text-emerald-700 hover:underline"
              >
                Tìm thêm việc →
              </Link>
            </div>

            <div className="mt-5 space-y-5">
              <div>
                <p className="text-xs font-extrabold uppercase tracking-wider text-slate-500">
                  Đã ứng tuyển gần đây ({appliedJobs.length})
                </p>
                {appliedJobs.length > 0 ? (
                  <ul className="mt-2.5 space-y-2">
                    {appliedJobs.slice(0, 4).map((job) => (
                      <li
                        key={job.jobId}
                        className="flex items-center justify-between gap-3 rounded-xl border border-emerald-100 bg-emerald-50/40 px-3.5 py-2.5 text-xs"
                      >
                        <div className="min-w-0">
                          <p className="truncate font-bold text-slate-800">
                            {job.title}
                          </p>
                          <p className="truncate text-slate-500">
                            {job.company} · {job.location}
                          </p>
                        </div>
                        <span className="shrink-0 rounded-full bg-emerald-100 px-2.5 py-1 font-bold text-emerald-800">
                          ✓ Đã nộp{" "}
                          {new Date(job.appliedAt).toLocaleDateString("vi-VN")}
                        </span>
                      </li>
                    ))}
                  </ul>
                ) : (
                  <p className="mt-2 text-xs text-slate-400">
                    Bạn chưa nộp hồ sơ trực tuyến cho vị trí nào trên hệ thống.
                  </p>
                )}
              </div>

              <div className="border-t border-slate-100 pt-4">
                <p className="text-xs font-extrabold uppercase tracking-wider text-slate-500">
                  Việc làm đã lưu ♥ ({savedJobs.length})
                </p>
                {savedJobs.length > 0 ? (
                  <ul className="mt-2.5 space-y-2">
                    {savedJobs.slice(0, 4).map((job) => (
                      <li
                        key={job.id}
                        className="flex items-center justify-between gap-3 rounded-xl border border-slate-100 bg-slate-50 px-3.5 py-2.5 text-xs"
                      >
                        <div className="min-w-0">
                          <p className="truncate font-bold text-slate-800">
                            {job.title}
                          </p>
                          <p className="truncate text-slate-500">
                            {job.company} · {job.salary}
                          </p>
                        </div>
                        <button
                          type="button"
                          onClick={() => handleRemoveSavedJob(job)}
                          className="shrink-0 text-xs font-semibold text-rose-600 hover:underline"
                        >
                          Bỏ lưu
                        </button>
                      </li>
                    ))}
                  </ul>
                ) : (
                  <p className="mt-2 text-xs text-slate-400">
                    Nhấn biểu tượng ♡ trên các tin tuyển dụng để lưu lại vị trí
                    bạn quan tâm.
                  </p>
                )}
              </div>
            </div>
          </div>
        </section>
      </div>
    </main>
  );
}
