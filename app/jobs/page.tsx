"use client";

import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import { supabase } from "@/lib/supabase";
import SiteLogo from "@/components/SiteLogo";
import PublicAuthActions from "@/components/PublicAuthActions";
import {
  detectJobLanguageBadge,
  sanitizeAndDeduplicateJobs,
} from "@/lib/job-utils";
import {
  getAppliedJobs,
  getSavedJobs,
  recordAppliedJob,
  toggleSavedJob,
} from "@/lib/career-storage";

type Job = {
  id: string;
  title: string;
  location: string | null;
  salary: string | null;
  description: string | null;
  requirements: string | null;
  companies: { name: string } | null;
};

const inputClass =
  "w-full rounded-xl border border-sky-100 bg-white p-3.5 text-slate-700 outline-none transition placeholder:text-slate-400 focus:border-sky-400 focus:ring-4 focus:ring-sky-100";

export default function PublicJobsPage() {
  const [jobs, setJobs] = useState<Job[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState("");
  const [locationFilter, setLocationFilter] = useState("");
  const [languageFilter, setLanguageFilter] = useState<"all" | "vi" | "zh">(
    "all"
  );
  const [onlySaved, setOnlySaved] = useState(false);
  const [visibleJobsCount, setVisibleJobsCount] = useState(10);
  const [selectedJob, setSelectedJob] = useState<Job | null>(null);

  const [savedJobIds, setSavedJobIds] = useState<Set<string>>(new Set());
  const [appliedJobIds, setAppliedJobIds] = useState<Set<string>>(new Set());

  const [defaultName, setDefaultName] = useState("");
  const [defaultPhone, setDefaultPhone] = useState("");
  const [defaultEmail, setDefaultEmail] = useState("");

  const [fullName, setFullName] = useState("");
  const [phone, setPhone] = useState("");
  const [email, setEmail] = useState("");
  const [cvFile, setCvFile] = useState<File | null>(null);

  const [submitting, setSubmitting] = useState(false);
  const [success, setSuccess] = useState(false);

  useEffect(() => {
    setSavedJobIds(new Set(getSavedJobs().map((item) => item.id)));
    setAppliedJobIds(new Set(getAppliedJobs().map((item) => item.jobId)));
  }, []);

  useEffect(() => {
    let active = true;

    async function loadJobsAndUser() {
      const jobsPromise = supabase
        .from("jobs")
        .select(
          `
          id,
          title,
          location,
          salary,
          description,
          requirements,
          companies(name)
        `
        )
        .eq("status", "Đang tuyển")
        .order("created_at", { ascending: false });

      const sessionPromise = supabase.auth.getSession();

      const [{ data, error }, { data: sessionData }] = await Promise.all([
        jobsPromise,
        sessionPromise,
      ]);

      if (!active) return;

      if (error) {
        console.error("Lỗi tải việc làm:", error.message);
      } else {
        setJobs(
          sanitizeAndDeduplicateJobs((data || []) as unknown as Job[])
        );
      }

      setLoading(false);

      if (sessionData.session?.access_token) {
        try {
          const res = await fetch("/api/candidate/profile", {
            headers: {
              Authorization: `Bearer ${sessionData.session.access_token}`,
            },
            cache: "no-store",
          });
          const profileJson = await res.json();
          if (active && res.ok && profileJson.profile) {
            const p = profileJson.profile;
            setDefaultName(p.full_name || "");
            setDefaultPhone(p.phone || "");
            setDefaultEmail(p.email || sessionData.session.user.email || "");
          }
        } catch {
          // Ignore
        }
      }
    }

    void loadJobsAndUser();

    return () => {
      active = false;
    };
  }, []);

  const locationOptions = useMemo(() => {
    const locations = new Set<string>();
    for (const job of jobs) {
      if (job.location?.trim()) {
        locations.add(job.location.trim());
      }
    }
    return Array.from(locations).sort((a, b) => a.localeCompare(b, "vi"));
  }, [jobs]);

  const filteredJobs = useMemo(() => {
    const keyword = search.trim().toLocaleLowerCase("vi");
    const loc = locationFilter.trim().toLocaleLowerCase("vi");

    return jobs.filter((job) => {
      if (onlySaved && !savedJobIds.has(job.id)) return false;

      const matchesSearch =
        !keyword ||
        `${job.title} ${job.location || ""} ${job.companies?.name || ""}`
          .toLocaleLowerCase("vi")
          .includes(keyword);

      const matchesLocation =
        !loc || (job.location || "").toLocaleLowerCase("vi").includes(loc);

      const hasChinese = /[\u4e00-\u9fff]|tiếng trung|hsk/i.test(
        `${job.title} ${job.requirements || ""}`
      );
      const matchesLang =
        languageFilter === "all" ||
        (languageFilter === "zh" ? hasChinese : !hasChinese);

      return matchesSearch && matchesLocation && matchesLang;
    });
  }, [jobs, search, locationFilter, languageFilter, onlySaved, savedJobIds]);

  const displayedJobs = filteredJobs.slice(0, visibleJobsCount);

  function openJobModal(job: Job) {
    setSelectedJob(job);
    setSuccess(false);
    setFullName(defaultName);
    setPhone(defaultPhone);
    setEmail(defaultEmail);
    setCvFile(null);
  }

  function handleToggleSave(job: Job) {
    const updated = toggleSavedJob({
      id: job.id,
      title: job.title,
      company: job.companies?.name || "Doanh nghiệp đối tác D-CAREER",
      location: job.location || "Thỏa thuận",
      salary: job.salary || "Thỏa thuận",
    });
    setSavedJobIds(new Set(updated.items.map((item) => item.id)));
  }

  async function handleApply(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();

    if (!selectedJob) return;

    if (cvFile) {
      const allowedTypes = [
        "application/pdf",
        "application/msword",
        "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
      ];

      const extension = cvFile.name.split(".").pop()?.toLowerCase();

      if (
        !allowedTypes.includes(cvFile.type) ||
        !["pdf", "doc", "docx"].includes(extension || "")
      ) {
        alert("Vui lòng chọn CV định dạng PDF, DOC hoặc DOCX.");
        return;
      }

      if (cvFile.size > 5 * 1024 * 1024) {
        alert("CV không được vượt quá 5 MB.");
        return;
      }
    }

    setSubmitting(true);

    let cvPath: string | null = null;

    try {
      if (cvFile) {
        const safeName = cvFile.name.replace(/[^a-zA-Z0-9._-]/g, "_");
        cvPath = `${crypto.randomUUID()}-${safeName}`;

        const { error: uploadError } = await supabase.storage
          .from("candidate-cvs")
          .upload(cvPath, cvFile, {
            upsert: false,
            contentType: cvFile.type,
          });

        if (uploadError) {
          throw new Error("Không tải được CV: " + uploadError.message);
        }
      }

      const { error } = await supabase.rpc("apply_to_job", {
        p_full_name: fullName.trim(),
        p_phone: phone.trim(),
        p_email: email.trim() || null,
        p_job_id: selectedJob.id,
        p_cv_path: cvPath,
      });

      if (error) {
        throw new Error("Không gửi được hồ sơ: " + error.message);
      }

      const updatedApplied = recordAppliedJob({
        jobId: selectedJob.id,
        title: selectedJob.title,
        company:
          selectedJob.companies?.name || "Doanh nghiệp đối tác D-CAREER",
        location: selectedJob.location || "Thỏa thuận",
        cvName: cvFile?.name || null,
      });
      setAppliedJobIds(new Set(updatedApplied.map((item) => item.jobId)));

      setSuccess(true);
      setCvFile(null);
    } catch (error) {
      const message =
        error instanceof Error ? error.message : "Đã xảy ra lỗi.";
      alert(message);
    } finally {
      setSubmitting(false);
    }
  }

  function closeModal() {
    setSelectedJob(null);
    setSuccess(false);
    setCvFile(null);
  }

  return (
    <main className="min-h-screen overflow-hidden bg-gradient-to-b from-sky-50 via-white to-blue-50 text-slate-800">
      {/* HEADER */}
      <header className="sticky top-0 z-40 border-b border-sky-100/80 bg-white/95 shadow-sm backdrop-blur-xl">
        <div className="mx-auto flex max-w-6xl items-center justify-between px-5 py-4">
          <Link href="/" aria-label="D-CAREER - Trang chủ">
            <SiteLogo size="small" />
          </Link>

          <nav className="flex items-center gap-3 text-sm font-semibold sm:gap-5">
            <Link
              href="/"
              className="hidden text-slate-600 transition hover:text-sky-600 sm:inline"
            >
              Trang chủ
            </Link>
            <Link
              href="/ai-career"
              className="hidden text-slate-600 transition hover:text-sky-600 md:inline"
            >
              AI Đọc CV
            </Link>
            <Link
              href="/cv-service"
              className="rounded-full bg-sky-50 px-4 py-2 text-sky-700 transition hover:bg-sky-100"
            >
              Dịch vụ CV
            </Link>
            <PublicAuthActions variant="header" />
          </nav>
        </div>
      </header>

      {/* HERO */}
      <section className="relative isolate overflow-hidden bg-gradient-to-br from-sky-600 via-blue-600 to-blue-800 px-5 py-16 text-center text-white md:py-20">
        <div className="pointer-events-none absolute -left-20 -top-24 h-72 w-72 rounded-full bg-white/15 blur-3xl" />
        <div className="pointer-events-none absolute -bottom-32 -right-20 h-96 w-96 rounded-full bg-cyan-300/20 blur-3xl" />

        <div className="relative mx-auto max-w-3xl">
          <span className="inline-flex rounded-full border border-white/30 bg-white/15 px-5 py-2 text-xs font-bold uppercase tracking-[0.2em] text-sky-50 backdrop-blur">
            D-CAREER Careers
          </span>

          <h1 className="mt-6 text-3xl font-black leading-tight md:text-5xl">
            Khám phá cơ hội nghề nghiệp
            <span className="mt-2 block text-sky-100">
              Tìm công việc phù hợp với bạn
            </span>
          </h1>

          <p className="mx-auto mt-5 max-w-2xl text-sm leading-7 text-blue-50 md:text-base">
            Kết nối trực tiếp với doanh nghiệp, lưu các vị trí yêu thích và nộp
            hồ sơ ứng tuyển trực tuyến nhanh chóng.
          </p>
        </div>
      </section>

      {/* JOB LIST */}
      <section className="mx-auto max-w-6xl px-5 py-14">
        <div className="mb-8 text-center">
          <span className="text-xs font-bold uppercase tracking-[0.2em] text-sky-600">
            Career Opportunities
          </span>
          <h2 className="mt-2 text-2xl font-black text-slate-900 md:text-3xl">
            Việc làm đang tuyển
          </h2>
          <p className="mt-2 text-sm text-slate-500">
            Dữ liệu được chuẩn hóa và cập nhật liên tục từ hệ thống tuyển dụng
            D-CAREER.
          </p>
        </div>

        {/* BỘ LỌC TÌM KIẾM ĐẦY ĐỦ */}
        <div className="mb-8 rounded-3xl border border-sky-100 bg-white p-4 shadow-lg shadow-sky-100/50 md:p-5">
          <div className="grid gap-3 md:grid-cols-[1.5fr_1fr_1fr_auto]">
            <div className="relative">
              <span className="absolute left-4 top-1/2 -translate-y-1/2 text-lg text-sky-500">
                ⌕
              </span>
              <input
                value={search}
                onChange={(e) => {
                  setSearch(e.target.value);
                  setVisibleJobsCount(10);
                }}
                placeholder="Tìm vị trí, kỹ năng hoặc công ty..."
                className="w-full rounded-2xl border border-sky-100 bg-sky-50/50 py-3.5 pl-11 pr-4 text-sm text-slate-700 outline-none transition placeholder:text-slate-400 focus:border-sky-400 focus:bg-white focus:ring-4 focus:ring-sky-100"
              />
            </div>

            <select
              value={locationFilter}
              onChange={(e) => {
                setLocationFilter(e.target.value);
                setVisibleJobsCount(10);
              }}
              aria-label="Lọc theo địa điểm"
              className="rounded-2xl border border-sky-100 bg-sky-50/50 px-4 py-3.5 text-sm font-medium text-slate-700 outline-none focus:border-sky-400 focus:bg-white"
            >
              <option value="">Tất cả địa điểm</option>
              {locationOptions.map((loc) => (
                <option key={loc} value={loc}>
                  {loc}
                </option>
              ))}
            </select>

            <select
              value={languageFilter}
              onChange={(e) => {
                setLanguageFilter(e.target.value as "all" | "vi" | "zh");
                setVisibleJobsCount(10);
              }}
              aria-label="Lọc theo ngôn ngữ"
              className="rounded-2xl border border-sky-100 bg-sky-50/50 px-4 py-3.5 text-sm font-medium text-slate-700 outline-none focus:border-sky-400 focus:bg-white"
            >
              <option value="all">Tất cả ngôn ngữ</option>
              <option value="vi">Tiếng Việt</option>
              <option value="zh">Song ngữ / Tiếng Trung</option>
            </select>

            <button
              type="button"
              onClick={() => {
                setOnlySaved((cur) => !cur);
                setVisibleJobsCount(10);
              }}
              className={`rounded-2xl border px-4 py-3.5 text-sm font-bold transition ${
                onlySaved
                  ? "border-rose-300 bg-rose-50 text-rose-600"
                  : "border-sky-100 bg-white text-slate-600 hover:bg-sky-50"
              }`}
            >
              ♥ Đã lưu ({savedJobIds.size})
            </button>
          </div>
        </div>

        <div className="mb-6 flex flex-wrap items-center justify-between gap-2">
          <h3 className="text-xl font-extrabold text-slate-800">
            Danh sách cơ hội
          </h3>
          <div className="flex items-center gap-2">
            {(search ||
              locationFilter ||
              languageFilter !== "all" ||
              onlySaved) && (
              <button
                type="button"
                onClick={() => {
                  setSearch("");
                  setLocationFilter("");
                  setLanguageFilter("all");
                  setOnlySaved(false);
                }}
                className="text-xs font-bold text-sky-600 hover:underline"
              >
                Xóa bộ lọc
              </button>
            )}
            <span className="rounded-full bg-sky-100 px-4 py-1.5 text-sm font-bold text-sky-700">
              {filteredJobs.length} vị trí
            </span>
          </div>
        </div>

        {loading ? (
          <div className="rounded-3xl border border-sky-100 bg-white py-16 text-center shadow-sm">
            <div className="mx-auto h-9 w-9 animate-spin rounded-full border-4 border-sky-100 border-t-sky-500" />
            <p className="mt-4 text-sm font-medium text-slate-500">
              Đang tải việc làm...
            </p>
          </div>
        ) : filteredJobs.length === 0 ? (
          <div className="rounded-3xl border border-sky-100 bg-white py-16 text-center shadow-sm">
            <div className="mx-auto flex h-16 w-16 items-center justify-center rounded-2xl bg-sky-50 text-3xl">
              🔎
            </div>
            <h3 className="mt-5 text-lg font-bold text-slate-800">
              Chưa có việc làm phù hợp bộ lọc
            </h3>
            <p className="mt-2 text-sm text-slate-500">
              Vui lòng thử từ khóa khác hoặc mở rộng điều kiện lọc.
            </p>
          </div>
        ) : (
          <div className="grid gap-5 md:grid-cols-2">
            {displayedJobs.map((job) => {
              const langBadge = detectJobLanguageBadge(
                job.title,
                job.description,
                job.requirements
              );
              const isSaved = savedJobIds.has(job.id);
              const isApplied = appliedJobIds.has(job.id);
              const companyName =
                job.companies?.name || "Doanh nghiệp đối tác D-CAREER";

              return (
                <article
                  key={job.id}
                  className="group flex flex-col rounded-3xl border border-sky-100 bg-white p-6 shadow-sm transition duration-300 hover:-translate-y-1 hover:border-sky-300 hover:shadow-xl hover:shadow-sky-100/70"
                >
                  <div className="flex items-start justify-between gap-3">
                    <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-gradient-to-br from-sky-100 to-blue-100 text-xl font-black text-sky-600 transition group-hover:from-sky-400 group-hover:to-blue-600 group-hover:text-white">
                      {companyName.charAt(0).toUpperCase()}
                    </div>
                    <div className="flex flex-wrap items-center gap-1.5">
                      {isApplied && (
                        <span className="rounded-full bg-emerald-100 px-3 py-1 text-xs font-bold text-emerald-800">
                          ✓ Đã ứng tuyển
                        </span>
                      )}
                      {langBadge && (
                        <span className="rounded-full bg-indigo-50 px-2.5 py-1 text-xs font-semibold text-indigo-700">
                          {langBadge}
                        </span>
                      )}
                      <span className="rounded-full border border-sky-100 bg-sky-50 px-3 py-1 text-xs font-bold text-sky-700">
                        Đang tuyển
                      </span>
                      <button
                        type="button"
                        onClick={() => handleToggleSave(job)}
                        aria-label={
                          isSaved ? "Bỏ lưu việc làm" : "Lưu việc làm"
                        }
                        className={`flex h-8 w-8 items-center justify-center rounded-full border text-sm transition ${
                          isSaved
                            ? "border-rose-200 bg-rose-50 text-rose-600"
                            : "border-slate-200 text-slate-400 hover:border-rose-200 hover:text-rose-500"
                        }`}
                      >
                        {isSaved ? "♥" : "♡"}
                      </button>
                    </div>
                  </div>

                  <p className="mt-4 text-sm font-bold text-sky-600">
                    {companyName}
                  </p>

                  <h3 className="mt-1.5 line-clamp-2 text-xl font-extrabold leading-snug text-slate-800">
                    {job.title}
                  </h3>

                  <div className="mt-4 flex-1 space-y-2.5 text-sm text-slate-500">
                    <p className="flex items-center gap-2">
                      <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-sky-50 text-sky-600">
                        📍
                      </span>
                      {job.location || "Thỏa thuận"}
                    </p>
                    <p className="flex items-center gap-2">
                      <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-sky-50 text-sky-600">
                        💰
                      </span>
                      {job.salary || "Lương thỏa thuận"}
                    </p>
                  </div>

                  <button
                    onClick={() => openJobModal(job)}
                    className="mt-6 w-full rounded-xl bg-gradient-to-r from-sky-500 to-blue-600 py-3.5 font-bold text-white shadow-md shadow-sky-100 transition hover:-translate-y-0.5 hover:from-sky-600 hover:to-blue-700 hover:shadow-lg"
                  >
                    {isApplied
                      ? "Xem lại chi tiết / Ứng tuyển lại →"
                      : "Xem chi tiết và ứng tuyển →"}
                  </button>
                </article>
              );
            })}
          </div>
        )}

        {!loading && filteredJobs.length > 10 && (
          <div className="mt-10 flex flex-col items-center justify-center gap-3">
            {visibleJobsCount < filteredJobs.length && (
              <button
                type="button"
                onClick={() =>
                  setVisibleJobsCount((current) =>
                    Math.min(current + 10, filteredJobs.length)
                  )
                }
                className="rounded-xl bg-gradient-to-r from-sky-500 to-blue-600 px-8 py-3.5 font-bold text-white shadow-lg shadow-sky-100 transition hover:-translate-y-0.5 hover:from-sky-600 hover:to-blue-700"
              >
                Xem thêm{" "}
                {Math.min(10, filteredJobs.length - visibleJobsCount)} việc làm
                ↓
              </button>
            )}

            {visibleJobsCount > 10 && (
              <button
                type="button"
                onClick={() => setVisibleJobsCount(10)}
                className="rounded-xl border border-sky-200 bg-white px-8 py-3 font-bold text-sky-700 transition hover:bg-sky-50"
              >
                Thu gọn danh sách ↑
              </button>
            )}

            <p className="text-xs text-slate-400">
              Đang hiển thị {displayedJobs.length} / {filteredJobs.length} việc
              làm
            </p>
          </div>
        )}
      </section>

      {/* JOB DETAIL AND APPLICATION MODAL */}
      {selectedJob && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center overflow-y-auto bg-slate-950/55 p-4 backdrop-blur-sm"
          onClick={(e) => {
            if (e.target === e.currentTarget) closeModal();
          }}
        >
          <div className="my-6 max-h-[90vh] w-full max-w-2xl overflow-y-auto rounded-3xl border border-sky-100 bg-white shadow-2xl">
            <div className="bg-gradient-to-r from-sky-500 to-blue-600 p-6 text-white md:p-8">
              <div className="flex items-start justify-between gap-4">
                <div>
                  <p className="text-sm font-semibold text-sky-100">
                    {selectedJob.companies?.name ||
                      "Doanh nghiệp đối tác D-CAREER"}
                  </p>
                  <h2 className="mt-2 text-2xl font-black leading-snug">
                    {selectedJob.title}
                  </h2>
                </div>

                <button
                  onClick={closeModal}
                  aria-label="Đóng cửa sổ"
                  className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-white/20 text-2xl text-white transition hover:bg-white/30"
                >
                  ×
                </button>
              </div>

              <div className="mt-5 flex flex-wrap gap-3 text-sm">
                <span className="rounded-full border border-white/20 bg-white/15 px-3 py-2">
                  📍 {selectedJob.location || "Thỏa thuận"}
                </span>
                <span className="rounded-full border border-white/20 bg-white/15 px-3 py-2">
                  💰 {selectedJob.salary || "Thỏa thuận"}
                </span>
              </div>
            </div>

            <div className="p-6 md:p-8">
              <div className="space-y-6">
                <section>
                  <h3 className="flex items-center gap-2 font-extrabold text-sky-700">
                    <span className="h-5 w-1 rounded-full bg-sky-500" />
                    Mô tả công việc
                  </h3>
                  <p className="mt-3 whitespace-pre-wrap text-sm leading-7 text-slate-600">
                    {selectedJob.description ||
                      "Thông tin đang được cập nhật."}
                  </p>
                </section>

                <section>
                  <h3 className="flex items-center gap-2 font-extrabold text-sky-700">
                    <span className="h-5 w-1 rounded-full bg-sky-500" />
                    Yêu cầu ứng viên
                  </h3>
                  <p className="mt-3 whitespace-pre-wrap text-sm leading-7 text-slate-600">
                    {selectedJob.requirements ||
                      "Thông tin đang được cập nhật."}
                  </p>
                </section>
              </div>

              <a
                href={`/ai-interview?jobId=${selectedJob.id}`}
                className="mt-5 block rounded-2xl border border-violet-200 bg-violet-50 px-4 py-3 text-sm font-bold text-violet-700 hover:bg-violet-100"
              >
                🎙️ Luyện phỏng vấn vị trí này với AI →
              </a>

              <div className="my-7 border-t border-sky-100" />

              <div className="mb-5">
                <span className="text-xs font-bold uppercase tracking-[0.2em] text-sky-500">
                  Apply Now
                </span>
                <h3 className="mt-1 text-xl font-black text-slate-800">
                  Ứng tuyển vị trí này
                </h3>
                <p className="mt-1.5 text-sm text-slate-500">
                  {defaultEmail
                    ? "Thông tin liên hệ của bạn đã được điền sẵn từ hồ sơ thành viên."
                    : "Điền thông tin liên hệ và đính kèm CV nếu bạn đã chuẩn bị."}
                </p>
              </div>

              {success ? (
                <div className="rounded-2xl border border-sky-200 bg-gradient-to-br from-sky-50 to-blue-50 p-6">
                  <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-sky-500 text-2xl text-white">
                    ✓
                  </div>
                  <h4 className="mt-4 text-lg font-extrabold text-sky-800">
                    Gửi hồ sơ thành công!
                  </h4>
                  <p className="mt-2 text-sm leading-6 text-sky-700">
                    D-CAREER đã tiếp nhận hồ sơ ứng tuyển của bạn và lưu vào
                    lịch sử ứng tuyển trên thiết bị. Chúng tôi sẽ liên hệ khi có
                    thông tin phù hợp.
                  </p>
                  <button
                    onClick={closeModal}
                    className="mt-5 rounded-xl bg-gradient-to-r from-sky-500 to-blue-600 px-6 py-3 font-bold text-white shadow-md shadow-sky-100 transition hover:from-sky-600 hover:to-blue-700"
                  >
                    Hoàn tất
                  </button>
                </div>
              ) : (
                <form onSubmit={handleApply} className="space-y-4">
                  <div>
                    <label className="mb-2 block text-sm font-semibold text-slate-700">
                      Họ và tên *
                    </label>
                    <input
                      required
                      value={fullName}
                      onChange={(e) => setFullName(e.target.value)}
                      placeholder="Nhập họ và tên"
                      className={inputClass}
                    />
                  </div>

                  <div className="grid gap-4 sm:grid-cols-2">
                    <div>
                      <label className="mb-2 block text-sm font-semibold text-slate-700">
                        Số điện thoại *
                      </label>
                      <input
                        required
                        type="tel"
                        value={phone}
                        onChange={(e) => setPhone(e.target.value)}
                        placeholder="Nhập số điện thoại"
                        className={inputClass}
                      />
                    </div>

                    <div>
                      <label className="mb-2 block text-sm font-semibold text-slate-700">
                        Email
                      </label>
                      <input
                        type="email"
                        value={email}
                        onChange={(e) => setEmail(e.target.value)}
                        placeholder="example@gmail.com"
                        className={inputClass}
                      />
                    </div>
                  </div>

                  <div>
                    <label className="mb-2 block text-sm font-semibold text-slate-700">
                      Đính kèm CV (PDF, DOC, DOCX)
                    </label>

                    <input
                      type="file"
                      accept=".pdf,.doc,.docx,application/pdf,application/msword,application/vnd.openxmlformats-officedocument.wordprocessingml.document"
                      onChange={(e) => setCvFile(e.target.files?.[0] || null)}
                      className={inputClass}
                    />

                    <p className="mt-2 text-xs text-slate-400">
                      Dung lượng tối đa 5 MB. Bạn có thể bỏ qua nếu chưa có CV.
                    </p>

                    {cvFile && (
                      <p className="mt-2 break-all text-sm font-medium text-sky-700">
                        ✓ Đã chọn: {cvFile.name}
                      </p>
                    )}
                  </div>

                  <button
                    type="submit"
                    disabled={submitting}
                    className="w-full rounded-xl bg-gradient-to-r from-sky-500 to-blue-600 py-4 font-extrabold text-white shadow-lg shadow-sky-100 transition hover:-translate-y-0.5 hover:from-sky-600 hover:to-blue-700 disabled:cursor-not-allowed disabled:opacity-50"
                  >
                    {submitting ? "Đang gửi hồ sơ..." : "Gửi hồ sơ ứng tuyển →"}
                  </button>

                  <p className="text-xs leading-5 text-slate-400">
                    Khi gửi hồ sơ, bạn đồng ý để D-CAREER sử dụng thông tin liên
                    hệ và CV nhằm xử lý yêu cầu ứng tuyển này.
                  </p>
                </form>
              )}
            </div>
          </div>
        </div>
      )}

      {/* FOOTER */}
      <footer className="border-t border-sky-100 bg-white px-5 py-8 text-center">
        <p className="font-extrabold tracking-wide text-sky-700">D-CAREER</p>
        <p className="mt-2 text-sm text-slate-400">
          © 2026 – Kết nối nhân tài và doanh nghiệp.
        </p>
      </footer>
    </main>
  );
}
