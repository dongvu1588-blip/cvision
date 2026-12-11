"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { supabase } from "@/lib/supabase";
import { sanitizeAndDeduplicateJobs } from "@/lib/job-utils";
import { saveLatestCvAnalysisHistory } from "@/lib/career-storage";

type Candidate = {
  full_name: string | null;
  birth_year: number | string | null;
  phone: string | null;
  email: string | null;
  address: string | null;
  province: string | null;
  education: string | null;
  languages: string[] | string | null;
  skills: string[] | string | null;
  experience: string | null;
  latest_position: string | null;
  latest_company: string | null;
};

type Job = {
  id: string;
  title: string;
  status: string;
  location: string | null;
  salary: string | null;
  description: string | null;
  requirements: string | null;
  companies: { name: string } | null;
};

type JobMatchResult = {
  job_id: string;
  job_title?: string;
  match_score: number;
  reasons?: string[];
  missing_skills?: string[];
  recommendation?: string;
};

type Quota = {
  allowed: boolean;
  plan: "free" | "student" | "pro";
  feature: string;
  limit: number;
  used: number;
  remaining: number;
  period_start: string;
  reset_at: string;
};

function formatList(value: string[] | string | null | undefined) {
  if (!value) return "Chưa cập nhật";

  if (Array.isArray(value)) {
    return value.length > 0 ? value.join(", ") : "Chưa cập nhật";
  }

  return value.trim() || "Chưa cập nhật";
}

function formatFileSize(bytes: number) {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / 1024 / 1024).toFixed(2)} MB`;
}

function planName(plan?: string) {
  switch (plan) {
    case "student":
      return "STUDENT";
    case "pro":
      return "PRO";
    default:
      return "FREE";
  }
}

function quotaText(quota: Quota | null, label: string) {
  if (!quota) return null;

  const unlimited = quota.limit >= 1000000000;

  return {
    label,
    used: quota.used,
    limit: unlimited ? "Không giới hạn" : quota.limit,
    remaining: unlimited ? "∞" : quota.remaining,
  };
}

export default function AIJobMatcher() {
  const [jobs, setJobs] = useState<Job[]>([]);
  const [file, setFile] = useState<File | null>(null);
  const [candidate, setCandidate] = useState<Candidate | null>(null);
  const [matches, setMatches] = useState<JobMatchResult[]>([]);
  const [summary, setSummary] = useState("");

  const [loading, setLoading] = useState(false);
  const [loadingJobs, setLoadingJobs] = useState(true);
  const [error, setError] = useState("");

  const [consent, setConsent] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [submitted, setSubmitted] = useState(false);

  const [plan, setPlan] = useState("free");
  const [planEndAt, setPlanEndAt] = useState<string | null>(null);
  const [isStaff, setIsStaff] = useState(false);
  const [cvQuota, setCvQuota] = useState<Quota | null>(null);
  const [jobQuota, setJobQuota] = useState<Quota | null>(null);

  useEffect(() => {
    let active = true;

    async function loadJobsAndPlan() {
      setLoadingJobs(true);

      const jobsPromise = supabase
        .from("jobs")
        .select(
          "id, title, location, salary, description, requirements, status, companies(name)"
        )
        .eq("status", "Đang tuyển")
        .order("created_at", { ascending: false });

      const sessionPromise = supabase.auth.getSession();

      const [{ data, error: jobsErr }, { data: sessionData }] =
        await Promise.all([jobsPromise, sessionPromise]);

      if (!active) return;

      if (jobsErr) {
        setError("Không tải được việc làm: " + jobsErr.message);
      } else {
        setJobs(
          sanitizeAndDeduplicateJobs((data || []) as unknown as Job[])
        );
      }

      setLoadingJobs(false);

      if (sessionData.session?.access_token) {
        try {
          const res = await fetch("/api/candidate/membership", {
            headers: {
              Authorization: `Bearer ${sessionData.session.access_token}`,
            },
            cache: "no-store",
          });
          const info = await res.json();
          if (active && res.ok && info.success && info.membership) {
            setPlan(info.membership.plan || "free");
            setPlanEndAt(info.membership.end_at || null);
            setIsStaff(info.role === "admin" || info.role === "recruiter");
          }
        } catch {
          // Giữ mặc định FREE nếu chưa kết nối được
        }
      }
    }

    void loadJobsAndPlan();

    return () => {
      active = false;
    };
  }, []);

  const MAX_FILE_SIZE = 20 * 1024 * 1024;

  const SUPPORTED_EXTENSIONS = [
    "pdf",
    "docx",
    "xlsx",
    "xls",
    "pptx",
    "jpg",
    "jpeg",
    "png",
    "webp",
    "txt",
    "csv",
    "rtf",
  ];

  const ACCEPTED_FILE_TYPES =
    ".pdf,.docx,.xlsx,.xls,.pptx,.jpg,.jpeg,.png,.webp,.txt,.csv,.rtf,application/pdf,application/vnd.openxmlformats-officedocument.wordprocessingml.document,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet,application/vnd.ms-excel,application/vnd.openxmlformats-officedocument.presentationml.presentation,image/jpeg,image/png,image/webp,text/plain,text/csv,application/rtf";

  function handleFileChange(selectedFile: File | null) {
    setError("");
    setConsent(false);
    setCandidate(null);
    setMatches([]);
    setSummary("");
    setSubmitted(false);

    if (!selectedFile) {
      setFile(null);
      return;
    }

    const extension =
      selectedFile.name.split(".").pop()?.toLowerCase() || "";

    if (!SUPPORTED_EXTENSIONS.includes(extension)) {
      setFile(null);
      setError(
        "Định dạng chưa được hỗ trợ. Vui lòng chọn PDF, DOCX, XLSX, XLS, PPTX, JPG, JPEG, PNG, WEBP, TXT, CSV hoặc RTF."
      );
      return;
    }

    if (selectedFile.size === 0 || selectedFile.size > MAX_FILE_SIZE) {
      setFile(null);
      setError("File phải lớn hơn 0 và không vượt quá 20 MB.");
      return;
    }

    setFile(selectedFile);
  }

  async function analyzeCV() {
    if (!file) {
      setError("Vui lòng chọn file CV trước.");
      return;
    }

    if (!consent) {
      setError(
        "Vui lòng xác nhận đồng ý gửi CV cho D-CAREER để được phân tích và tư vấn việc làm."
      );
      return;
    }

    if (jobs.length === 0) {
      setError("Hiện chưa có tin tuyển dụng đang tuyển để đối chiếu.");
      return;
    }

    setLoading(true);
    setError("");
    setCandidate(null);
    setMatches([]);
    setSummary("");
    setSubmitted(false);

    try {
      const {
        data: { session },
        error: sessionError,
      } = await supabase.auth.getSession();

      if (sessionError) {
        throw new Error(
          "Không thể kiểm tra phiên đăng nhập. Vui lòng tải lại trang."
        );
      }

      const headers: Record<string, string> = {};
      if (session?.access_token) {
        headers.Authorization = `Bearer ${session.access_token}`;
      }

      // BƯỚC 1: Gửi CV cho AI đọc.
      const formData = new FormData();
      formData.append("file", file);

      const readResponse = await fetch("/api/ai/read-cv", {
        method: "POST",
        headers,
        body: formData,
      });

      const readResult = await readResponse.json();

      if (readResult.quota) {
        setCvQuota(readResult.quota as Quota);
        setPlan(readResult.quota.plan || "free");
      }

      if (!readResponse.ok) {
        throw new Error(readResult.error || "AI không thể đọc file CV.");
      }

      const extractedCandidate = readResult.candidate as Candidate;

      if (!extractedCandidate) {
        throw new Error("AI chưa trích xuất được thông tin ứng viên.");
      }

      setCandidate(extractedCandidate);

      // BƯỚC 2: Đối chiếu việc làm (máy chủ tự truy vấn & lọc công việc tối ưu).
      const matchResponse = await fetch("/api/ai/job-match", {
        method: "POST",
        headers: {
          ...headers,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          candidate: extractedCandidate,
        }),
      });

      const matchResult = await matchResponse.json();

      if (matchResult.quota) {
        setJobQuota(matchResult.quota as Quota);
        setPlan(matchResult.quota.plan || "free");
      }

      if (!matchResponse.ok) {
        throw new Error(
          matchResult.error || "AI chưa thể đề xuất việc làm."
        );
      }

      const aiResult = matchResult.result;

      if (!aiResult) {
        throw new Error("AI không trả về kết quả phân tích.");
      }

      setSummary(aiResult.summary || "");

      const recommendations: JobMatchResult[] = Array.isArray(
        aiResult.recommendations
      )
        ? aiResult.recommendations
        : [];

      setMatches(recommendations);

      saveLatestCvAnalysisHistory({
        analyzedAt: new Date().toISOString(),
        fileName: file.name,
        fullName: extractedCandidate.full_name,
        latestPosition: extractedCandidate.latest_position,
        skills: Array.isArray(extractedCandidate.skills)
          ? extractedCandidate.skills.slice(0, 12)
          : extractedCandidate.skills
            ? [extractedCandidate.skills]
            : [],
        matchedJobsCount: recommendations.length,
      });

      // BƯỚC 3: Gửi CV về hệ thống D-CAREER (chỉ áp dụng cho luồng ứng viên/khách).
      if (!isStaff) {
        setSubmitting(true);

        const submitForm = new FormData();
        submitForm.append("file", file);
        submitForm.append("candidate", JSON.stringify(extractedCandidate));
        submitForm.append("consent", "true");
        submitForm.append("consent_policy_version", "1.0");

        const submitResponse = await fetch("/api/public/submit-cv", {
          method: "POST",
          headers,
          body: submitForm,
        });

        const submitResult = await submitResponse.json();

        if (!submitResponse.ok || !submitResult.success) {
          throw new Error(
            submitResult.error ||
              "AI đã phân tích nhưng chưa gửi được CV về D-CAREER."
          );
        }

        setSubmitted(true);
      }
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "Có lỗi khi phân tích CV. Vui lòng thử lại."
      );
    } finally {
      setLoading(false);
      setSubmitting(false);
    }
  }

  const cvDisplay = quotaText(cvQuota, "Phân tích CV");
  const jobDisplay = quotaText(jobQuota, "Đề xuất việc làm");

  return (
    <section className="mb-8 rounded-2xl border border-violet-200 bg-white p-5 shadow-sm md:p-6">
      {/* TIÊU ĐỀ */}
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <span className="inline-flex rounded-full bg-violet-50 px-3 py-1 text-xs font-bold text-violet-700">
            D-CAREER AI
          </span>

          <h2 className="mt-2 text-xl font-extrabold text-slate-800">
            AI phân tích CV và đề xuất việc làm
          </h2>

          <p className="mt-1 text-sm text-slate-500">
            Tải CV để AI tự động đọc hồ sơ, dịch thuật và đối chiếu vị trí phù
            hợp trong hệ thống.
          </p>
        </div>

        <span className="rounded-xl bg-violet-50 px-3 py-2 text-xs font-semibold text-violet-700">
          {loadingJobs
            ? "Đang tải..."
            : `${jobs.length} việc làm đang tuyển`}
        </span>
      </div>

      {/* HẠN MỨC THÀNH VIÊN */}
      <div className="mt-5 rounded-xl border border-violet-100 bg-violet-50/50 p-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <p className="text-xs font-medium text-slate-500">
              Gói thành viên hiện tại
            </p>
            <div className="mt-1 flex flex-wrap items-center gap-2">
              <p className="text-lg font-extrabold text-violet-700">
                {isStaff ? "INTERNAL STAFF (Không giới hạn)" : planName(plan)}
              </p>
              {planEndAt && (
                <span className="rounded-full bg-emerald-100 px-2.5 py-0.5 text-[11px] font-bold text-emerald-800">
                  Hiệu lực đến{" "}
                  {new Date(planEndAt).toLocaleDateString("vi-VN")}
                </span>
              )}
            </div>
          </div>

          {!isStaff && (
            <Link
              href="/membership"
              className="rounded-full border border-violet-200 bg-white px-3.5 py-1.5 text-xs font-bold text-violet-700 transition hover:bg-violet-100"
            >
              {plan === "free" ? "Nâng cấp gói ↗" : "Xem quyền lợi gói"}
            </Link>
          )}
        </div>

        <div className="mt-3 grid gap-3 sm:grid-cols-2">
          <div className="rounded-lg border border-violet-100 bg-white p-3">
            <p className="text-xs text-slate-500">Phân tích CV</p>

            {cvDisplay ? (
              <>
                <p className="mt-1 text-sm font-bold text-slate-800">
                  Đã dùng: {cvDisplay.used}/{cvDisplay.limit}
                </p>
                <p className="mt-1 text-xs text-emerald-700">
                  Còn lại: {cvDisplay.remaining}
                </p>
              </>
            ) : (
              <p className="mt-1 text-xs text-slate-500">
                {isStaff
                  ? "Không giới hạn lượt nội bộ"
                  : `Áp dụng theo hạn mức tháng của gói ${planName(plan)}`}
              </p>
            )}
          </div>

          <div className="rounded-lg border border-violet-100 bg-white p-3">
            <p className="text-xs text-slate-500">Đề xuất việc làm</p>

            {jobDisplay ? (
              <>
                <p className="mt-1 text-sm font-bold text-slate-800">
                  Đã dùng: {jobDisplay.used}/{jobDisplay.limit}
                </p>
                <p className="mt-1 text-xs text-emerald-700">
                  Còn lại: {jobDisplay.remaining}
                </p>
              </>
            ) : (
              <p className="mt-1 text-xs text-slate-500">
                {isStaff
                  ? "Không giới hạn lượt nội bộ"
                  : `Áp dụng theo hạn mức tháng của gói ${planName(plan)}`}
              </p>
            )}
          </div>
        </div>
      </div>

      {/* KHU VỰC TẢI CV */}
      <div className="mt-5 rounded-2xl border-2 border-dashed border-violet-200 bg-violet-50/40 p-5">
        <div className="text-center">
          <div className="text-4xl">📄</div>

          <h3 className="mt-2 font-bold text-slate-800">
            Tải CV ứng viên lên
          </h3>

          <p className="mt-1 text-xs text-slate-500">
            Hỗ trợ PDF, DOCX, XLSX, XLS, PPTX, JPG, PNG, WEBP, TXT, CSV, RTF ·
            Tối đa 20 MB
          </p>
        </div>

        <div className="mt-4 flex flex-col items-center gap-3">
          <label className="cursor-pointer rounded-xl bg-violet-600 px-5 py-3 text-sm font-bold text-white transition hover:bg-violet-700">
            📁 Chọn file CV
            <input
              type="file"
              accept={ACCEPTED_FILE_TYPES}
              className="hidden"
              disabled={loading}
              onChange={(e) => {
                handleFileChange(e.target.files?.[0] || null);
                e.currentTarget.value = "";
              }}
            />
          </label>

          {file && (
            <div className="flex w-full max-w-xl flex-wrap items-center justify-between gap-2 rounded-xl border border-violet-100 bg-white p-3">
              <div className="min-w-0">
                <p className="truncate text-sm font-bold text-slate-700">
                  📄 {file.name}
                </p>
                <p className="text-xs text-slate-400">
                  {formatFileSize(file.size)}
                </p>
              </div>

              <button
                type="button"
                disabled={loading}
                onClick={() => handleFileChange(null)}
                className="rounded-lg border border-red-100 px-3 py-2 text-xs font-semibold text-red-600 hover:bg-red-50 disabled:opacity-50"
              >
                Xóa file
              </button>
            </div>
          )}
        </div>
      </div>

      {/* XÁC NHẬN GỬI CV */}
      <label className="mt-4 flex cursor-pointer items-start gap-3 rounded-xl border border-slate-200 bg-slate-50 p-3 text-sm text-slate-600">
        <input
          type="checkbox"
          checked={consent}
          disabled={loading}
          onChange={(e) => setConsent(e.target.checked)}
          className="mt-1 h-4 w-4 accent-violet-600"
        />

        <span>
          Tôi đã đọc và đồng ý với{" "}
          <a
            href="/privacy-policy"
            target="_blank"
            rel="noopener noreferrer"
            className="font-semibold text-violet-700 underline underline-offset-2 hover:text-violet-900"
          >
            Chính sách bảo mật D-CAREER
          </a>
          . Tôi đồng ý để D-CAREER đọc, phân tích và lưu CV cùng thông tin liên
          hệ nhằm tư vấn, giới thiệu việc làm và cho phép bộ phận tuyển dụng
          D-CAREER liên hệ khi phù hợp.
        </span>
      </label>

      {/* NÚT PHÂN TÍCH */}
      <button
        type="button"
        onClick={analyzeCV}
        disabled={
          loading || loadingJobs || !file || !consent || jobs.length === 0
        }
        className="mt-4 w-full rounded-xl bg-gradient-to-r from-violet-600 to-indigo-600 px-5 py-3.5 text-sm font-bold text-white shadow-sm transition hover:from-violet-700 hover:to-indigo-700 disabled:cursor-not-allowed disabled:opacity-50"
      >
        {loading
          ? submitting
            ? "⏳ Đang gửi CV về D-CAREER..."
            : "⏳ AI đang đọc CV và tìm việc phù hợp..."
          : "✨ Phân tích CV và tìm việc bằng AI"}
      </button>

      {loading && (
        <div className="mt-4 rounded-xl bg-violet-50 p-4 text-center">
          <div className="mx-auto mb-2 h-7 w-7 animate-spin rounded-full border-4 border-violet-200 border-t-violet-600" />
          <p className="text-sm font-semibold text-violet-700">
            AI đang thực hiện phân tích...
          </p>
          <p className="mt-1 text-xs text-slate-500">
            Vui lòng chờ trong giây lát.
          </p>
        </div>
      )}

      {/* THÔNG BÁO LỖI */}
      {error && (
        <div className="mt-4 rounded-xl border border-red-100 bg-red-50 p-3 text-sm text-red-700">
          {error}
        </div>
      )}

      {/* THÔNG BÁO ĐÃ GỬI CV */}
      {submitted && (
        <div className="mt-4 rounded-xl border border-emerald-200 bg-emerald-50 p-4 text-sm text-emerald-800">
          <p className="font-bold">
            ✓ CV của bạn đã được gửi về D-CAREER thành công.
          </p>
          <p className="mt-1">
            Bộ phận tuyển dụng sẽ kiểm tra hồ sơ và liên hệ nếu có vị trí phù
            hợp.
          </p>
        </div>
      )}

      {/* THÔNG TIN CV ĐÃ ĐỌC */}
      {candidate && (
        <div className="mt-6 rounded-2xl border border-emerald-100 bg-emerald-50/40 p-4">
          <div className="flex items-center gap-2">
            <span className="text-xl">✅</span>
            <h3 className="font-bold text-slate-800">
              AI đã đọc được thông tin CV
            </h3>
          </div>

          <div className="mt-4 grid gap-3 text-sm sm:grid-cols-2">
            <div>
              <p className="text-xs text-slate-500">Họ và tên</p>
              <p className="font-bold text-slate-800">
                {candidate.full_name || "Chưa xác định"}
              </p>
            </div>

            <div>
              <p className="text-xs text-slate-500">Năm sinh</p>
              <p className="font-medium text-slate-700">
                {candidate.birth_year || "Chưa cập nhật"}
              </p>
            </div>

            <div>
              <p className="text-xs text-slate-500">Số điện thoại</p>
              <p className="font-medium text-slate-700">
                {candidate.phone || "Chưa cập nhật"}
              </p>
            </div>

            <div>
              <p className="text-xs text-slate-500">Email</p>
              <p className="font-medium text-slate-700">
                {candidate.email || "Chưa cập nhật"}
              </p>
            </div>

            <div>
              <p className="text-xs text-slate-500">Địa điểm</p>
              <p className="font-medium text-slate-700">
                {candidate.province || candidate.address || "Chưa cập nhật"}
              </p>
            </div>

            <div>
              <p className="text-xs text-slate-500">Học vấn</p>
              <p className="font-medium text-slate-700">
                {candidate.education || "Chưa cập nhật"}
              </p>
            </div>

            <div className="sm:col-span-2">
              <p className="text-xs text-slate-500">Vị trí gần nhất</p>
              <p className="font-medium text-slate-700">
                {candidate.latest_position || "Chưa cập nhật"}
                {candidate.latest_company
                  ? ` tại ${candidate.latest_company}`
                  : ""}
              </p>
            </div>

            <div className="sm:col-span-2">
              <p className="text-xs text-slate-500">Ngoại ngữ</p>
              <p className="font-medium text-slate-700">
                {formatList(candidate.languages)}
              </p>
            </div>

            <div className="sm:col-span-2">
              <p className="text-xs text-slate-500">Kỹ năng</p>
              <p className="font-medium text-slate-700">
                {formatList(candidate.skills)}
              </p>
            </div>

            <div className="sm:col-span-2">
              <p className="text-xs text-slate-500">Kinh nghiệm</p>
              <p className="whitespace-pre-line font-medium text-slate-700">
                {candidate.experience || "Chưa cập nhật"}
              </p>
            </div>
          </div>
        </div>
      )}

      {/* NHẬN XÉT TỔNG QUAN */}
      {summary && (
        <div className="mt-5 rounded-xl border border-blue-100 bg-blue-50 p-4">
          <h3 className="font-bold text-slate-800">
            🧠 Nhận xét tổng quan từ AI
          </h3>
          <p className="mt-2 whitespace-pre-line text-sm leading-6 text-slate-700">
            {summary}
          </p>
        </div>
      )}

      {/* KẾT QUẢ ĐỀ XUẤT */}
      {matches.length > 0 && (
        <div className="mt-6 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h3 className="text-lg font-extrabold text-slate-800">
              🎯 Việc làm phù hợp với ứng viên
            </h3>

            <span className="rounded-full bg-violet-100 px-3 py-1 text-xs font-bold text-violet-700">
              {matches.length} đề xuất
            </span>
          </div>

          {matches.map((match, index) => {
            const job = jobs.find((item) => item.id === match.job_id);

            if (!job) return null;

            const score = Math.max(
              0,
              Math.min(100, Number(match.match_score) || 0)
            );

            return (
              <article
                key={match.job_id}
                className="rounded-2xl border border-violet-100 bg-white p-4 shadow-sm"
              >
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div className="min-w-0">
                    <span className="text-xs font-bold text-violet-600">
                      ĐỀ XUẤT #{index + 1}
                    </span>

                    <h4 className="mt-1 text-lg font-extrabold text-slate-800">
                      {job.title}
                    </h4>

                    <p className="mt-1 text-sm text-slate-600">
                      {job.companies?.name || "Doanh nghiệp đối tác D-CAREER"}
                    </p>

                    <p className="mt-1 text-xs text-slate-500">
                      📍 {job.location || "Chưa cập nhật địa điểm"}
                    </p>

                    <p className="mt-1 text-xs text-slate-500">
                      💰 {job.salary || "Thỏa thuận"}
                    </p>
                  </div>

                  <div className="rounded-xl bg-violet-50 px-4 py-3 text-center">
                    <p className="text-2xl font-extrabold text-violet-700">
                      {score}%
                    </p>
                    <p className="text-xs font-semibold text-violet-600">
                      Phù hợp
                    </p>
                  </div>
                </div>

                {match.reasons && match.reasons.length > 0 && (
                  <div className="mt-4">
                    <p className="text-sm font-bold text-emerald-700">
                      Điểm phù hợp
                    </p>

                    <ul className="mt-2 space-y-1">
                      {match.reasons.map((reason, i) => (
                        <li
                          key={i}
                          className="text-sm leading-6 text-slate-600"
                        >
                          ✓ {reason}
                        </li>
                      ))}
                    </ul>
                  </div>
                )}

                {match.missing_skills && match.missing_skills.length > 0 && (
                  <div className="mt-3 rounded-lg bg-amber-50 p-3">
                    <p className="text-sm font-bold text-amber-800">
                      Yêu cầu cần bổ sung
                    </p>
                    <p className="mt-1 text-sm text-amber-700">
                      {match.missing_skills.join(", ")}
                    </p>
                  </div>
                )}

                {match.recommendation && (
                  <div className="mt-3 rounded-lg bg-slate-50 p-3">
                    <p className="text-xs font-bold text-slate-600">
                      Đánh giá của AI
                    </p>
                    <p className="mt-1 text-sm leading-6 text-slate-700">
                      {match.recommendation}
                    </p>
                  </div>
                )}

                <div className="mt-4 flex flex-wrap items-center justify-between gap-3 border-t border-slate-100 pt-3">
                  <p className="line-clamp-2 flex-1 text-xs text-slate-400">
                    Mô tả: {job.description || "Chưa cập nhật"}
                  </p>
                  <Link
                    href="/jobs"
                    className="shrink-0 rounded-lg bg-violet-600 px-3.5 py-2 text-xs font-bold text-white transition hover:bg-violet-700"
                  >
                    Ứng tuyển ngay →
                  </Link>
                </div>
              </article>
            );
          })}
        </div>
      )}

      {/* KHÔNG CÓ KẾT QUẢ */}
      {candidate && matches.length === 0 && !loading && !error && (
        <div className="mt-5 rounded-xl border border-amber-100 bg-amber-50 p-4">
          <p className="text-sm font-semibold text-amber-800">
            AI chưa tìm được công việc phù hợp trong danh sách hiện tại.
          </p>
        </div>
      )}

      <p className="mt-5 text-xs leading-5 text-slate-400">
        Kết quả do AI phân tích dựa trên nội dung CV và các tin tuyển dụng đang
        mở trong D-CAREER. Đây là gợi ý tham khảo; nhân viên tuyển dụng cần kiểm
        tra hồ sơ và yêu cầu công việc trước khi liên hệ ứng viên.
      </p>
    </section>
  );
}
