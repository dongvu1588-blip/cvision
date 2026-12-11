"use client";

import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import { supabase } from "@/lib/supabase";
import SiteLogo from "@/components/SiteLogo";
import PublicAuthActions from "@/components/PublicAuthActions";
import FormattedAiText from "@/components/FormattedAiText";
import {
  detectJobLanguageBadge,
  sanitizeAndDeduplicateJobs,
} from "@/lib/job-utils";
import { getSavedJobs, toggleSavedJob } from "@/lib/career-storage";

type ChatMessage = {
  role: "user" | "assistant";
  content: string;
};

type PublicJob = {
  id: string;
  title: string;
  company_name: string | null;
  location: string | null;
  salary: string | null;
  description: string | null;
  requirements: string | null;
  status: string;
  created_at: string | null;
};

const CONTACT_PHONE = "0865023960";
const CONTACT_ZALO = "https://zalo.me/0865023960";
const CONTACT_EMAIL = "thanhdongvu1588@gmail.com";

const GMAIL_SUBJECT = encodeURIComponent("Ứng tuyển việc làm - D-CAREER");
const GMAIL_BODY = encodeURIComponent(
  "Xin chào D-CAREER,\n\nTôi gửi CV để ứng tuyển và mong được hỗ trợ tư vấn cơ hội việc làm.\n\nThông tin ứng viên:\n- Họ và tên:\n- Số điện thoại:\n- Vị trí quan tâm:\n\nTôi sẽ đính kèm CV định dạng PDF trong email này.\n\nTrân trọng."
);

const GMAIL_LINK = `https://mail.google.com/mail/?view=cm&fs=1&to=${CONTACT_EMAIL}&su=${GMAIL_SUBJECT}&body=${GMAIL_BODY}`;

function createGmailComposeLink(subject: string, body: string) {
  return `https://mail.google.com/mail/?view=cm&fs=1&to=${encodeURIComponent(
    CONTACT_EMAIL
  )}&su=${encodeURIComponent(subject)}&body=${encodeURIComponent(body)}`;
}

const plans = [
  {
    name: "BASIC",
    price: "19.000 VNĐ",
    features: [
      "Thiết kế CV theo mẫu có sẵn.",
      "Chỉnh sửa thông tin cá nhân.",
      "Sắp xếp bố cục và định dạng.",
      "Bàn giao file PDF.",
    ],
  },
  {
    name: "PROFESSIONAL",
    price: "39.000 VNĐ",
    features: [
      "Thiết kế CV theo ngành nghề.",
      "Chỉnh sửa và tối ưu nội dung.",
      "Sắp xếp kinh nghiệm và kỹ năng.",
      "Tối ưu bố cục chuyên nghiệp.",
      "Bàn giao PDF và file chỉnh sửa.",
    ],
  },
  {
    name: "PREMIUM",
    price: "69.000 VNĐ",
    features: [
      "Thiết kế CV chuyên nghiệp theo vị trí ứng tuyển.",
      "Tối ưu nội dung và từ khóa CV.",
      "Tư vấn định hướng hồ sơ ứng tuyển.",
      "Hỗ trợ tối ưu LinkedIn cơ bản.",
    ],
  },
];

export default function Home() {
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [jobs, setJobs] = useState<PublicJob[]>([]);
  const [jobsLoading, setJobsLoading] = useState(true);
  const [jobsError, setJobsError] = useState("");
  const [jobKeyword, setJobKeyword] = useState("");
  const [jobLocation, setJobLocation] = useState("");
  const [languageFilter, setLanguageFilter] = useState<"all" | "vi" | "zh">(
    "all"
  );
  const [selectedJob, setSelectedJob] = useState<PublicJob | null>(null);
  const [introOpen, setIntroOpen] = useState(false);
  const [jobsExpanded, setJobsExpanded] = useState(false);
  const [savedJobIds, setSavedJobIds] = useState<Set<string>>(new Set());

  const [chatOpen, setChatOpen] = useState(false);
  const [chatInput, setChatInput] = useState("");
  const [chatLoading, setChatLoading] = useState(false);
  const [chatError, setChatError] = useState("");
  const [chatMessages, setChatMessages] = useState<ChatMessage[]>([
    {
      role: "assistant",
      content:
        "Xin chào! Mình là trợ lý AI của **D-CAREER**. Bạn cần hỗ trợ tìm việc, tư vấn CV hay tìm hiểu các công cụ hướng nghiệp của chúng mình?",
    },
  ]);

  useEffect(() => {
    setSavedJobIds(new Set(getSavedJobs().map((item) => item.id)));
  }, []);

  function handleToggleSaveJob(job: PublicJob) {
    const updated = toggleSavedJob({
      id: job.id,
      title: job.title,
      company: job.company_name || "Doanh nghiệp tuyển dụng",
      location: job.location || "Thỏa thuận",
      salary: job.salary || "Thỏa thuận",
    });
    setSavedJobIds(new Set(updated.items.map((item) => item.id)));
  }

  function scrollToSection(sectionId?: string) {
    setMobileMenuOpen(false);
    if (!sectionId) {
      window.scrollTo({ top: 0, behavior: "smooth" });
      return;
    }

    const target = document.getElementById(sectionId);
    if (!target) return;
    const header = document.querySelector(".cvision-header");
    const headerHeight =
      header instanceof HTMLElement ? header.offsetHeight : 0;
    const top =
      target.getBoundingClientRect().top + window.scrollY - headerHeight - 12;
    window.scrollTo({ top: Math.max(0, top), behavior: "smooth" });
  }

  async function sendChatMessage() {
    const message = chatInput.trim();
    if (!message || chatLoading) return;

    setChatInput("");
    setChatError("");
    setChatMessages((current) => [
      ...current,
      { role: "user", content: message },
    ]);
    setChatLoading(true);

    try {
      const response = await fetch("/api/ai/chat", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ message }),
      });
      const data = await response.json();

      if (!response.ok || !data.success || typeof data.reply !== "string") {
        throw new Error(
          data.error || "Trợ lý AI chưa thể trả lời. Vui lòng thử lại."
        );
      }

      setChatMessages((current) => [
        ...current,
        { role: "assistant", content: data.reply },
      ]);
    } catch (error) {
      const messageText =
        error instanceof Error
          ? error.message
          : "Không thể kết nối trợ lý AI. Vui lòng thử lại sau.";
      setChatError(messageText);
    } finally {
      setChatLoading(false);
    }
  }

  useEffect(() => {
    let isMounted = true;

    async function loadPublicJobs() {
      setJobsLoading(true);
      setJobsError("");

      const { data, error } = await supabase
        .from("public_active_jobs")
        .select(
          "id, title, company_name, location, salary, description, requirements, status, created_at"
        )
        .order("created_at", { ascending: false });

      if (!isMounted) return;

      if (error) {
        console.error("Không tải được việc làm công khai:", error.message);
        setJobsError(
          "Chưa thể tải danh sách việc làm. Vui lòng thử tải lại trang sau."
        );
        setJobs([]);
      } else {
        setJobs(sanitizeAndDeduplicateJobs((data || []) as PublicJob[]));
      }

      setJobsLoading(false);
    }

    void loadPublicJobs();

    return () => {
      isMounted = false;
    };
  }, []);

  const filteredJobs = useMemo(() => {
    const keyword = jobKeyword.trim().toLocaleLowerCase("vi");
    const location = jobLocation.trim().toLocaleLowerCase("vi");

    return jobs.filter((job) => {
      const matchesKeyword =
        !keyword ||
        `${job.title} ${job.company_name || ""}`
          .toLocaleLowerCase("vi")
          .includes(keyword);
      const matchesLocation =
        !location ||
        (job.location || "").toLocaleLowerCase("vi").includes(location);

      const hasChinese = /[\u4e00-\u9fff]|tiếng trung|hsk/i.test(
        `${job.title} ${job.requirements || ""}`
      );
      const matchesLang =
        languageFilter === "all" ||
        (languageFilter === "zh" ? hasChinese : !hasChinese);

      return matchesKeyword && matchesLocation && matchesLang;
    });
  }, [jobs, jobKeyword, jobLocation, languageFilter]);

  const displayedJobs = jobsExpanded
    ? filteredJobs
    : filteredJobs.slice(0, 6);

  const hasActiveModal = Boolean(selectedJob || introOpen);

  return (
    <main className="dcareer-home-bg min-h-screen text-slate-700">
      {/* HEADER */}
      <header className="cvision-header fixed inset-x-0 top-0 z-50">
        <div className="mx-auto flex max-w-[1500px] items-center justify-between gap-4 px-5 py-4 sm:px-8 lg:px-12">
          <Link
            href="/"
            aria-label="D-CAREER - Trang chủ"
            onClick={() => setMobileMenuOpen(false)}
            className="shrink-0"
          >
            <SiteLogo size="large" />
          </Link>

          <nav className="hidden items-center gap-6 text-sm font-semibold lg:flex">
            <Link
              href="/"
              onClick={(event) => {
                event.preventDefault();
                scrollToSection();
              }}
              className="cvision-nav-link cvision-nav-link-active"
            >
              Trang chủ
            </Link>
            <Link
              href="#jobs"
              onClick={(event) => {
                event.preventDefault();
                scrollToSection("jobs");
              }}
              className="cvision-nav-link"
            >
              Việc làm
            </Link>
            <Link href="/career-discovery" className="cvision-nav-link">
              Trắc nghiệm nghề nghiệp
            </Link>
            <Link href="/career-mentor" className="cvision-nav-link">
              Career Mentor AI
            </Link>
            <Link href="/ai-interview" className="cvision-nav-link">
              AI Interview
            </Link>
            <Link href="/membership" className="cvision-nav-link">
              Gói thành viên
            </Link>
            <Link
              href="#services"
              onClick={(event) => {
                event.preventDefault();
                scrollToSection("services");
              }}
              className="cvision-nav-link"
            >
              Dịch vụ CV
            </Link>
            <Link
              href="#contact"
              onClick={(event) => {
                event.preventDefault();
                scrollToSection("contact");
              }}
              className="cvision-nav-link"
            >
              Liên hệ & B2B
            </Link>
          </nav>

          <div className="flex shrink-0 items-center gap-3">
            <PublicAuthActions variant="header" />
            <button
              type="button"
              aria-label={mobileMenuOpen ? "Đóng menu" : "Mở menu"}
              aria-expanded={mobileMenuOpen}
              aria-controls="mobile-public-navigation"
              onClick={() => setMobileMenuOpen((open) => !open)}
              className="flex h-10 w-10 items-center justify-center rounded-xl border border-slate-200 bg-white text-xl font-bold text-sky-600 shadow-sm transition hover:bg-sky-50 lg:hidden"
            >
              {mobileMenuOpen ? "×" : "☰"}
            </button>
          </div>
        </div>

        {mobileMenuOpen && (
          <nav
            id="mobile-public-navigation"
            className="mx-4 mb-3 rounded-2xl border border-slate-200 bg-white p-3 text-slate-900 shadow-xl lg:hidden"
          >
            <div className="flex flex-col gap-1">
              {[
                ["Trang chủ", "/"],
                ["Việc làm đang tuyển", "#jobs"],
                ["Phân tích CV AI", "/ai-career"],
                ["Trắc nghiệm hướng nghiệp RIASEC", "/career-discovery"],
                ["Cố vấn Career Mentor AI", "/career-mentor"],
                ["Luyện phỏng vấn AI Interview", "/ai-interview"],
                ["Gói thành viên", "/membership"],
                ["Dịch vụ thiết kế CV", "#services"],
                ["Liên hệ & Doanh nghiệp", "#contact"],
              ].map(([label, href]) => (
                <Link
                  key={label}
                  href={href}
                  onClick={(event) => {
                    if (href.startsWith("#")) {
                      event.preventDefault();
                      scrollToSection(href.slice(1));
                    } else if (href === "/") {
                      event.preventDefault();
                      scrollToSection();
                    } else {
                      setMobileMenuOpen(false);
                    }
                  }}
                  className="rounded-xl px-4 py-3 text-sm font-semibold text-slate-900 transition hover:bg-sky-50 hover:text-sky-600"
                >
                  {label}
                </Link>
              ))}
              <div className="mt-1 border-t border-slate-100 pt-2">
                <PublicAuthActions
                  variant="mobile"
                  onNavigate={() => setMobileMenuOpen(false)}
                />
              </div>
            </div>
          </nav>
        )}
      </header>

      {/* CINEMATIC D-CAREER HERO */}
      <section className="cvision-hero relative isolate flex min-h-[760px] items-center overflow-hidden">
        <div className="cvision-hero__image" aria-hidden="true" />
        <div className="cvision-hero__shade" aria-hidden="true" />
        <div className="cvision-hero__grain" aria-hidden="true" />

        <div className="relative z-10 mx-auto flex w-full max-w-[1500px] flex-col px-6 pb-36 pt-36 sm:px-10 lg:px-14">
          <div className="max-w-3xl text-white">
            <div className="cvision-hero__eyebrow mb-7 inline-flex items-center gap-3 rounded-lg border border-white/75 bg-white/5 px-5 py-2.5 text-sm font-bold uppercase tracking-[.08em] text-white backdrop-blur-sm">
              <span aria-hidden="true">✳</span>
              THE FUTURE OF WORK
              <span aria-hidden="true">✦</span>
            </div>

            <h1 className="cvision-hero__title text-5xl font-black uppercase leading-[.92] tracking-[-.05em] sm:text-7xl md:text-8xl xl:text-[8rem]">
              <span className="block italic">
                D-CAREER<span className="text-cyan-300">.</span>
              </span>
              <span className="cvision-hero__title-accent mt-3 block text-3xl italic leading-[1.08] sm:text-5xl md:text-6xl xl:text-[4.8rem]">
                KẾT NỐI NHÂN TÀI.
              </span>
              <span className="cvision-hero__title-accent block text-3xl italic leading-[1.08] sm:text-5xl md:text-6xl xl:text-[4.8rem]">
                KIẾN TẠO TƯƠNG LAI.
              </span>
            </h1>

            <p className="mt-7 max-w-2xl text-base font-medium leading-8 text-white/90 sm:text-lg">
              Hệ sinh thái phát triển sự nghiệp thông minh: Khám phá bản thân,
              phân tích CV bằng AI, cố vấn lộ trình cá nhân hóa và kết nối trực
              tiếp doanh nghiệp tuyển dụng.
            </p>

            <div className="mt-8 flex flex-wrap gap-3.5">
              <Link
                href="#jobs"
                onClick={(event) => {
                  event.preventDefault();
                  scrollToSection("jobs");
                }}
                className="cvision-hero__primary inline-flex items-center gap-3 rounded-xl px-7 py-4 text-base font-extrabold text-slate-950 transition hover:-translate-y-1"
              >
                Tìm việc làm <span aria-hidden="true">↗</span>
              </Link>
              <Link
                href="/ai-career"
                className="inline-flex items-center gap-3 rounded-xl border border-white/75 bg-white/10 px-7 py-4 text-base font-bold text-white backdrop-blur-sm transition hover:bg-white hover:text-slate-950"
              >
                ✨ CV AI & Việc làm
              </Link>
              <Link
                href="/career-discovery"
                className="inline-flex items-center gap-3 rounded-xl border border-cyan-200/80 bg-cyan-300/10 px-7 py-4 text-base font-bold text-white backdrop-blur-sm transition hover:bg-cyan-200 hover:text-slate-950"
              >
                🧭 Trắc nghiệm RIASEC
              </Link>
            </div>
          </div>
        </div>

        <div className="absolute bottom-8 left-6 right-6 z-10 mx-auto flex max-w-[1500px] items-end justify-between gap-6 px-0 text-white sm:left-10 sm:right-10 lg:left-14 lg:right-14">
          <button
            type="button"
            onClick={() => setIntroOpen(true)}
            className="hidden items-center gap-3 text-left text-sm font-semibold text-white transition hover:text-cyan-200 sm:flex"
          >
            <span className="flex h-11 w-11 items-center justify-center rounded-full border border-white/80 bg-white/10 text-base transition hover:scale-105 hover:bg-white hover:text-slate-950">
              ▶
            </span>
            <span>Khám phá hệ sinh thái</span>
          </button>

          <div className="flex flex-1 items-center justify-center gap-5 border-t border-white/35 pt-5 text-xs font-bold uppercase tracking-wider sm:gap-10 sm:text-sm">
            <Link
              href="/"
              onClick={(event) => {
                event.preventDefault();
                scrollToSection();
              }}
              className="cvision-hero__step cvision-hero__step-active"
            >
              <span>01</span>
              <span>Trang chủ</span>
            </Link>
            <Link
              href="#jobs"
              onClick={(event) => {
                event.preventDefault();
                scrollToSection("jobs");
              }}
              className="cvision-hero__step"
            >
              <span>02</span>
              <span>Việc làm</span>
            </Link>
            <Link
              href="#services"
              onClick={(event) => {
                event.preventDefault();
                scrollToSection("services");
              }}
              className="cvision-hero__step"
            >
              <span>03</span>
              <span>Dịch vụ CV</span>
            </Link>
            <Link
              href="#about"
              onClick={(event) => {
                event.preventDefault();
                scrollToSection("about");
              }}
              className="cvision-hero__step hidden sm:flex"
            >
              <span>04</span>
              <span>Về D-CAREER</span>
            </Link>
          </div>

          <Link
            href="#jobs"
            onClick={(event) => {
              event.preventDefault();
              scrollToSection("jobs");
            }}
            className="hidden flex-col items-center gap-2 text-xs font-semibold uppercase tracking-widest text-white hover:text-cyan-200 sm:flex"
          >
            <span>Khám phá ngay</span>
            <span className="text-2xl">↓</span>
          </Link>
        </div>
      </section>

      {/* JOB SEARCH */}
      <section id="jobs" className="relative mx-auto max-w-7xl px-6 py-20">
        <div className="text-center">
          <p className="font-bold tracking-widest text-cyan-300">
            CAREER OPPORTUNITIES
          </p>
          <h2 className="mt-3 text-3xl font-extrabold text-white md:text-4xl">
            Việc làm đang tuyển dụng
          </h2>
          <p className="mt-3 text-sky-100/90">
            Các vị trí được làm sạch dữ liệu và cập nhật trực tiếp từ hệ thống
            tuyển dụng D-CAREER.
          </p>
        </div>

        <div className="mx-auto mt-8 flex max-w-4xl flex-col gap-3 rounded-2xl border border-sky-100 bg-white p-3 shadow-xl shadow-slate-950/20 sm:flex-row">
          <input
            value={jobKeyword}
            onChange={(event) => setJobKeyword(event.target.value)}
            placeholder="Nhập vị trí hoặc tên công ty..."
            aria-label="Tìm theo vị trí hoặc tên công ty"
            className="min-w-0 flex-1 rounded-xl bg-sky-50 px-4 py-3 text-slate-800 outline-none transition placeholder:text-slate-400 focus:ring-2 focus:ring-sky-400"
          />
          <input
            value={jobLocation}
            onChange={(event) => setJobLocation(event.target.value)}
            placeholder="Địa điểm (VD: Bắc Ninh, Quảng Ninh...)"
            aria-label="Lọc theo địa điểm"
            className="min-w-0 flex-1 rounded-xl bg-sky-50 px-4 py-3 text-slate-800 outline-none transition placeholder:text-slate-400 focus:ring-2 focus:ring-sky-400"
          />
          <select
            value={languageFilter}
            onChange={(event) =>
              setLanguageFilter(event.target.value as "all" | "vi" | "zh")
            }
            aria-label="Lọc theo ngôn ngữ"
            className="rounded-xl bg-sky-50 px-4 py-3 text-sm font-semibold text-slate-700 outline-none transition focus:ring-2 focus:ring-sky-400"
          >
            <option value="all">Tất cả ngôn ngữ</option>
            <option value="vi">Tiếng Việt</option>
            <option value="zh">Yêu cầu / Song ngữ Trung</option>
          </select>
          <button
            type="button"
            onClick={() => {
              setJobKeyword("");
              setJobLocation("");
              setLanguageFilter("all");
            }}
            className="rounded-xl border border-sky-200 px-5 py-3 text-sm font-bold text-blue-700 transition hover:bg-sky-50"
          >
            Xóa lọc
          </button>
        </div>

        <div className="mt-5 flex flex-wrap items-center justify-center gap-3 text-center text-sm font-medium text-sky-100">
          <span>
            {jobsLoading
              ? "Đang tải việc làm..."
              : `Tìm thấy ${filteredJobs.length} / ${jobs.length} vị trí đang tuyển`}
          </span>
          <Link
            href="/jobs"
            className="rounded-full border border-cyan-300/40 bg-white/10 px-3.5 py-1 text-xs font-bold text-cyan-200 transition hover:bg-white/20"
          >
            Ứng tuyển trực tuyến tại cổng Việc làm →
          </Link>
        </div>

        {jobsError && (
          <div className="mx-auto mt-8 max-w-3xl rounded-2xl border border-amber-200 bg-amber-50 p-5 text-center text-sm text-amber-800">
            {jobsError}
          </div>
        )}

        {!jobsLoading && !jobsError && filteredJobs.length === 0 && (
          <div className="mx-auto mt-8 max-w-3xl rounded-2xl border border-dashed border-sky-200 bg-white/95 p-10 text-center">
            <div className="text-4xl">🔎</div>
            <h3 className="mt-3 font-bold text-blue-950">
              {jobs.length === 0
                ? "Hiện chưa có vị trí nào đang tuyển."
                : "Không tìm thấy công việc phù hợp."}
            </h3>
            <p className="mt-2 text-sm text-slate-500">
              {jobs.length === 0
                ? "D-CAREER sẽ cập nhật cơ hội mới tại đây khi có tin tuyển dụng."
                : "Bạn hãy thử thay đổi từ khóa, ngôn ngữ hoặc địa điểm tìm kiếm."}
            </p>
          </div>
        )}

        <div className="mt-10 grid gap-6 md:grid-cols-2 xl:grid-cols-3">
          {displayedJobs.map((job) => {
            const langBadge = detectJobLanguageBadge(
              job.title,
              job.description,
              job.requirements
            );
            const isSaved = savedJobIds.has(job.id);

            return (
              <article
                key={job.id}
                className="group flex flex-col rounded-3xl border border-sky-100 bg-white p-6 text-slate-700 shadow-sm transition hover:-translate-y-1 hover:border-blue-300 hover:shadow-xl"
              >
                <div className="flex items-center justify-between gap-2">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <span className="rounded-lg bg-sky-50 px-3 py-1 text-xs font-bold text-blue-600">
                      Đang tuyển
                    </span>
                    {langBadge && (
                      <span className="rounded-lg bg-indigo-50 px-2.5 py-1 text-[11px] font-semibold text-indigo-700">
                        {langBadge}
                      </span>
                    )}
                  </div>
                  <button
                    type="button"
                    onClick={() => handleToggleSaveJob(job)}
                    aria-label={isSaved ? "Bỏ lưu việc làm" : "Lưu việc làm"}
                    title={isSaved ? "Đã lưu vào danh sách" : "Lưu việc làm này"}
                    className={`flex h-9 w-9 items-center justify-center rounded-full border text-base transition ${
                      isSaved
                        ? "border-rose-200 bg-rose-50 text-rose-600"
                        : "border-slate-200 bg-white text-slate-400 hover:border-rose-200 hover:text-rose-500"
                    }`}
                  >
                    {isSaved ? "♥" : "♡"}
                  </button>
                </div>

                <h3 className="mt-4 line-clamp-2 text-lg font-extrabold leading-snug text-blue-950">
                  {job.title}
                </h3>
                <p className="mt-2 text-sm font-semibold text-slate-500">
                  {job.company_name || "Doanh nghiệp đối tác D-CAREER"}
                </p>

                <div className="mt-4 flex-1 space-y-2.5 border-t border-sky-100 pt-4 text-sm text-slate-600">
                  <p>📍 {job.location || "Chưa cập nhật địa điểm"}</p>
                  <p>💰 {job.salary || "Thỏa thuận"}</p>
                </div>

                <div className="mt-6 grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={() => setSelectedJob(job)}
                    className="rounded-xl border border-sky-300 py-3 text-sm font-bold text-blue-600 transition hover:bg-sky-50"
                  >
                    Xem chi tiết
                  </button>
                  <Link
                    href="/jobs"
                    className="rounded-xl bg-gradient-to-r from-sky-500 to-blue-600 py-3 text-center text-sm font-bold text-white transition hover:from-sky-600 hover:to-blue-700"
                  >
                    Ứng tuyển
                  </Link>
                </div>
              </article>
            );
          })}
        </div>

        {filteredJobs.length > 6 && (
          <div className="mt-8 flex flex-wrap justify-center gap-3">
            <button
              type="button"
              onClick={() => setJobsExpanded((expanded) => !expanded)}
              aria-expanded={jobsExpanded}
              className="inline-flex w-full items-center justify-center gap-2 rounded-xl border border-sky-200 bg-white px-6 py-3 font-bold text-blue-700 shadow-sm transition hover:border-blue-400 hover:bg-sky-50 sm:w-auto"
            >
              {jobsExpanded
                ? "Thu gọn danh sách việc làm ↑"
                : `Xem tất cả ${filteredJobs.length} việc làm ↓`}
            </button>
          </div>
        )}
      </section>

      {/* JOB DETAIL MODAL (Đặt ngoài #jobs để đảm bảo tương phản chữ tối trên nền trắng chuẩn xác) */}
      {selectedJob && (
        <div
          className="fixed inset-0 z-[110] flex items-center justify-center bg-slate-950/60 p-4 backdrop-blur-sm"
          role="dialog"
          aria-modal="true"
          aria-labelledby="public-job-title"
          onClick={(event) => {
            if (event.target === event.currentTarget) setSelectedJob(null);
          }}
        >
          <div className="max-h-[88vh] w-full max-w-2xl overflow-y-auto rounded-3xl bg-white text-slate-800 shadow-2xl">
            <div className="bg-gradient-to-r from-sky-500 to-blue-700 p-6 text-white md:p-8">
              <div className="flex items-start justify-between gap-4">
                <div>
                  <span className="inline-block rounded-full bg-white/20 px-3 py-1 text-xs font-bold text-white">
                    Đang tuyển dụng
                  </span>
                  <h3
                    id="public-job-title"
                    className="mt-3 text-2xl font-extrabold leading-snug text-white"
                  >
                    {selectedJob.title}
                  </h3>
                  <p className="mt-1.5 text-sm font-semibold text-sky-100">
                    {selectedJob.company_name || "Doanh nghiệp đối tác D-CAREER"}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setSelectedJob(null)}
                  aria-label="Đóng chi tiết"
                  className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-white/20 text-lg font-bold text-white transition hover:bg-white/30"
                >
                  ✕
                </button>
              </div>

              <div className="mt-5 flex flex-wrap gap-2.5 text-sm">
                <span className="rounded-full bg-white/15 px-3.5 py-1.5 text-white">
                  📍 {selectedJob.location || "Chưa cập nhật"}
                </span>
                <span className="rounded-full bg-white/15 px-3.5 py-1.5 text-white">
                  💰 {selectedJob.salary || "Thỏa thuận"}
                </span>
              </div>
            </div>

            <div className="p-6 md:p-8">
              <div>
                <h4 className="font-extrabold text-blue-950">
                  Mô tả công việc
                </h4>
                <p className="mt-2 whitespace-pre-line text-sm leading-7 text-slate-700">
                  {selectedJob.description || "Thông tin đang được cập nhật."}
                </p>
              </div>

              <div className="mt-6">
                <h4 className="font-extrabold text-blue-950">
                  Yêu cầu ứng viên
                </h4>
                <p className="mt-2 whitespace-pre-line text-sm leading-7 text-slate-700">
                  {selectedJob.requirements || "Thông tin đang được cập nhật."}
                </p>
              </div>

              <div className="mt-8 flex flex-col gap-3 sm:flex-row">
                <Link
                  href="/jobs"
                  className="flex-1 rounded-xl bg-gradient-to-r from-sky-500 to-blue-600 px-5 py-3.5 text-center text-sm font-bold text-white transition hover:from-sky-600 hover:to-blue-700"
                >
                  Nộp CV trực tuyến ngay →
                </Link>
                <a
                  href={createGmailComposeLink(
                    `Ứng tuyển ${selectedJob.title} - D-CAREER`,
                    `Xin chào D-CAREER,\n\nTôi muốn ứng tuyển vị trí ${selectedJob.title}.\n\nHọ và tên:\nSố điện thoại:\n\nTôi sẽ đính kèm CV trong email này.\n\nTrân trọng.`
                  )}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="rounded-xl border border-sky-200 px-5 py-3.5 text-center text-sm font-bold text-blue-700 transition hover:bg-sky-50"
                >
                  Ứng tuyển qua Gmail
                </a>
                <button
                  type="button"
                  onClick={() => handleToggleSaveJob(selectedJob)}
                  className={`rounded-xl border px-4 py-3.5 text-sm font-bold transition ${
                    savedJobIds.has(selectedJob.id)
                      ? "border-rose-200 bg-rose-50 text-rose-600"
                      : "border-slate-200 text-slate-700 hover:bg-slate-50"
                  }`}
                >
                  {savedJobIds.has(selectedJob.id) ? "♥ Đã lưu" : "♡ Lưu tin"}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* GIỚI THIỆU HỆ SINH THÁI MODAL */}
      {introOpen && (
        <div
          className="fixed inset-0 z-[110] flex items-center justify-center bg-slate-950/65 p-4 backdrop-blur-sm"
          role="dialog"
          aria-modal="true"
          aria-labelledby="ecosystem-intro-title"
          onClick={(e) => {
            if (e.target === e.currentTarget) setIntroOpen(false);
          }}
        >
          <div className="max-h-[88vh] w-full max-w-2xl overflow-y-auto rounded-3xl bg-white p-6 text-slate-800 shadow-2xl md:p-8">
            <div className="flex items-start justify-between gap-4">
              <div>
                <span className="rounded-full bg-sky-100 px-3 py-1 text-xs font-extrabold text-sky-700">
                  D-CAREER ECOSYSTEM
                </span>
                <h3
                  id="ecosystem-intro-title"
                  className="mt-3 text-2xl font-black text-slate-900"
                >
                  Hành trình phát triển sự nghiệp 4 bước cùng AI
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setIntroOpen(false)}
                className="rounded-full bg-slate-100 px-3 py-1.5 font-bold text-slate-600 hover:bg-slate-200"
              >
                ✕
              </button>
            </div>

            <div className="mt-6 grid gap-4 sm:grid-cols-2">
              <Link
                href="/career-discovery"
                onClick={() => setIntroOpen(false)}
                className="rounded-2xl border border-slate-200 p-4 transition hover:border-sky-400 hover:bg-sky-50/40"
              >
                <p className="text-xs font-extrabold text-sky-600">BƯỚC 01</p>
                <h4 className="mt-1 font-bold text-slate-900">
                  🧭 Khám phá bản thân (RIASEC)
                </h4>
                <p className="mt-1.5 text-xs leading-5 text-slate-600">
                  12 câu hỏi trắc nghiệm nhanh giúp nhận diện 3 nhóm xu hướng
                  nghề nghiệp nổi bật và nhóm ngành phù hợp.
                </p>
              </Link>

              <Link
                href="/career-mentor"
                onClick={() => setIntroOpen(false)}
                className="rounded-2xl border border-slate-200 p-4 transition hover:border-sky-400 hover:bg-sky-50/40"
              >
                <p className="text-xs font-extrabold text-indigo-600">
                  BƯỚC 02
                </p>
                <h4 className="mt-1 font-bold text-slate-900">
                  🎯 Cố vấn AI Career Mentor
                </h4>
                <p className="mt-1.5 text-xs leading-5 text-slate-600">
                  Phân tích khoảng cách kỹ năng (Skill Gap), xây dựng lộ trình
                  30–90 ngày và hỏi đáp 1:1 cùng cố vấn AI.
                </p>
              </Link>

              <Link
                href="/ai-career"
                onClick={() => setIntroOpen(false)}
                className="rounded-2xl border border-slate-200 p-4 transition hover:border-sky-400 hover:bg-sky-50/40"
              >
                <p className="text-xs font-extrabold text-violet-600">
                  BƯỚC 03
                </p>
                <h4 className="mt-1 font-bold text-slate-900">
                  📄 AI Đọc CV & Khớp việc làm
                </h4>
                <p className="mt-1.5 text-xs leading-5 text-slate-600">
                  Trích xuất & dịch CV đa ngôn ngữ (Việt – Anh – Trung), chấm độ
                  phù hợp tự động với vị trí đang tuyển.
                </p>
              </Link>

              <Link
                href="/membership"
                onClick={() => setIntroOpen(false)}
                className="rounded-2xl border border-slate-200 p-4 transition hover:border-emerald-400 hover:bg-emerald-50/40"
              >
                <p className="text-xs font-extrabold text-emerald-600">
                  BƯỚC 04
                </p>
                <h4 className="mt-1 font-bold text-slate-900">
                  💎 Không gian Thành viên
                </h4>
                <p className="mt-1.5 text-xs leading-5 text-slate-600">
                  Lưu lịch sử đánh giá, quản lý việc làm yêu thích, nâng cấp hạn
                  mức AI với gói STUDENT & PRO.
                </p>
              </Link>
            </div>
          </div>
        </div>
      )}

      {/* CV SERVICE */}
      <section
        id="services"
        className="relative overflow-hidden bg-gradient-to-br from-sky-50 via-white to-blue-100 py-20"
      >
        <div className="pointer-events-none absolute -right-20 top-10 h-72 w-72 rounded-full bg-sky-300/25 blur-3xl" />
        <div className="pointer-events-none absolute -bottom-20 left-0 h-72 w-72 rounded-full bg-blue-300/20 blur-3xl" />

        <div className="relative mx-auto max-w-7xl px-6">
          <div className="grid items-center gap-12 md:grid-cols-2">
            <div>
              <p className="font-bold tracking-widest text-blue-600">
                CV SERVICE
              </p>
              <h2 className="mt-3 text-3xl font-extrabold leading-tight text-blue-950 md:text-4xl">
                Một CV chuyên nghiệp – Thêm cơ hội nghề nghiệp
              </h2>
              <p className="mt-5 leading-8 text-slate-600">
                D-CAREER hỗ trợ xây dựng, chỉnh sửa, dịch thuật và chuẩn hóa hồ
                sơ xin việc theo định hướng nghề nghiệp của bạn.
              </p>

              <div className="mt-7 space-y-4">
                {[
                  "Tạo CV mới chuyên nghiệp chuẩn ATS",
                  "Chỉnh sửa và chuẩn hóa bố cục hồ sơ",
                  "Dịch CV chuyên ngành Việt – Anh – Trung",
                  "Tối ưu từ khóa CV theo mô tả công việc (JD)",
                ].map((item) => (
                  <p
                    key={item}
                    className="flex items-center gap-3 font-medium text-slate-700"
                  >
                    <span className="flex h-6 w-6 items-center justify-center rounded-full bg-sky-100 font-bold text-blue-600">
                      ✓
                    </span>
                    {item}
                  </p>
                ))}
              </div>

              <Link
                href="/cv-service"
                className="mt-9 inline-block rounded-2xl bg-gradient-to-r from-sky-500 to-blue-700 px-7 py-4 font-bold text-white shadow-lg shadow-blue-200 transition hover:-translate-y-1"
              >
                Đăng ký dịch vụ CV →
              </Link>
            </div>

            {/* CV PREVIEW */}
            <div className="rounded-[2rem] border border-white bg-white/85 p-8 shadow-2xl shadow-blue-200/60 backdrop-blur-xl">
              <div className="rounded-2xl border border-sky-100 bg-white p-6">
                <div className="flex items-center gap-4 border-b border-sky-100 pb-5">
                  <div className="flex h-16 w-16 items-center justify-center rounded-full bg-gradient-to-br from-sky-200 to-blue-500 text-3xl text-white shadow-lg">
                    👤
                  </div>
                  <div>
                    <h3 className="text-xl font-extrabold text-blue-950">
                      YOUR CAREER
                    </h3>
                    <p className="text-sm text-slate-500">
                      Professional Resume
                    </p>
                  </div>
                </div>

                <div className="mt-7 space-y-6">
                  {[
                    ["w-1/3", "w-4/5"],
                    ["w-1/2", "w-3/4"],
                    ["w-2/5", "w-5/6"],
                  ].map(([heading, line], index) => (
                    <div key={index}>
                      <div
                        className={`h-3 ${heading} rounded-full bg-gradient-to-r from-sky-400 to-blue-600`}
                      />
                      <div className="mt-3 h-2 w-full rounded-full bg-sky-50" />
                      <div
                        className={`mt-2 h-2 ${line} rounded-full bg-sky-100`}
                      />
                    </div>
                  ))}
                </div>

                <div className="mt-7 rounded-xl bg-gradient-to-r from-sky-50 to-blue-100 p-4 text-center font-bold text-blue-700">
                  Build your career with D-CAREER
                </div>
              </div>
            </div>
          </div>

          {/* BẢNG GIÁ DỊCH VỤ CV - Cân đối 3 cột */}
          <div className="mt-14">
            <div className="text-center">
              <p className="font-bold tracking-widest text-blue-600">
                CV SERVICE PRICING
              </p>
              <h3 className="mt-2 text-2xl font-extrabold text-blue-950 md:text-3xl">
                Bảng giá dịch vụ thiết kế & tối ưu CV
              </h3>
              <p className="mt-2 text-sm leading-6 text-slate-600">
                Chi phí hợp lý dành cho sinh viên và người đi làm.
              </p>
            </div>

            <div className="mt-7 grid gap-6 md:grid-cols-3">
              {plans.map((plan) => (
                <div
                  key={plan.name}
                  className="flex flex-col rounded-3xl border border-sky-100 bg-white p-6 shadow-sm transition hover:-translate-y-1 hover:border-blue-300 hover:shadow-xl"
                >
                  <h4 className="text-lg font-extrabold text-blue-950">
                    {plan.name}
                  </h4>
                  <p className="mt-3 text-3xl font-black text-blue-600">
                    {plan.price}
                  </p>
                  <ul className="mt-5 flex-1 space-y-2.5 text-sm leading-6 text-slate-600">
                    {plan.features.map((feature) => (
                      <li key={feature} className="flex items-start gap-2">
                        <span className="mt-0.5 font-bold text-sky-600">✓</span>
                        <span>{feature}</span>
                      </li>
                    ))}
                  </ul>
                  <Link
                    href="/cv-service"
                    className="mt-6 block rounded-xl bg-gradient-to-r from-sky-500 to-blue-600 px-4 py-3 text-center text-sm font-bold text-white transition hover:from-sky-600 hover:to-blue-700"
                  >
                    Chọn gói {plan.name}
                  </Link>
                </div>
              ))}
            </div>
          </div>
        </div>
      </section>

      {/* ABOUT */}
      <section
        id="about"
        className="relative overflow-hidden px-6 py-20 text-center"
      >
        <div className="relative mx-auto max-w-7xl">
          <p className="font-bold tracking-widest text-cyan-300">
            ABOUT D-CAREER
          </p>
          <h2 className="mt-3 text-3xl font-extrabold text-white">
            Kết nối ứng viên với đúng cơ hội
          </h2>
          <p className="mx-auto mt-5 max-w-2xl leading-8 text-sky-100/90">
            D-CAREER là nền tảng kết nối ứng viên và doanh nghiệp tuyển dụng,
            ứng dụng AI hỗ trợ đánh giá năng lực, chuẩn hóa hồ sơ và đồng hành
            xuyên suốt hành trình phát triển sự nghiệp.
          </p>
        </div>
      </section>

      {/* CONTACT */}
      <section
        id="contact"
        className="relative overflow-hidden bg-gradient-to-br from-sky-500 via-blue-600 to-blue-800 px-6 py-16 text-white"
      >
        <div className="pointer-events-none absolute -right-20 -top-24 h-80 w-80 rounded-full bg-white/15 blur-3xl" />
        <div className="pointer-events-none absolute -bottom-24 -left-20 h-80 w-80 rounded-full bg-sky-200/20 blur-3xl" />

        <div className="relative mx-auto max-w-5xl">
          <div className="text-center">
            <p className="font-bold tracking-widest text-sky-100">
              CONTACT & DOANH NGHIỆP
            </p>
            <h2 className="mt-3 text-3xl font-extrabold md:text-4xl">
              Đồng hành cùng Ứng viên & Nhà tuyển dụng
            </h2>
            <p className="mx-auto mt-4 max-w-2xl leading-7 text-blue-50">
              Bạn đang tìm kiếm cơ hội việc làm, cần tư vấn hồ sơ CV hoặc là
              doanh nghiệp muốn hợp tác đăng tin tuyển dụng? Hãy kết nối ngay
              với D-CAREER.
            </p>
          </div>

          <div className="mt-10 grid gap-5 md:grid-cols-3">
            <div className="rounded-3xl border border-white/30 bg-white/15 p-6 shadow-xl backdrop-blur-xl">
              <div className="flex h-12 w-12 items-center justify-center rounded-xl bg-white/20 text-2xl">
                ☎
              </div>
              <h3 className="mt-5 text-lg font-bold">Hotline trực tiếp</h3>
              <a
                href={`tel:${CONTACT_PHONE}`}
                className="mt-2 inline-block text-2xl font-extrabold text-white hover:text-sky-100"
              >
                {CONTACT_PHONE}
              </a>
              <p className="mt-2 text-sm text-blue-100">
                Hỗ trợ nhanh ứng viên và đối tác doanh nghiệp.
              </p>
              <a
                href={`tel:${CONTACT_PHONE}`}
                className="mt-5 inline-flex rounded-xl border border-white/60 px-5 py-3 font-bold text-white transition hover:bg-white hover:text-blue-700"
              >
                Gọi ngay
              </a>
            </div>

            <div className="rounded-3xl border border-white/30 bg-white/15 p-6 shadow-xl backdrop-blur-xl">
              <div className="flex h-12 w-12 items-center justify-center rounded-xl bg-white/20 text-2xl font-extrabold">
                Z
              </div>
              <h3 className="mt-5 text-lg font-bold">Zalo tư vấn</h3>
              <p className="mt-2 text-2xl font-extrabold text-white">
                {CONTACT_PHONE}
              </p>
              <p className="mt-2 text-sm text-blue-100">
                Nhắn tin trực tiếp với chuyên viên D-CAREER qua Zalo.
              </p>
              <a
                href={CONTACT_ZALO}
                target="_blank"
                rel="noopener noreferrer"
                className="mt-5 inline-flex rounded-xl bg-white px-5 py-3 font-bold text-blue-700 transition hover:bg-sky-50"
              >
                Chat qua Zalo →
              </a>
            </div>

            <div className="rounded-3xl border border-white/30 bg-white/15 p-6 shadow-xl backdrop-blur-xl">
              <div className="flex h-12 w-12 items-center justify-center rounded-xl bg-white/20 text-2xl">
                ✉
              </div>
              <h3 className="mt-5 text-lg font-bold">Email nhận CV & B2B</h3>
              <a
                href={`mailto:${CONTACT_EMAIL}`}
                className="mt-2 inline-block break-words text-base font-extrabold text-white hover:text-sky-100"
              >
                {CONTACT_EMAIL}
              </a>
              <p className="mt-2 text-sm text-blue-100">
                Gửi CV PDF hoặc yêu cầu hợp tác tuyển dụng doanh nghiệp.
              </p>
              <a
                href={GMAIL_LINK}
                target="_blank"
                rel="noopener noreferrer"
                className="mt-5 inline-flex rounded-xl bg-white px-5 py-3 font-bold text-blue-700 transition hover:bg-sky-50"
              >
                Gửi email ngay →
              </a>
            </div>
          </div>
        </div>
      </section>

      {/* FOOTER */}
      <footer className="bg-blue-950 px-6 py-8 text-center text-sm text-sky-100">
        <p className="text-2xl font-extrabold text-white">D-CAREER</p>
        <p className="mt-2">
          Nền tảng phát triển sự nghiệp & Kết nối tuyển dụng thông minh
        </p>
        <div className="mt-3 flex flex-wrap items-center justify-center gap-4 text-xs text-sky-200/80">
          <Link href="/jobs" className="hover:text-white">
            Việc làm
          </Link>
          <span>·</span>
          <Link href="/membership" className="hover:text-white">
            Gói thành viên
          </Link>
          <span>·</span>
          <Link href="/privacy-policy" className="hover:text-white">
            Chính sách bảo mật
          </Link>
          <span>·</span>
          <Link href="/terms" className="hover:text-white">
            Điều khoản sử dụng
          </Link>
        </div>
        <p className="mt-3">
          Hotline:{" "}
          <a href={`tel:${CONTACT_PHONE}`} className="hover:text-white">
            {CONTACT_PHONE}
          </a>
          {" · "}
          <a href={`mailto:${CONTACT_EMAIL}`} className="hover:text-white">
            {CONTACT_EMAIL}
          </a>
        </p>
        <p className="mt-4 text-xs text-sky-200/60">
          © 2026 D-CAREER. All rights reserved.
        </p>
      </footer>

      {/* FLOATING D-CAREER AI CHATBOT (Tự động ẩn khi đang mở Modal để không che nội dung) */}
      {!hasActiveModal && (
        <div className="fixed bottom-5 right-5 z-[90] flex flex-col items-end gap-3">
          {chatOpen && (
            <section
              className="flex h-[min(520px,calc(100vh-140px))] w-[min(380px,calc(100vw-32px))] flex-col overflow-hidden rounded-3xl border border-sky-100 bg-white shadow-2xl shadow-blue-950/25"
              aria-label="Trò chuyện với D-CAREER AI"
            >
              <div className="flex shrink-0 items-center gap-3 bg-gradient-to-r from-sky-500 to-blue-700 px-4 py-3.5 text-white">
                <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-white text-lg text-blue-600">
                  ✦
                </div>
                <div className="min-w-0 flex-1">
                  <p className="font-extrabold">D-CAREER AI</p>
                  <p className="text-xs text-blue-100">
                    Trợ lý tuyển dụng & tư vấn CV
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setChatOpen(false)}
                  aria-label="Đóng chatbot"
                  className="rounded-full px-3 py-1.5 text-xl leading-none transition hover:bg-white/15"
                >
                  ×
                </button>
              </div>

              <div className="flex-1 space-y-3 overflow-y-auto bg-slate-50 p-4">
                {chatMessages.map((item, index) => (
                  <div
                    key={`${item.role}-${index}`}
                    className={`flex ${item.role === "user" ? "justify-end" : "justify-start"}`}
                  >
                    <div
                      className={`max-w-[88%] break-words rounded-2xl px-4 py-3 text-sm leading-6 ${
                        item.role === "user"
                          ? "rounded-br-md bg-blue-600 text-white"
                          : "rounded-bl-md border border-sky-100 bg-white text-slate-700 shadow-sm"
                      }`}
                    >
                      {item.role === "assistant" ? (
                        <FormattedAiText text={item.content} />
                      ) : (
                        item.content
                      )}
                    </div>
                  </div>
                ))}
                {chatLoading && (
                  <div className="flex justify-start">
                    <div className="rounded-2xl rounded-bl-md border border-sky-100 bg-white px-4 py-3 text-sm text-slate-500 shadow-sm">
                      D-CAREER AI đang trả lời...
                    </div>
                  </div>
                )}
                {chatError && (
                  <p className="rounded-xl border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-700">
                    {chatError}
                  </p>
                )}
              </div>

              <form
                className="flex shrink-0 items-end gap-2 border-t border-slate-100 bg-white p-3"
                onSubmit={(event) => {
                  event.preventDefault();
                  void sendChatMessage();
                }}
              >
                <textarea
                  value={chatInput}
                  onChange={(event) => setChatInput(event.target.value)}
                  onKeyDown={(event) => {
                    if (event.key === "Enter" && !event.shiftKey) {
                      event.preventDefault();
                      void sendChatMessage();
                    }
                  }}
                  rows={1}
                  maxLength={4000}
                  placeholder="Nhập câu hỏi của bạn..."
                  aria-label="Tin nhắn gửi D-CAREER AI"
                  className="max-h-24 min-h-11 flex-1 resize-none rounded-2xl bg-slate-100 px-4 py-2.5 text-sm text-slate-800 outline-none transition placeholder:text-slate-400 focus:ring-2 focus:ring-sky-400"
                />
                <button
                  type="submit"
                  disabled={!chatInput.trim() || chatLoading}
                  className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-gradient-to-r from-sky-500 to-blue-700 text-lg font-bold text-white transition hover:brightness-110 disabled:cursor-not-allowed disabled:opacity-50"
                  aria-label="Gửi tin nhắn"
                >
                  ➤
                </button>
              </form>
              <p className="shrink-0 bg-white px-3 pb-2 text-center text-[10px] text-slate-400">
                Câu trả lời AI chỉ mang tính tham khảo.
              </p>
            </section>
          )}

          <div className="flex items-center gap-2.5">
            <a
              href={CONTACT_ZALO}
              target="_blank"
              rel="noopener noreferrer"
              aria-label="Liên hệ D-CAREER qua Zalo"
              className="flex h-12 items-center gap-2 rounded-full border border-white/70 bg-[#0068FF] px-4 text-sm font-bold text-white shadow-xl shadow-blue-900/25 transition hover:-translate-y-0.5 hover:bg-[#0055D4]"
            >
              <span className="flex h-6 w-6 items-center justify-center rounded-full bg-white text-xs font-black text-[#0068FF]">
                Z
              </span>
              <span className="hidden sm:inline">Zalo</span>
            </a>

            <button
              type="button"
              onClick={() => setChatOpen((open) => !open)}
              aria-label={
                chatOpen ? "Đóng trò chuyện" : "Mở trò chuyện với D-CAREER AI"
              }
              className="flex h-12 items-center gap-2 rounded-full bg-gradient-to-r from-sky-500 to-blue-700 px-5 text-sm font-bold text-white shadow-xl shadow-blue-900/30 transition hover:-translate-y-0.5 hover:shadow-2xl"
            >
              <span className="text-lg">✦</span>
              <span>{chatOpen ? "Đóng chat" : "Trợ lý AI"}</span>
            </button>
          </div>
        </div>
      )}
    </main>
  );
}
