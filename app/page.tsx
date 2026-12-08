
"use client";

import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import { supabase } from "@/lib/supabase";
import SiteLogo from "@/components/SiteLogo";

type ChatMessage = {
  role: "user" | "assistant";
  content: string;
};

type ChatQuota = {
  allowed: boolean;
  plan: "free" | "student" | "pro";
  feature: "chat_message";
  limit: number;
  used: number;
  remaining: number;
  period_start: string;
  reset_at: string;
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
  const [selectedJob, setSelectedJob] = useState<PublicJob | null>(null);
  const [jobsExpanded, setJobsExpanded] = useState(false);
  const [chatOpen, setChatOpen] = useState(false);
  const [chatInput, setChatInput] = useState("");
  const [chatLoading, setChatLoading] = useState(false);
  const [chatError, setChatError] = useState("");
  const [chatQuota, setChatQuota] = useState<ChatQuota | null>(null);
  const [chatMessages, setChatMessages] = useState<ChatMessage[]>([
    {
      role: "assistant",
      content:
        "Xin chào! Mình là trợ lý AI của D-CAREER. Bạn cần hỗ trợ tìm việc, tư vấn CV hay tìm hiểu dịch vụ của chúng mình?",
    },
  ]);

  // Cuộn ổn định tới khu vực trong trang, có tính khoảng trống của header cố định.
  function scrollToSection(sectionId?: string) {
    setMobileMenuOpen(false);
    if (!sectionId) {
      window.scrollTo({ top: 0, behavior: "smooth" });
      return;
    }

    const target = document.getElementById(sectionId);
    if (!target) return;
    const header = document.querySelector(".cvision-header");
    const headerHeight = header instanceof HTMLElement ? header.offsetHeight : 0;
    const top = target.getBoundingClientRect().top + window.scrollY - headerHeight - 12;
    window.scrollTo({ top: Math.max(0, top), behavior: "smooth" });
  }

  async function sendChatMessage() {
    const message = chatInput.trim();
    if (!message || chatLoading) return;

    setChatInput("");
    setChatError("");
    setChatMessages((current) => [...current, { role: "user", content: message }]);
    setChatLoading(true);

    try {
      // Lấy phiên đăng nhập hiện tại để API nhận diện đúng gói thành viên.
      const {
        data: { session },
      } = await supabase.auth.getSession();

      const headers: Record<string, string> = {
        "Content-Type": "application/json",
      };

      if (session?.access_token) {
        headers.Authorization = `Bearer ${session.access_token}`;
      }

      const response = await fetch("/api/ai/chat", {
        method: "POST",
        headers,
        body: JSON.stringify({ message }),
      });
      const data = await response.json();

      // Cập nhật hạn mức kể cả khi API trả về 429 (đã hết lượt).
      if (data.quota) {
        setChatQuota(data.quota as ChatQuota);
      }

      if (!response.ok || !data.success || typeof data.reply !== "string") {
        throw new Error(data.error || "Trợ lý AI chưa thể trả lời. Vui lòng thử lại.");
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
        .select("id, title, company_name, location, salary, description, requirements, status, created_at")
        .order("created_at", { ascending: false });

      if (!isMounted) return;

      if (error) {
        console.error("Không tải được việc làm công khai:", error.message);
        setJobsError("Chưa thể tải danh sách việc làm. Vui lòng thử tải lại trang sau.");
        setJobs([]);
      } else {
        setJobs((data || []) as PublicJob[]);
      }

      setJobsLoading(false);
    }

    loadPublicJobs();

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

      return matchesKeyword && matchesLocation;
    });
  }, [jobs, jobKeyword, jobLocation]);

  const displayedJobs = jobsExpanded ? filteredJobs : filteredJobs.slice(0, 6);

  return (
    <main className="min-h-screen bg-transparent text-slate-700">
      {/* HEADER — transparent overlay */}
      <header className="cvision-header fixed inset-x-0 top-0 z-50">
        <div className="mx-auto flex max-w-[1500px] items-center justify-between gap-4 px-5 py-5 sm:px-8 lg:px-12">
          <Link href="/" aria-label="D-CAREER - Trang chủ" onClick={() => setMobileMenuOpen(false)} className="shrink-0">
            <SiteLogo size="large" />
          </Link>

          <nav className="hidden items-center gap-7 text-sm font-semibold text-white lg:flex">
            <Link href="/" onClick={(event) => { event.preventDefault(); scrollToSection(); }} className="cvision-nav-link cvision-nav-link-active">Trang chủ</Link>
            <Link href="#jobs" onClick={(event) => { event.preventDefault(); scrollToSection("jobs"); }} className="cvision-nav-link">Việc làm</Link>
            <Link href="/membership" className="cvision-nav-link">Gói thành viên</Link>
            <Link href="#services" onClick={(event) => { event.preventDefault(); scrollToSection("services"); }} className="cvision-nav-link">Dịch vụ CV</Link>
            <Link href="#contact" onClick={(event) => { event.preventDefault(); scrollToSection("contact"); }} className="cvision-nav-link">Doanh nghiệp</Link>
            <Link href="#about" onClick={(event) => { event.preventDefault(); scrollToSection("about"); }} className="cvision-nav-link">Về D-CAREER</Link>
          </nav>

          <div className="flex shrink-0 items-center gap-3">
            <Link href="/admin/login" className="hidden rounded-xl border border-cyan-200/80 bg-white/5 px-6 py-3 text-sm font-bold text-white backdrop-blur-sm transition hover:bg-cyan-200 hover:text-slate-950 sm:inline-flex">
              Đăng nhập
            </Link>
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
            className="mx-4 rounded-2xl border border-slate-200 bg-white p-3 text-slate-900 shadow-xl lg:hidden"
          >
            <div className="flex flex-col gap-1">
              {[
                ["Trang chủ", "/"],
                ["Việc làm", "#jobs"],
                ["Gói thành viên", "/membership"],
                ["Dịch vụ CV", "#services"],
                ["Doanh nghiệp", "#contact"],
                ["Về D-CAREER", "#about"],
                ["Đăng nhập", "/admin/login"],
              ].map(([label, href]) => (
                <Link key={label} href={href} onClick={(event) => {
                  if (href.startsWith("#")) {
                    event.preventDefault();
                    scrollToSection(href.slice(1));
                  } else if (href === "/") {
                    event.preventDefault();
                    scrollToSection();
                  } else {
                    setMobileMenuOpen(false);
                  }
                }} className="rounded-xl px-4 py-3 text-sm font-semibold text-slate-900 transition hover:bg-sky-50 hover:text-sky-600">
                  {label}
                </Link>
              ))}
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

            <h1 className="cvision-hero__title text-6xl font-black uppercase leading-[.9] tracking-[-.065em] sm:text-7xl md:text-8xl xl:text-[8.5rem]">
              <span className="block italic">D-CAREER<span className="text-cyan-300">.</span></span>
              <span className="cvision-hero__title-accent mt-3 block text-4xl italic leading-[1.05] sm:text-5xl md:text-6xl xl:text-[5.2rem]">
                KẾT NỐI NHÂN TÀI.
              </span>
              <span className="cvision-hero__title-accent block text-4xl italic leading-[1.05] sm:text-5xl md:text-6xl xl:text-[5.2rem]">
                KIẾN TẠO TƯƠNG LAI.
              </span>
            </h1>

            <p className="mt-7 max-w-2xl text-base font-medium leading-8 text-white/90 sm:text-lg">
              Nền tảng tuyển dụng thông minh, kết nối ứng viên tiềm năng với doanh nghiệp trong kỷ nguyên số.
            </p>

            <div className="mt-8 flex flex-wrap gap-4">
              <Link href="#jobs" onClick={(event) => { event.preventDefault(); scrollToSection("jobs"); }} className="cvision-hero__primary inline-flex items-center gap-3 rounded-md px-8 py-4 text-base font-extrabold text-slate-950 transition hover:-translate-y-1">
                Tìm việc làm <span aria-hidden="true">↗</span>
              </Link>
              <Link
                href="/ai-career"
                className="inline-flex items-center gap-3 rounded-md border border-white/75 bg-white/5 px-8 py-4 text-base font-bold text-white backdrop-blur-sm transition hover:bg-white hover:text-slate-950"
              >
                CV AI & Việc làm
              </Link>
              <Link
                href="#services"
                onClick={(event) => { event.preventDefault(); scrollToSection("services"); }}
                className="inline-flex items-center gap-3 rounded-md border border-cyan-200/80 bg-cyan-300/10 px-8 py-4 text-base font-bold text-white backdrop-blur-sm transition hover:bg-cyan-200 hover:text-slate-950"
              >
                Dịch vụ CV <span aria-hidden="true">↗</span>
              </Link>
            </div>
          </div>
        </div>

        <div className="absolute bottom-8 left-6 right-6 z-10 mx-auto flex max-w-[1500px] items-end justify-between gap-6 px-0 text-white sm:left-10 sm:right-10 lg:left-14 lg:right-14">
          <div className="hidden items-center gap-3 text-sm font-medium text-white sm:flex">
            <span className="flex h-11 w-11 items-center justify-center rounded-full border border-white/80 text-lg">▶</span>
            <span>Xem video giới thiệu</span>
          </div>
          <div className="flex flex-1 items-center justify-center gap-5 border-t border-white/35 pt-5 text-xs font-bold uppercase tracking-wider sm:gap-10 sm:text-sm">
            <Link href="/" onClick={(event) => { event.preventDefault(); scrollToSection(); }} className="cvision-hero__step cvision-hero__step-active"><span>01</span><span>Trang chủ</span></Link>
            <Link href="#jobs" onClick={(event) => { event.preventDefault(); scrollToSection("jobs"); }} className="cvision-hero__step"><span>02</span><span>Việc làm</span></Link>
            <Link href="#contact" onClick={(event) => { event.preventDefault(); scrollToSection("contact"); }} className="cvision-hero__step"><span>03</span><span>Doanh nghiệp</span></Link>
            <Link href="#about" onClick={(event) => { event.preventDefault(); scrollToSection("about"); }} className="cvision-hero__step hidden sm:flex"><span>04</span><span>Về D-CAREER</span></Link>
          </div>
          <Link href="#jobs" onClick={(event) => { event.preventDefault(); scrollToSection("jobs"); }} className="hidden flex-col items-center gap-2 text-xs font-semibold uppercase tracking-widest text-white sm:flex">
            <span>Scroll to explore</span>
            <span className="text-3xl">↓</span>
          </Link>
        </div>
      </section>

      {/* JOB SEARCH */}
      <section id="jobs" className="relative mx-auto max-w-7xl px-6 py-24">
        <div className="text-center">
          <p className="font-bold tracking-widest text-blue-500">CAREER OPPORTUNITIES</p>
          <h2 className="mt-3 text-3xl font-extrabold text-blue-950 md:text-4xl">
            Việc làm đang tuyển dụng
          </h2>
          <p className="mt-3 text-slate-500">
            Các vị trí đang được D-CAREER cập nhật trực tiếp từ hệ thống tuyển dụng.
          </p>
        </div>

        <div className="mx-auto mt-8 flex max-w-3xl flex-col gap-3 rounded-2xl border border-sky-100 bg-white p-3 shadow-xl shadow-sky-100/70 sm:flex-row">
          <input
            value={jobKeyword}
            onChange={(event) => setJobKeyword(event.target.value)}
            placeholder="Nhập vị trí hoặc tên công ty..."
            aria-label="Tìm theo vị trí hoặc tên công ty"
            className="min-w-0 flex-1 rounded-xl bg-sky-50 px-4 py-3 outline-none transition focus:ring-2 focus:ring-sky-400"
          />
          <input
            value={jobLocation}
            onChange={(event) => setJobLocation(event.target.value)}
            placeholder="Địa điểm..."
            aria-label="Lọc theo địa điểm"
            className="min-w-0 flex-1 rounded-xl bg-sky-50 px-4 py-3 outline-none transition focus:ring-2 focus:ring-sky-400"
          />
          <button
            type="button"
            onClick={() => {
              setJobKeyword("");
              setJobLocation("");
            }}
            className="rounded-xl border border-sky-200 px-6 py-3 font-bold text-blue-600 transition hover:bg-sky-50"
          >
            Xóa lọc
          </button>
        </div>

        <div className="mt-5 text-center text-sm text-slate-500">
          {jobsLoading
            ? "Đang tải việc làm..."
            : `Tìm thấy ${filteredJobs.length} / ${jobs.length} vị trí đang tuyển`}
        </div>

        {jobsError && (
          <div className="mx-auto mt-8 max-w-3xl rounded-2xl border border-amber-200 bg-amber-50 p-5 text-center text-sm text-amber-800">
            {jobsError}
          </div>
        )}

        {!jobsLoading && !jobsError && filteredJobs.length === 0 && (
          <div className="mx-auto mt-8 max-w-3xl rounded-2xl border border-dashed border-sky-200 bg-sky-50/60 p-10 text-center">
            <div className="text-4xl">🔎</div>
            <h3 className="mt-3 font-bold text-blue-950">
              {jobs.length === 0
                ? "Hiện chưa có vị trí nào đang tuyển."
                : "Không tìm thấy công việc phù hợp."}
            </h3>
            <p className="mt-2 text-sm text-slate-500">
              {jobs.length === 0
                ? "D-CAREER sẽ cập nhật cơ hội mới tại đây khi Admin đăng tin tuyển dụng."
                : "Bạn hãy thử thay đổi từ khóa hoặc địa điểm tìm kiếm."}
            </p>
          </div>
        )}

        <div className="mt-10 grid gap-6 md:grid-cols-2 xl:grid-cols-3">
          {displayedJobs.map((job) => (
            <article
              key={job.id}
              className="group flex flex-col rounded-3xl border border-sky-100 bg-white p-6 shadow-sm transition hover:-translate-y-1 hover:border-blue-300 hover:shadow-xl hover:shadow-sky-100"
            >
              <div className="flex items-center justify-between">
                <span className="rounded-lg bg-sky-50 px-3 py-1 text-xs font-bold text-blue-600">
                  Đang tuyển
                </span>
                <span className="text-xl">💼</span>
              </div>

              <h3 className="mt-5 text-xl font-bold text-blue-950">{job.title}</h3>
              <p className="mt-2 text-sm font-medium text-slate-500">
                {job.company_name || "Doanh nghiệp tuyển dụng"}
              </p>

              <div className="mt-5 flex-1 space-y-3 border-t border-sky-100 pt-4 text-sm text-slate-600">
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
                <a
                  href={createGmailComposeLink(
                    `Ứng tuyển ${job.title} - D-CAREER`,
                    `Xin chào D-CAREER,\n\nTôi quan tâm đến vị trí ${job.title}${job.company_name ? ` tại ${job.company_name}` : ""}.\n\nHọ và tên:\nSố điện thoại:\n\nTôi sẽ đính kèm CV trong email này.\n\nTrân trọng.`
                  )}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="rounded-xl bg-gradient-to-r from-sky-400 to-blue-600 py-3 text-center text-sm font-bold text-white transition hover:from-sky-500 hover:to-blue-700"
                >
                  Ứng tuyển
                </a>
              </div>
            </article>
          ))}
        </div>

        {filteredJobs.length > 6 && (
          <div className="mt-8 flex justify-center">
            <button
              type="button"
              onClick={() => setJobsExpanded((expanded) => !expanded)}
              aria-expanded={jobsExpanded}
              className="inline-flex w-full items-center justify-center gap-2 rounded-xl border border-sky-200 bg-white px-6 py-3 font-bold text-blue-600 shadow-sm transition hover:border-blue-400 hover:bg-sky-50 sm:w-auto"
            >
              {jobsExpanded
                ? "Thu gọn danh sách việc làm ↑"
                : `Xem tất cả ${filteredJobs.length} việc làm ↓`}
            </button>
          </div>
        )}

        {selectedJob && (
          <div
            className="fixed inset-0 z-[70] flex items-center justify-center bg-slate-950/50 p-4"
            role="dialog"
            aria-modal="true"
            aria-labelledby="public-job-title"
            onClick={(event) => {
              if (event.target === event.currentTarget) setSelectedJob(null);
            }}
          >
            <div className="max-h-[85vh] w-full max-w-2xl overflow-y-auto rounded-3xl bg-white p-6 shadow-2xl md:p-8">
              <div className="flex items-start justify-between gap-4">
                <div>
                  <span className="rounded-lg bg-sky-50 px-3 py-1 text-xs font-bold text-blue-600">
                    Đang tuyển
                  </span>
                  <h3 id="public-job-title" className="mt-4 text-2xl font-extrabold text-blue-950">
                    {selectedJob.title}
                  </h3>
                  <p className="mt-2 font-semibold text-slate-500">
                    {selectedJob.company_name || "Doanh nghiệp tuyển dụng"}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setSelectedJob(null)}
                  aria-label="Đóng chi tiết"
                  className="rounded-full bg-slate-100 px-3 py-2 font-bold text-slate-600 hover:bg-slate-200"
                >
                  ✕
                </button>
              </div>

              <div className="mt-6 grid gap-3 rounded-2xl bg-sky-50 p-4 text-sm text-slate-700 sm:grid-cols-2">
                <p>📍 Địa điểm: {selectedJob.location || "Chưa cập nhật"}</p>
                <p>💰 Mức lương: {selectedJob.salary || "Thỏa thuận"}</p>
              </div>

              <div className="mt-6">
                <h4 className="font-bold text-blue-950">Mô tả công việc</h4>
                <p className="mt-2 whitespace-pre-line text-sm leading-7 text-slate-600">
                  {selectedJob.description || "Thông tin đang được cập nhật."}
                </p>
              </div>

              <div className="mt-6">
                <h4 className="font-bold text-blue-950">Yêu cầu ứng viên</h4>
                <p className="mt-2 whitespace-pre-line text-sm leading-7 text-slate-600">
                  {selectedJob.requirements || "Thông tin đang được cập nhật."}
                </p>
              </div>

              <a
                href={createGmailComposeLink(
                  `Ứng tuyển ${selectedJob.title} - D-CAREER`,
                  `Xin chào D-CAREER,\n\nTôi muốn ứng tuyển vị trí ${selectedJob.title}.\n\nHọ và tên:\nSố điện thoại:\n\nTôi sẽ đính kèm CV trong email này.\n\nTrân trọng.`
                )}
                target="_blank"
                rel="noopener noreferrer"
                className="mt-8 block rounded-xl bg-gradient-to-r from-sky-400 to-blue-600 px-6 py-3 text-center font-bold text-white transition hover:from-sky-500 hover:to-blue-700"
              >
                Gửi CV ứng tuyển qua email
              </a>
            </div>
          </div>
        )}
      </section>

      {/* CV SERVICE */}
      <section id="services" className="relative overflow-hidden bg-gradient-to-br from-sky-50 via-white to-blue-100 py-20">
        <div className="pointer-events-none absolute -right-20 top-10 h-72 w-72 rounded-full bg-sky-300/25 blur-3xl" />
        <div className="pointer-events-none absolute -bottom-20 left-0 h-72 w-72 rounded-full bg-blue-300/20 blur-3xl" />

        <div className="relative mx-auto grid max-w-7xl items-center gap-12 px-6 md:grid-cols-2">
          <div>
            <p className="font-bold tracking-widest text-blue-500">CV SERVICE</p>
            <h2 className="mt-3 text-3xl font-extrabold leading-tight text-blue-950 md:text-4xl">
              Một CV chuyên nghiệp – Thêm cơ hội nghề nghiệp
            </h2>
            <p className="mt-5 leading-8 text-slate-600">
              D-CAREER hỗ trợ xây dựng, chỉnh sửa, dịch thuật và chuẩn hóa
              hồ sơ xin việc theo định hướng nghề nghiệp của bạn.
            </p>

            <div className="mt-7 space-y-4">
              {[
                "Tạo CV mới chuyên nghiệp",
                "Chỉnh sửa và chuẩn hóa CV",
                "Dịch CV Việt – Anh – Trung",
                "Tối ưu CV theo mô tả công việc",
              ].map((item) => (
                <p key={item} className="flex items-center gap-3 font-medium text-slate-700">
                  <span className="flex h-6 w-6 items-center justify-center rounded-full bg-sky-100 font-bold text-blue-600">
                    ✓
                  </span>
                  {item}
                </p>
              ))}
            </div>

            <Link
              href="/cv-service"
              className="mt-9 inline-block rounded-2xl bg-gradient-to-r from-sky-400 to-blue-700 px-7 py-4 font-bold text-white shadow-lg shadow-blue-200 transition hover:-translate-y-1"
            >
              Đăng ký dịch vụ CV →
            </Link>

            {/* BẢNG GIÁ DỊCH VỤ CV */}
            <div className="mt-10">
              <div className="text-center md:text-left">
                <p className="font-bold text-blue-500">CV SERVICE PRICING</p>
                <h3 className="mt-2 text-2xl font-extrabold text-blue-950">
                  Bảng giá dịch vụ CV
                </h3>
                <p className="mt-2 text-sm leading-6 text-slate-600">
                  Lựa chọn gói dịch vụ phù hợp với nhu cầu của bạn.
                </p>
              </div>

              <div className="mt-5 grid gap-4 sm:grid-cols-2">
                {plans.map((plan) => (
                  <div
                    key={plan.name}
                    className="flex flex-col rounded-2xl border border-sky-100 bg-white/90 p-5 shadow-sm backdrop-blur transition hover:-translate-y-1 hover:border-blue-300 hover:shadow-lg"
                  >
                    <h4 className="text-lg font-bold text-blue-950">{plan.name}</h4>
                    <ul className="mt-3 flex-1 space-y-2 text-sm leading-6 text-slate-600">
                      {plan.features.map((feature) => (
                        <li key={feature} className="flex items-start gap-2">
                          <span className="mt-0.5 font-bold text-sky-600">✓</span>
                          <span>{feature}</span>
                        </li>
                      ))}
                    </ul>
                    <p className="mt-5 text-2xl font-extrabold text-blue-600">
                      {plan.price}
                    </p>
                    <Link
                      href="/cv-service"
                      className="mt-5 block rounded-xl bg-gradient-to-r from-sky-400 to-blue-600 px-4 py-3 text-center text-sm font-bold text-white transition hover:from-sky-500 hover:to-blue-700"
                    >
                      Chọn gói này
                    </Link>
                  </div>
                ))}
              </div>
            </div>
          </div>

          {/* CV PREVIEW */}
          <div className="rounded-[2rem] border border-white bg-white/80 p-8 shadow-2xl shadow-blue-200/60 backdrop-blur-xl">
            <div className="rounded-2xl border border-sky-100 bg-white p-6">
              <div className="flex items-center gap-4 border-b border-sky-100 pb-5">
                <div className="flex h-16 w-16 items-center justify-center rounded-full bg-gradient-to-br from-sky-200 to-blue-500 text-3xl text-white shadow-lg">
                  👤
                </div>
                <div>
                  <h3 className="text-xl font-extrabold text-blue-950">YOUR CAREER</h3>
                  <p className="text-sm text-slate-500">Professional Resume</p>
                </div>
              </div>

              <div className="mt-7 space-y-6">
                {[
                  ["w-1/3", "w-4/5"],
                  ["w-1/2", "w-3/4"],
                  ["w-2/5", "w-5/6"],
                ].map(([heading, line], index) => (
                  <div key={index}>
                    <div className={`h-3 ${heading} rounded-full bg-gradient-to-r from-sky-400 to-blue-600`} />
                    <div className="mt-3 h-2 w-full rounded-full bg-sky-50" />
                    <div className={`mt-2 h-2 ${line} rounded-full bg-sky-100`} />
                  </div>
                ))}
              </div>

              <div className="mt-7 rounded-xl bg-gradient-to-r from-sky-50 to-blue-100 p-4 text-center font-bold text-blue-600">
                Build your career with D-CAREER
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* ABOUT */}
      <section id="about" className="relative overflow-hidden px-6 py-20 text-center">
        <div className="pointer-events-none absolute left-1/2 top-0 h-64 w-64 -translate-x-1/2 rounded-full bg-sky-100/70 blur-3xl" />
        <div className="relative mx-auto max-w-7xl">
          <p className="font-bold tracking-widest text-blue-500">ABOUT D-CAREER</p>
          <h2 className="mt-3 text-3xl font-extrabold text-blue-950">
            Kết nối ứng viên với đúng cơ hội
          </h2>
          <p className="mx-auto mt-5 max-w-2xl leading-8 text-slate-600">
            D-CAREER là nền tảng kết nối ứng viên và doanh nghiệp tuyển dụng,
            hỗ trợ tiếp nhận hồ sơ, giới thiệu ứng viên và đồng hành trong
            suốt quá trình tuyển dụng.
          </p>
        </div>
      </section>

      {/* CONTACT */}
      <section id="contact" className="relative overflow-hidden bg-gradient-to-br from-sky-500 via-blue-600 to-blue-800 px-6 py-16 text-white">
        <div className="pointer-events-none absolute -right-20 -top-24 h-80 w-80 rounded-full bg-white/15 blur-3xl" />
        <div className="pointer-events-none absolute -bottom-24 -left-20 h-80 w-80 rounded-full bg-sky-200/20 blur-3xl" />

        <div className="relative mx-auto max-w-5xl">
          <div className="text-center">
            <p className="font-bold tracking-widest text-sky-100">CONTACT D-CAREER</p>
            <h2 className="mt-3 text-3xl font-extrabold md:text-4xl">
              Bắt đầu hành trình cùng D-CAREER
            </h2>
            <p className="mx-auto mt-4 max-w-2xl leading-7 text-blue-50">
              Bạn đang tìm kiếm cơ hội việc làm hoặc muốn gửi hồ sơ ứng tuyển?
              Hãy liên hệ với D-CAREER qua điện thoại hoặc email.
            </p>
          </div>

          <div className="mt-10 grid gap-5 md:grid-cols-2 xl:grid-cols-3">
            <div className="rounded-3xl border border-white/30 bg-white/15 p-6 shadow-xl backdrop-blur-xl">
              <div className="flex h-12 w-12 items-center justify-center rounded-xl bg-white/20 text-2xl">
                ☎
              </div>
              <h3 className="mt-5 text-lg font-bold">Hotline</h3>
              <a
                href={`tel:${CONTACT_PHONE}`}
                className="mt-2 inline-block text-2xl font-extrabold text-white hover:text-sky-100"
              >
                {CONTACT_PHONE}
              </a>
              <p className="mt-2 text-sm text-blue-100">
                Nhấn vào số điện thoại để gọi trực tiếp.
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
              <p className="mt-2 text-lg font-extrabold text-white">
                0865023960
              </p>
              <p className="mt-2 text-sm text-blue-100">
                Nhắn tin trực tiếp với D-CAREER qua Zalo.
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
              <h3 className="mt-5 text-lg font-bold">Email nhận CV</h3>
              <a
                href={`mailto:${CONTACT_EMAIL}`}
                className="mt-2 inline-block break-all text-lg font-extrabold text-white hover:text-sky-100"
              >
                {CONTACT_EMAIL}
              </a>
              <p className="mt-2 text-sm text-blue-100">
                Gửi CV của bạn dưới định dạng PDF để được hỗ trợ.
              </p>
              <a
                href={GMAIL_LINK}
                target="_blank"
                rel="noopener noreferrer"
                className="mt-5 inline-flex rounded-xl bg-white px-5 py-3 font-bold text-blue-700 transition hover:bg-sky-50"
              >
                Gửi CV qua Gmail →
              </a>
            </div>
          </div>

          <p className="mt-6 text-center text-sm text-blue-100">
            Khi gửi email, vui lòng đính kèm file CV PDF từ thiết bị của bạn.
            Gmail sẽ mở sẵn địa chỉ nhận, tiêu đề và nội dung email.
          </p>

          <div className="mt-8 text-center">
            <Link
              href="#jobs"
              onClick={(event) => { event.preventDefault(); scrollToSection("jobs"); }}
              className="inline-block rounded-xl border border-white/60 px-7 py-3 font-bold text-white transition hover:bg-white hover:text-blue-700"
            >
              Khám phá cơ hội việc làm
            </Link>
          </div>
        </div>
      </section>

      {/* FOOTER */}
      <footer className="bg-blue-950 px-6 py-8 text-center text-sm text-sky-100">
        <p className="text-2xl font-extrabold text-white">D-CAREER</p>
        <p className="mt-2">
          Recruitment Management & CV Service Platform
        </p>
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
        <p className="mt-4">© 2026 D-CAREER. All rights reserved.</p>
      </footer>

      {/* FLOATING D-CAREER AI CHATBOT */}
      <div className="fixed bottom-5 right-5 z-[100] flex flex-col items-end gap-3">
        {chatOpen && (
          <section
            className="flex h-[min(560px,calc(100vh-110px))] w-[min(380px,calc(100vw-32px))] flex-col overflow-hidden rounded-3xl border border-sky-100 bg-white shadow-2xl shadow-blue-950/20"
            aria-label="Trò chuyện với D-CAREER AI"
          >
            <div className="flex items-center gap-3 bg-gradient-to-r from-sky-500 to-blue-700 px-4 py-4 text-white">
              <div className="flex h-11 w-11 items-center justify-center rounded-full bg-white text-xl text-blue-600">
                ✦
              </div>
              <div className="min-w-0 flex-1">
                <p className="font-extrabold">D-CAREER AI</p>
                <p className="text-xs text-blue-100">Trợ lý tuyển dụng trực tuyến</p>
              </div>
              <button
                type="button"
                onClick={() => setChatOpen(false)}
                aria-label="Đóng chatbot"
                className="rounded-full px-3 py-2 text-xl leading-none transition hover:bg-white/15"
              >
                ×
              </button>
            </div>

            {chatQuota && (
              <div className="border-b border-sky-100 bg-sky-50 px-4 py-2.5">
                <div className="flex items-center justify-between gap-3 text-xs">
                  <span className="font-bold uppercase text-blue-800">
                    Gói {chatQuota.plan.toUpperCase()}
                  </span>
                  <span className="font-semibold text-slate-600">
                    {chatQuota.remaining >= 2147483647
                      ? "Không giới hạn lượt"
                      : `Còn ${chatQuota.remaining}/${chatQuota.limit} lượt`}
                  </span>
                </div>
                {chatQuota.remaining < 2147483647 && (
                  <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-sky-100">
                    <div
                      className="h-full rounded-full bg-gradient-to-r from-sky-500 to-blue-600"
                      style={{
                        width: `${Math.min(
                          100,
                          chatQuota.limit > 0
                            ? (chatQuota.used / chatQuota.limit) * 100
                            : 0
                        )}%`,
                      }}
                    />
                  </div>
                )}
                <p className="mt-1 text-[10px] text-slate-500">
                  Hạn mức chatbot được làm mới vào đầu tháng tiếp theo.
                </p>
              </div>
            )}

            <div className="flex-1 space-y-3 overflow-y-auto bg-slate-50 p-4">
              {chatMessages.map((item, index) => (
                <div
                  key={`${item.role}-${index}`}
                  className={`flex ${item.role === "user" ? "justify-end" : "justify-start"}`}
                >
                  <div
                    className={`max-w-[88%] whitespace-pre-wrap break-words rounded-2xl px-4 py-3 text-sm leading-6 ${
                      item.role === "user"
                        ? "rounded-br-md bg-blue-600 text-white"
                        : "rounded-bl-md border border-sky-100 bg-white text-slate-700 shadow-sm"
                    }`}
                  >
                    {item.content}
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
              className="flex items-end gap-2 border-t border-slate-100 bg-white p-3"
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
                className="max-h-28 min-h-11 flex-1 resize-y rounded-2xl bg-slate-100 px-4 py-3 text-sm text-slate-800 outline-none transition placeholder:text-slate-400 focus:ring-2 focus:ring-sky-400"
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
            <p className="bg-white px-3 pb-2 text-center text-[10px] text-slate-400">
              Câu trả lời AI có thể cần được kiểm tra lại.
            </p>
          </section>
        )}

        <a
          href={CONTACT_ZALO}
          target="_blank"
          rel="noopener noreferrer"
          aria-label="Liên hệ D-CAREER qua Zalo"
          className="flex h-12 items-center gap-2 rounded-full border border-white/70 bg-[#0068FF] px-5 font-bold text-white shadow-xl shadow-blue-300/50 transition hover:-translate-y-1 hover:bg-[#0055D4]"
        >
          <span className="flex h-7 w-7 items-center justify-center rounded-full bg-white text-sm font-black text-[#0068FF]">
            Z
          </span>
          <span>Chat qua Zalo</span>
        </a>

        <button
          type="button"
          onClick={() => setChatOpen((open) => !open)}
          aria-label={chatOpen ? "Đóng trò chuyện" : "Mở trò chuyện với D-CAREER AI"}
          className="flex h-14 items-center gap-2 rounded-full bg-gradient-to-r from-sky-500 to-blue-700 px-5 font-bold text-white shadow-xl shadow-blue-300/60 transition hover:-translate-y-1 hover:shadow-2xl"
        >
          <span className="text-xl">✦</span>
          <span>{chatOpen ? "Đóng chat" : "Chat với D-CAREER"}</span>
        </button>
      </div>
    </main>
  );
}
