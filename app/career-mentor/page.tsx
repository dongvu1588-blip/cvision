"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { supabase } from "@/lib/supabase";
import SiteLogo from "@/components/SiteLogo";
import PublicAuthActions from "@/components/PublicAuthActions";
import FormattedAiText from "@/components/FormattedAiText";
import {
  getCandidateCareerExtras,
  getLatestRiasecHistory,
  SavedRiasecHistory,
  saveLatestMentorHistory,
} from "@/lib/career-storage";

type Candidate = {
  full_name?: string | null;
  birth_year?: number | string | null;
  phone?: string | null;
  email?: string | null;
  address?: string | null;
  province?: string | null;
  education?: string | null;
  languages?: string[] | string | null;
  skills?: string[] | string | null;
  experience?: string | null;
  latest_position?: string | null;
  latest_company?: string | null;
  [key: string]: unknown;
};

type SkillGapItem = {
  skill: string;
  status: "ready" | "develop" | "missing";
  priority: "high" | "medium" | "low";
  reason: string;
  action: string;
};

type CareerReport = {
  profile_summary: string;
  career_readiness_score: number;
  strengths: string[];
  improvement_areas: string[];
  skill_gap: SkillGapItem[];
  suggested_roles: { title: string; reason: string }[];
  job_matches: {
    job_id: string;
    title: string;
    company: string;
    location: string;
    salary: string;
    match_score: number;
    reason: string;
    missing_skills: string[];
  }[];
  roadmap: { period: string; goals: string[] }[];
  interview_tips: string[];
  next_steps: string[];
};

type ChatMessage = { role: "user" | "assistant"; content: string };

const inputClass =
  "w-full rounded-xl border border-slate-200 bg-white px-4 py-3 text-sm text-slate-800 outline-none transition focus:border-blue-500 focus:ring-2 focus:ring-blue-100";

export default function CareerMentorPage() {
  const [file, setFile] = useState<File | null>(null);
  const [form, setForm] = useState({
    education: "",
    experience: "",
    skills: "",
    targetRole: "",
    location: "",
    careerGoal: "",
  });
  const [riasecContext, setRiasecContext] =
    useState<SavedRiasecHistory | null>(null);
  const [candidate, setCandidate] = useState<Candidate | null>(null);
  const [report, setReport] = useState<CareerReport | null>(null);
  const [consent, setConsent] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [chatInput, setChatInput] = useState("");
  const [chatLoading, setChatLoading] = useState(false);
  const [chatMessages, setChatMessages] = useState<ChatMessage[]>([
    {
      role: "assistant",
      content:
        "Xin chào! Mình là **D-CAREER Career Mentor**. Bạn có thể hỏi mình về định hướng nghề nghiệp, kỹ năng cần bổ sung (Skill Gap), vị trí phù hợp hoặc cách chuẩn bị phỏng vấn.",
    },
  ]);

  useEffect(() => {
    const riasec = getLatestRiasecHistory();
    if (riasec) {
      setRiasecContext(riasec);
    }

    supabase.auth.getSession().then(({ data: { session } }) => {
      const extras = getCandidateCareerExtras(session?.user?.id);
      setForm((cur) => ({
        education: cur.education || extras.education || "",
        experience: cur.experience,
        skills: cur.skills || extras.skills || "",
        targetRole: cur.targetRole || extras.targetRole || "",
        location: cur.location || extras.preferredLocation || "",
        careerGoal:
          cur.careerGoal ||
          extras.careerGoal ||
          (riasec ? riasec.goal : ""),
      }));
    });
  }, []);

  function updateForm(key: keyof typeof form, value: string) {
    setForm((current) => ({ ...current, [key]: value }));
  }

  async function analyzeCareer() {
    if (
      !file &&
      !form.education.trim() &&
      !form.experience.trim() &&
      !form.skills.trim()
    ) {
      setError(
        "Vui lòng tải CV lên hoặc nhập ít nhất học vấn, kinh nghiệm hay kỹ năng."
      );
      return;
    }
    if (file && !consent) {
      setError(
        "Vui lòng xác nhận đồng ý cho AI xử lý nội dung CV trước khi tải lên."
      );
      return;
    }

    setLoading(true);
    setError("");
    setReport(null);
    setCandidate(null);

    try {
      const {
        data: { session },
      } = await supabase.auth.getSession();

      const authHeaders: Record<string, string> = {};
      if (session?.access_token) {
        authHeaders.Authorization = `Bearer ${session.access_token}`;
      }

      let extracted: Candidate = {};
      if (file) {
        const formData = new FormData();
        formData.append("file", file);
        const readResponse = await fetch("/api/ai/read-cv", {
          method: "POST",
          headers: authHeaders,
          body: formData,
        });
        const readData = await readResponse.json();
        if (!readResponse.ok || !readData.candidate) {
          throw new Error(
            readData.error ||
              "Không đọc được CV. Vui lòng thử file khác hoặc nhập thông tin thủ công."
          );
        }
        extracted = readData.candidate as Candidate;
      }

      const mergedCandidate: Candidate = {
        ...extracted,
        education: form.education || extracted.education || "",
        experience: form.experience || extracted.experience || "",
        skills: form.skills || extracted.skills || "",
        target_role: form.targetRole,
        preferred_location: form.location,
        career_goal: form.careerGoal,
        ...(riasecContext
          ? {
              riasec_top_trends: riasecContext.topThree.map(
                (t) => `${t.name} (${t.score}%)`
              ),
            }
          : {}),
      };
      setCandidate(mergedCandidate);

      const response = await fetch("/api/ai/career-mentor", {
        method: "POST",
        headers: {
          ...authHeaders,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({ mode: "analyze", candidate: mergedCandidate }),
      });
      const data = await response.json();
      if (!response.ok || !data.report) {
        throw new Error(data.error || "Career Mentor chưa tạo được báo cáo.");
      }

      const generatedReport = data.report as CareerReport;
      setReport(generatedReport);

      saveLatestMentorHistory({
        analyzedAt: new Date().toISOString(),
        targetRole: form.targetRole || "Định hướng tổng quan",
        readinessScore:
          Number(generatedReport.career_readiness_score) || 0,
        profileSummary: generatedReport.profile_summary || "",
        suggestedRoles: (generatedReport.suggested_roles || []).map(
          (r) => r.title
        ),
      });

      setChatMessages([
        {
          role: "assistant",
          content:
            "Mình đã hoàn tất **Bản đồ năng lực & Skill Gap** cho bạn! Bạn hãy hỏi thêm bất kỳ câu hỏi nào về lộ trình học kỹ năng, cách tối ưu CV hoặc câu hỏi phỏng vấn thực chiến nhé.",
        },
      ]);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Đã xảy ra lỗi khi phân tích."
      );
    } finally {
      setLoading(false);
    }
  }

  async function sendChat() {
    const message = chatInput.trim();
    if (!message || chatLoading || !candidate || !report) return;

    const nextMessages: ChatMessage[] = [
      ...chatMessages,
      { role: "user", content: message },
    ];
    setChatMessages(nextMessages);
    setChatInput("");
    setChatLoading(true);

    try {
      const response = await fetch("/api/ai/career-mentor", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          mode: "chat",
          candidate,
          report,
          message,
          history: chatMessages.slice(-8),
        }),
      });
      const data = await response.json();
      if (!response.ok || typeof data.reply !== "string") {
        throw new Error(data.error || "Chưa thể kết nối Career Mentor.");
      }
      setChatMessages((current) => [
        ...current,
        { role: "assistant", content: data.reply },
      ]);
    } catch (err) {
      setChatMessages((current) => [
        ...current,
        {
          role: "assistant",
          content:
            err instanceof Error
              ? err.message
              : "Đã xảy ra lỗi. Vui lòng thử lại.",
        },
      ]);
    } finally {
      setChatLoading(false);
    }
  }

  const score = Math.max(
    0,
    Math.min(100, Number(report?.career_readiness_score) || 0)
  );

  return (
    <main className="min-h-screen bg-slate-50 text-slate-800">
      <header className="border-b border-slate-200 bg-white">
        <div className="mx-auto flex max-w-7xl items-center justify-between px-5 py-4">
          <Link href="/" aria-label="D-CAREER - Trang chủ">
            <SiteLogo size="small" />
          </Link>
          <div className="flex items-center gap-4">
            <Link
              href="/"
              className="text-sm font-semibold text-slate-600 hover:text-blue-700"
            >
              Trang chủ
            </Link>
            <PublicAuthActions variant="header" />
          </div>
        </div>
      </header>

      <section className="relative overflow-hidden bg-gradient-to-br from-slate-950 via-blue-950 to-blue-700 px-5 py-16 text-white md:py-20">
        <div className="pointer-events-none absolute -right-24 -top-24 h-80 w-80 rounded-full bg-cyan-400/20 blur-3xl" />
        <div className="relative mx-auto max-w-5xl text-center">
          <span className="inline-flex rounded-full border border-white/20 bg-white/10 px-4 py-2 text-xs font-bold tracking-[0.2em] text-cyan-100">
            D-CAREER AI CAREER MENTOR
          </span>
          <h1 className="mt-5 text-3xl font-black leading-tight md:text-5xl">
            Hiểu năng lực. Chọn đúng hướng.{" "}
            <span className="text-cyan-300">Phát triển sự nghiệp.</span>
          </h1>
          <p className="mx-auto mt-5 max-w-3xl text-sm leading-7 text-blue-100 md:text-base">
            Cố vấn nghề nghiệp AI giúp bạn phân tích hồ sơ, bóc tách khoảng cách
            kỹ năng (Skill Gap), gợi ý vị trí phù hợp và xây dựng lộ trình hành
            động rõ ràng.
          </p>
        </div>
      </section>

      <div className="mx-auto grid max-w-7xl gap-8 px-5 py-10 lg:grid-cols-[minmax(0,1.1fr)_minmax(340px,.9fr)]">
        <section className="space-y-6">
          <div className="rounded-3xl border border-slate-200 bg-white p-5 shadow-sm md:p-7">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div>
                <p className="text-xs font-bold tracking-widest text-blue-600">
                  BƯỚC 1 · HỒ SƠ CỦA BẠN
                </p>
                <h2 className="mt-2 text-2xl font-extrabold text-slate-900">
                  Cho AI hiểu về bạn
                </h2>
                <p className="mt-1 text-sm leading-6 text-slate-500">
                  Tải CV hoặc nhập thông tin thủ công. Bạn có thể kết hợp cả hai
                  để báo cáo chi tiết hơn.
                </p>
              </div>

              {riasecContext && (
                <span className="rounded-full bg-sky-50 px-3 py-1.5 text-xs font-bold text-sky-700">
                  ✓ Đã đính kèm xu hướng RIASEC (
                  {riasecContext.topThree.map((t) => t.short).join("-")}
                  )
                </span>
              )}
            </div>

            <div className="mt-6 rounded-2xl border-2 border-dashed border-blue-200 bg-blue-50/60 p-5">
              <div className="text-center">
                <div className="text-3xl">📄</div>
                <h3 className="mt-2 font-bold text-slate-800">
                  Tải CV để phân tích tự động (Không bắt buộc)
                </h3>
                <p className="mt-1 text-xs text-slate-500">
                  Hỗ trợ PDF, DOCX, XLSX, PPTX, JPG, PNG, TXT · Tối đa 20 MB
                </p>

                <div className="mt-4 flex flex-col items-center gap-2">
                  <label className="cursor-pointer rounded-xl bg-blue-700 px-5 py-2.5 text-sm font-bold text-white transition hover:bg-blue-800">
                    📁 Chọn tệp CV từ thiết bị
                    <input
                      type="file"
                      accept=".pdf,.docx,.xlsx,.xls,.pptx,.jpg,.jpeg,.png,.webp,.txt,.csv,.rtf"
                      className="hidden"
                      onChange={(event) =>
                        setFile(event.target.files?.[0] || null)
                      }
                    />
                  </label>
                  {file && (
                    <div className="flex items-center gap-2 rounded-lg bg-white px-3 py-1.5 text-xs font-semibold text-blue-800 shadow-xs">
                      <span className="max-w-xs truncate">{file.name}</span>
                      <button
                        type="button"
                        onClick={() => setFile(null)}
                        className="font-bold text-rose-600 hover:underline"
                      >
                        Xóa
                      </button>
                    </div>
                  )}
                </div>
              </div>
              <label className="mt-4 flex items-start gap-3 text-xs leading-5 text-slate-600">
                <input
                  type="checkbox"
                  checked={consent}
                  onChange={(event) => setConsent(event.target.checked)}
                  className="mt-1 h-4 w-4 accent-blue-700"
                />
                <span>
                  Tôi đồng ý cho D-CAREER gửi nội dung CV tới dịch vụ AI để phân
                  tích và tạo tư vấn nghề nghiệp. CV không được tự động lưu vào
                  hồ sơ tuyển dụng trong chức năng này. Xem{" "}
                  <Link
                    href="/privacy-policy"
                    className="font-semibold text-blue-700 underline"
                  >
                    Chính sách bảo mật
                  </Link>
                  .
                </span>
              </label>
            </div>

            <div className="my-5 flex items-center gap-3 text-xs font-semibold uppercase tracking-wider text-slate-400">
              <span className="h-px flex-1 bg-slate-200" /> Hoặc / bổ sung thông
              tin <span className="h-px flex-1 bg-slate-200" />
            </div>

            <div className="grid gap-4 sm:grid-cols-2">
              <label className="text-sm font-semibold text-slate-700">
                Học vấn / chuyên ngành
                <input
                  className={`${inputClass} mt-2`}
                  value={form.education}
                  onChange={(e) => updateForm("education", e.target.value)}
                  placeholder="VD: Quản trị kinh doanh số, Cơ điện tử..."
                />
              </label>
              <label className="text-sm font-semibold text-slate-700">
                Vị trí mong muốn
                <input
                  className={`${inputClass} mt-2`}
                  value={form.targetRole}
                  onChange={(e) => updateForm("targetRole", e.target.value)}
                  placeholder="VD: Kỹ sư PE, Project Coordinator..."
                />
              </label>
              <label className="text-sm font-semibold text-slate-700">
                Kinh nghiệm làm việc / Thực tập
                <textarea
                  className={`${inputClass} mt-2 min-h-24`}
                  value={form.experience}
                  onChange={(e) => updateForm("experience", e.target.value)}
                  placeholder="Mô tả kinh nghiệm, thực tập, đồ án, dự án..."
                />
              </label>
              <label className="text-sm font-semibold text-slate-700">
                Kỹ năng & Ngoại ngữ
                <textarea
                  className={`${inputClass} mt-2 min-h-24`}
                  value={form.skills}
                  onChange={(e) => updateForm("skills", e.target.value)}
                  placeholder="VD: Excel, AutoCAD, Tiếng Trung HSK4, giao tiếp..."
                />
              </label>
              <label className="text-sm font-semibold text-slate-700">
                Địa điểm mong muốn
                <input
                  className={`${inputClass} mt-2`}
                  value={form.location}
                  onChange={(e) => updateForm("location", e.target.value)}
                  placeholder="VD: Bắc Ninh, Hà Nội, Quảng Ninh..."
                />
              </label>
              <label className="text-sm font-semibold text-slate-700">
                Mục tiêu nghề nghiệp
                <textarea
                  className={`${inputClass} mt-2 min-h-24`}
                  value={form.careerGoal}
                  onChange={(e) => updateForm("careerGoal", e.target.value)}
                  placeholder="Bạn muốn đạt được điều gì trong 1–3 năm tới?"
                />
              </label>
            </div>

            {error && (
              <p className="mt-4 rounded-xl border border-red-200 bg-red-50 p-3 text-sm text-red-700">
                {error}
              </p>
            )}
            <button
              type="button"
              onClick={analyzeCareer}
              disabled={loading}
              className="mt-6 w-full rounded-xl bg-gradient-to-r from-sky-500 to-blue-700 px-6 py-4 font-bold text-white shadow-lg shadow-blue-200 transition hover:-translate-y-0.5 hover:brightness-105 disabled:cursor-not-allowed disabled:opacity-60"
            >
              {loading
                ? "⏳ AI đang phân tích hồ sơ & Skill Gap..."
                : "✨ Phân tích năng lực & định hướng nghề nghiệp"}
            </button>
            <p className="mt-3 text-center text-xs text-slate-400">
              Kết quả chỉ mang tính tham khảo định hướng, không phải cam kết
              tuyển dụng.
            </p>
          </div>

          {report && (
            <div className="space-y-5">
              <div className="rounded-3xl border border-blue-100 bg-white p-5 shadow-sm md:p-7">
                <p className="text-xs font-bold tracking-widest text-blue-600">
                  BƯỚC 2 · BÁO CÁO CÁ NHÂN
                </p>
                <h2 className="mt-2 text-2xl font-extrabold text-slate-900">
                  Bản đồ năng lực nghề nghiệp
                </h2>
                <p className="mt-4 leading-7 text-slate-600">
                  {report.profile_summary}
                </p>
                <div className="mt-6 rounded-2xl bg-blue-50 p-5">
                  <div className="flex items-center justify-between gap-4">
                    <span className="font-bold text-blue-950">
                      Mức độ sẵn sàng nghề nghiệp
                    </span>
                    <span className="text-2xl font-black text-blue-700">
                      {score}/100
                    </span>
                  </div>
                  <div className="mt-3 h-3 overflow-hidden rounded-full bg-blue-100">
                    <div
                      className="h-full rounded-full bg-gradient-to-r from-sky-400 to-blue-700"
                      style={{ width: `${score}%` }}
                    />
                  </div>
                  <p className="mt-2 text-xs text-slate-500">
                    Điểm tham khảo do AI ước lượng từ thông tin bạn cung cấp.
                  </p>
                </div>
                <div className="mt-6 grid gap-5 sm:grid-cols-2">
                  <div>
                    <h3 className="font-bold text-emerald-700">Điểm mạnh</h3>
                    <ul className="mt-3 space-y-2 text-sm text-slate-600">
                      {report.strengths?.map((item, i) => (
                        <li key={i}>✓ {item}</li>
                      ))}
                    </ul>
                  </div>
                  <div>
                    <h3 className="font-bold text-amber-700">Cần cải thiện</h3>
                    <ul className="mt-3 space-y-2 text-sm text-slate-600">
                      {report.improvement_areas?.map((item, i) => (
                        <li key={i}>• {item}</li>
                      ))}
                    </ul>
                  </div>
                </div>
              </div>

              <div className="rounded-3xl border border-indigo-100 bg-white p-5 shadow-sm md:p-7">
                <p className="text-xs font-bold tracking-widest text-indigo-600">
                  PHÂN TÍCH KHOẢNG CÁCH NĂNG LỰC
                </p>
                <h3 className="mt-1 text-xl font-extrabold text-slate-900">
                  Skill Gap Analysis
                </h3>
                <p className="mt-1 text-sm text-slate-500">
                  Đối chiếu thông tin hồ sơ với vị trí mục tiêu. “Chưa thấy bằng
                  chứng” không đồng nghĩa bạn chắc chắn chưa có kỹ năng đó.
                </p>
                {report.skill_gap?.length ? (
                  <div className="mt-5 space-y-3">
                    {report.skill_gap.map((item, i) => {
                      const statusLabel =
                        item.status === "ready"
                          ? "Đã có bằng chứng"
                          : item.status === "missing"
                            ? "Chưa thấy bằng chứng"
                            : "Nên phát triển";
                      const statusClass =
                        item.status === "ready"
                          ? "bg-emerald-50 text-emerald-700"
                          : item.status === "missing"
                            ? "bg-rose-50 text-rose-700"
                            : "bg-amber-50 text-amber-800";
                      const priorityLabel =
                        item.priority === "high"
                          ? "Ưu tiên cao"
                          : item.priority === "low"
                            ? "Ưu tiên thấp"
                            : "Ưu tiên vừa";
                      return (
                        <div
                          key={`${item.skill}-${i}`}
                          className="rounded-2xl border border-slate-200 p-4"
                        >
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <h4 className="font-bold text-slate-900">
                              {item.skill}
                            </h4>
                            <div className="flex flex-wrap gap-2">
                              <span
                                className={`rounded-full px-2.5 py-1 text-xs font-bold ${statusClass}`}
                              >
                                {statusLabel}
                              </span>
                              <span className="rounded-full bg-slate-100 px-2.5 py-1 text-xs font-semibold text-slate-600">
                                {priorityLabel}
                              </span>
                            </div>
                          </div>
                          <p className="mt-2 text-sm leading-6 text-slate-600">
                            {item.reason}
                          </p>
                          <p className="mt-2 rounded-xl bg-blue-50 p-3 text-sm leading-6 text-blue-900">
                            <strong>Hành động:</strong> {item.action}
                          </p>
                        </div>
                      );
                    })}
                  </div>
                ) : (
                  <p className="mt-4 text-sm text-slate-500">
                    Hãy nhập rõ vị trí mong muốn và kỹ năng hiện có để AI phân
                    tích bảng Skill Gap chi tiết hơn.
                  </p>
                )}
              </div>

              <div className="rounded-3xl border border-slate-200 bg-white p-5 shadow-sm md:p-7">
                <h3 className="text-xl font-extrabold text-slate-900">
                  Vị trí nghề nghiệp gợi ý
                </h3>
                <div className="mt-4 grid gap-3 sm:grid-cols-2">
                  {report.suggested_roles?.map((role, i) => (
                    <div
                      key={i}
                      className="rounded-2xl border border-slate-200 p-4"
                    >
                      <p className="font-bold text-blue-900">{role.title}</p>
                      <p className="mt-2 text-sm leading-6 text-slate-600">
                        {role.reason}
                      </p>
                    </div>
                  ))}
                </div>
              </div>

              <div className="rounded-3xl border border-slate-200 bg-white p-5 shadow-sm md:p-7">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <h3 className="text-xl font-extrabold text-slate-900">
                      Việc làm phù hợp tại D-CAREER
                    </h3>
                    <p className="mt-1 text-sm text-slate-500">
                      Vị trí đang mở tuyển khớp với năng lực hiện tại của bạn.
                    </p>
                  </div>
                  <Link
                    href="/jobs"
                    className="text-xs font-bold text-blue-700 hover:underline"
                  >
                    Xem cổng Việc làm →
                  </Link>
                </div>
                <div className="mt-4 space-y-3">
                  {report.job_matches?.length ? (
                    report.job_matches.map((job, i) => (
                      <div
                        key={`${job.job_id}-${i}`}
                        className="rounded-2xl border border-blue-100 bg-blue-50/50 p-4"
                      >
                        <div className="flex flex-wrap items-start justify-between gap-2">
                          <div>
                            <p className="font-bold text-blue-950">
                              {job.title}
                            </p>
                            <p className="mt-1 text-sm text-slate-600">
                              {job.company} · {job.location}
                            </p>
                            <p className="mt-1 text-sm text-slate-600">
                              Mức lương: {job.salary}
                            </p>
                          </div>
                          <span className="rounded-full bg-white px-3 py-1 text-sm font-bold text-blue-700">
                            {job.match_score}% phù hợp
                          </span>
                        </div>
                        <p className="mt-3 text-sm leading-6 text-slate-600">
                          {job.reason}
                        </p>
                        {!!job.missing_skills?.length && (
                          <p className="mt-2 text-xs text-amber-700">
                            Nên bổ sung: {job.missing_skills.join(", ")}
                          </p>
                        )}
                      </div>
                    ))
                  ) : (
                    <p className="rounded-xl bg-slate-50 p-4 text-sm text-slate-600">
                      Hiện chưa có vị trí trùng khớp trực tiếp trong danh sách
                      mới nhất. Bạn có thể xem toàn bộ tin tại{" "}
                      <Link
                        href="/jobs"
                        className="font-bold text-blue-700 underline"
                      >
                        Cổng việc làm
                      </Link>
                      .
                    </p>
                  )}
                </div>
              </div>

              <div className="rounded-3xl border border-slate-200 bg-white p-5 shadow-sm md:p-7">
                <h3 className="text-xl font-extrabold text-slate-900">
                  Lộ trình phát triển đề xuất
                </h3>
                <div className="mt-4 space-y-4">
                  {report.roadmap?.map((item, i) => (
                    <div
                      key={i}
                      className="border-l-2 border-blue-400 pl-4"
                    >
                      <p className="font-bold text-blue-800">{item.period}</p>
                      <ul className="mt-2 list-disc space-y-1 pl-5 text-sm text-slate-600">
                        {item.goals?.map((goal, j) => (
                          <li key={j}>{goal}</li>
                        ))}
                      </ul>
                    </div>
                  ))}
                </div>
                <div className="mt-6 grid gap-5 sm:grid-cols-2">
                  <div>
                    <h4 className="font-bold text-slate-900">
                      Chuẩn bị phỏng vấn
                    </h4>
                    <ul className="mt-2 list-disc space-y-1 pl-5 text-sm text-slate-600">
                      {report.interview_tips?.map((tip, i) => (
                        <li key={i}>{tip}</li>
                      ))}
                    </ul>
                  </div>
                  <div>
                    <h4 className="font-bold text-slate-900">
                      Việc nên làm tiếp theo
                    </h4>
                    <ul className="mt-2 list-disc space-y-1 pl-5 text-sm text-slate-600">
                      {report.next_steps?.map((step, i) => (
                        <li key={i}>{step}</li>
                      ))}
                    </ul>
                  </div>
                </div>
              </div>
            </div>
          )}
        </section>

        <aside className="h-fit overflow-hidden rounded-3xl border border-slate-200 bg-white shadow-sm lg:sticky lg:top-6">
          <div className="bg-gradient-to-r from-sky-600 to-blue-800 p-5 text-white">
            <p className="text-xs font-bold tracking-widest text-cyan-100">
              D-CAREER CAREER MENTOR
            </p>
            <h2 className="mt-1 text-xl font-extrabold">
              Cố vấn nghề nghiệp AI
            </h2>
            <p className="mt-1 text-sm text-blue-100">
              Trò chuyện trực tiếp dựa trên hồ sơ và báo cáo năng lực của bạn.
            </p>
          </div>
          <div className="flex max-h-[520px] min-h-[360px] flex-col gap-3 overflow-y-auto bg-slate-50 p-4">
            {chatMessages.map((item, index) => (
              <div
                key={index}
                className={`max-w-[92%] break-words rounded-2xl px-4 py-3 text-sm leading-6 ${
                  item.role === "user"
                    ? "ml-auto bg-blue-700 text-white"
                    : "border border-slate-200 bg-white text-slate-700 shadow-xs"
                }`}
              >
                {item.role === "assistant" ? (
                  <FormattedAiText text={item.content} />
                ) : (
                  item.content
                )}
              </div>
            ))}
            {!report && (
              <div className="m-auto max-w-xs text-center text-sm leading-6 text-slate-400">
                Sau khi hoàn tất phân tích hồ sơ ở cột bên trái, bạn có thể hỏi
                đáp chuyên sâu cùng AI Mentor tại đây.
              </div>
            )}
            {chatLoading && (
              <p className="text-xs font-medium text-blue-600">
                D-CAREER Mentor đang soạn phản hồi...
              </p>
            )}
          </div>
          <form
            className="flex gap-2 border-t border-slate-200 bg-white p-3"
            onSubmit={(event) => {
              event.preventDefault();
              void sendChat();
            }}
          >
            <input
              value={chatInput}
              onChange={(event) => setChatInput(event.target.value)}
              disabled={!report || chatLoading}
              placeholder={
                report
                  ? "Hỏi cố vấn nghề nghiệp..."
                  : "Phân tích hồ sơ để mở cuộc trò chuyện"
              }
              className="min-w-0 flex-1 rounded-xl border border-slate-200 px-3 py-3 text-sm text-slate-800 outline-none focus:border-blue-500 disabled:bg-slate-100"
            />
            <button
              type="submit"
              disabled={!report || !chatInput.trim() || chatLoading}
              className="rounded-xl bg-blue-700 px-4 font-bold text-white transition hover:bg-blue-800 disabled:opacity-40"
            >
              ➤
            </button>
          </form>
        </aside>
      </div>
    </main>
  );
}
