"use client";

import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import SiteLogo from "@/components/SiteLogo";
import PublicAuthActions from "@/components/PublicAuthActions";
import {
  getLatestRiasecHistory,
  SavedRiasecHistory,
  saveLatestRiasecHistory,
} from "@/lib/career-storage";

type Dimension =
  | "realistic"
  | "investigative"
  | "artistic"
  | "social"
  | "enterprising"
  | "conventional";
type Question = { text: string; dimension: Dimension };

const dimensions: Record<
  Dimension,
  {
    name: string;
    short: string;
    color: string;
    description: string;
    fields: string[];
  }
> = {
  realistic: {
    name: "Thực hành – Kỹ thuật",
    short: "R",
    color: "from-sky-500 to-cyan-500",
    description:
      "Bạn có xu hướng thích làm việc với máy móc, công cụ, thiết bị, sản phẩm hoặc các hoạt động thực tế. Bạn thường học tốt khi được quan sát, thử nghiệm và trực tiếp thực hiện.",
    fields: [
      "Kỹ thuật – Công nghệ",
      "Cơ khí – Điện – Điện tử",
      "Công nghệ thông tin ứng dụng",
      "Sản xuất – Vận hành",
      "Logistics thực hành",
    ],
  },
  investigative: {
    name: "Nghiên cứu – Phân tích",
    short: "I",
    color: "from-violet-500 to-indigo-500",
    description:
      "Bạn có xu hướng tò mò, thích tìm hiểu nguyên nhân, phân tích dữ liệu, giải quyết vấn đề và khám phá cách mọi thứ vận hành.",
    fields: [
      "Khoa học dữ liệu – AI",
      "Công nghệ thông tin",
      "Tài chính – Phân tích",
      "Khoa học – Nghiên cứu",
      "Phân tích kinh doanh",
    ],
  },
  artistic: {
    name: "Sáng tạo – Nghệ thuật",
    short: "A",
    color: "from-fuchsia-500 to-pink-500",
    description:
      "Bạn thường thích tạo ra ý tưởng mới, thể hiện cá tính, thiết kế, viết, kể chuyện hoặc giải quyết công việc theo cách linh hoạt.",
    fields: [
      "Thiết kế đồ họa – UX/UI",
      "Truyền thông – Sáng tạo nội dung",
      "Marketing sáng tạo",
      "Kiến trúc – Thiết kế",
      "Sản xuất nội dung số",
    ],
  },
  social: {
    name: "Hỗ trợ – Kết nối",
    short: "S",
    color: "from-emerald-500 to-teal-500",
    description:
      "Bạn có xu hướng quan tâm đến con người, thích giao tiếp, hướng dẫn, hỗ trợ, đào tạo hoặc phối hợp để giúp người khác phát triển.",
    fields: [
      "Giáo dục – Đào tạo",
      "Nhân sự",
      "Tâm lý – Công tác xã hội",
      "Y tế – Chăm sóc",
      "Tư vấn – Dịch vụ khách hàng",
    ],
  },
  enterprising: {
    name: "Kinh doanh – Lãnh đạo",
    short: "E",
    color: "from-amber-500 to-orange-500",
    description:
      "Bạn có xu hướng thích thuyết phục, tổ chức công việc, đặt mục tiêu, dẫn dắt nhóm, kinh doanh và biến ý tưởng thành kết quả.",
    fields: [
      "Quản trị kinh doanh",
      "Marketing – Bán hàng",
      "Khởi nghiệp",
      "Quản trị dự án",
      "Thương mại điện tử",
    ],
  },
  conventional: {
    name: "Tổ chức – Quy trình",
    short: "C",
    color: "from-blue-500 to-indigo-500",
    description:
      "Bạn thường thích sự rõ ràng, có kế hoạch, quy trình, dữ liệu và công việc cần tính chính xác, sắp xếp hoặc kiểm soát.",
    fields: [
      "Kế toán – Kiểm toán",
      "Tài chính – Ngân hàng",
      "Quản trị vận hành",
      "Hệ thống thông tin",
      "Hành chính – Văn phòng",
    ],
  },
};

const questions: Question[] = [
  {
    text: "Tôi thích lắp ráp, sửa chữa hoặc tìm hiểu cách máy móc và thiết bị hoạt động.",
    dimension: "realistic",
  },
  {
    text: "Tôi thích tham gia các hoạt động thực hành hơn là chỉ đọc lý thuyết.",
    dimension: "realistic",
  },
  {
    text: "Tôi thích phân tích một vấn đề để tìm ra nguyên nhân và cách giải quyết.",
    dimension: "investigative",
  },
  {
    text: "Tôi thường tò mò về khoa học, công nghệ, dữ liệu hoặc những kiến thức mới.",
    dimension: "investigative",
  },
  {
    text: "Tôi thích thiết kế, viết lách, làm video hoặc tạo ra sản phẩm mang dấu ấn cá nhân.",
    dimension: "artistic",
  },
  {
    text: "Tôi thích nghĩ ra nhiều cách mới thay vì luôn làm theo một khuôn mẫu.",
    dimension: "artistic",
  },
  {
    text: "Tôi cảm thấy vui khi hướng dẫn, giúp đỡ hoặc chia sẻ kiến thức với người khác.",
    dimension: "social",
  },
  {
    text: "Tôi thích làm việc nhóm và thường chú ý đến cảm xúc của mọi người.",
    dimension: "social",
  },
  {
    text: "Tôi thích thuyết trình, thuyết phục hoặc đề xuất ý tưởng để mọi người cùng thực hiện.",
    dimension: "enterprising",
  },
  {
    text: "Tôi hứng thú với kinh doanh, tổ chức hoạt động hoặc dẫn dắt một nhóm.",
    dimension: "enterprising",
  },
  {
    text: "Tôi thích sắp xếp công việc, lập kế hoạch và theo dõi tiến độ rõ ràng.",
    dimension: "conventional",
  },
  {
    text: "Tôi chú ý đến chi tiết và thích làm việc với bảng biểu, hồ sơ hoặc số liệu.",
    dimension: "conventional",
  },
];

const scale = [
  { value: 1, label: "Rất không giống tôi" },
  { value: 2, label: "Không giống tôi" },
  { value: 3, label: "Phân vân" },
  { value: 4, label: "Khá giống tôi" },
  { value: 5, label: "Rất giống tôi" },
];

export default function CareerDiscoveryPage() {
  const [answers, setAnswers] = useState<Record<number, number>>({});
  const [step, setStep] = useState(0);
  const [showResult, setShowResult] = useState(false);
  const [previousHistory, setPreviousHistory] =
    useState<SavedRiasecHistory | null>(null);
  const [aiReport, setAiReport] = useState<null | {
    profileSummary: string;
    strengths: string[];
    suitableFields: { name: string; reason: string }[];
    careerIdeas: { title: string; reason: string }[];
    developmentAreas: string[];
    roadmap: { stage: string; actions: string[] }[];
    note: string;
  }>(null);
  const [aiLoading, setAiLoading] = useState(false);
  const [aiError, setAiError] = useState("");
  const [name, setName] = useState("");
  const [education, setEducation] = useState("Sinh viên");
  const [goal, setGoal] = useState("Chọn ngành học phù hợp");

  useEffect(() => {
    setPreviousHistory(getLatestRiasecHistory());
  }, []);

  const progress = Math.round(
    (Object.keys(answers).length / questions.length) * 100
  );

  const scores = useMemo(() => {
    const result = {} as Record<Dimension, number>;
    (Object.keys(dimensions) as Dimension[]).forEach((key) => {
      const indexes = questions
        .map((q, i) => (q.dimension === key ? i : -1))
        .filter((i) => i >= 0);
      const total = indexes.reduce((sum, i) => sum + (answers[i] || 0), 0);
      result[key] = indexes.length
        ? Math.round((total / (indexes.length * 5)) * 100)
        : 0;
    });
    return result;
  }, [answers]);

  const ranked = useMemo(
    () =>
      (Object.keys(dimensions) as Dimension[]).sort(
        (a, b) => scores[b] - scores[a]
      ),
    [scores]
  );
  const currentQuestion = questions[step];

  function choose(value: number) {
    setAnswers((current) => ({ ...current, [step]: value }));
  }

  async function generateReport() {
    setAiLoading(true);
    setAiError("");
    setAiReport(null);

    const topThreeForHistory = ranked.slice(0, 3).map((key) => ({
      key,
      name: dimensions[key].name,
      short: dimensions[key].short,
      score: scores[key],
    }));

    // Lưu ngay kết quả điểm số RIASEC trước khi chờ AI phân tích sâu.
    const initialHistory: SavedRiasecHistory = {
      completedAt: new Date().toISOString(),
      education,
      goal,
      topThree: topThreeForHistory,
    };
    saveLatestRiasecHistory(initialHistory);
    setPreviousHistory(initialHistory);

    try {
      const payload = {
        name: name.trim() || null,
        education,
        goal,
        scores,
        topDimensions: ranked.slice(0, 3).map((key) => ({
          key,
          name: dimensions[key].name,
          score: scores[key],
          description: dimensions[key].description,
          fields: dimensions[key].fields,
        })),
        answers: questions.map((question, index) => ({
          question: question.text,
          dimension: question.dimension,
          score: answers[index],
        })),
      };
      const response = await fetch("/api/ai/career-discovery", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const data = await response.json();
      if (!response.ok || !data.success || !data.report) {
        throw new Error(
          data.error || "Chưa thể tạo báo cáo AI. Vui lòng thử lại."
        );
      }
      setAiReport(data.report);

      const enrichedHistory: SavedRiasecHistory = {
        ...initialHistory,
        profileSummary: data.report.profileSummary,
      };
      saveLatestRiasecHistory(enrichedHistory);
      setPreviousHistory(enrichedHistory);
    } catch (error) {
      setAiError(
        error instanceof Error ? error.message : "Không thể kết nối AI."
      );
    } finally {
      setAiLoading(false);
    }
  }

  function restart() {
    setAnswers({});
    setStep(0);
    setShowResult(false);
    setAiReport(null);
    setAiError("");
  }

  const hasCurrentAnswer = Boolean(answers[step]);

  return (
    <main className="min-h-screen bg-slate-50 text-slate-800">
      <header className="border-b border-slate-200 bg-white">
        <div className="mx-auto flex max-w-6xl items-center justify-between px-5 py-4">
          <Link href="/" aria-label="D-CAREER - Trang chủ">
            <SiteLogo size="small" />
          </Link>
          <div className="flex items-center gap-4">
            <Link
              href="/"
              className="text-sm font-semibold text-slate-600 transition hover:text-blue-600"
            >
              Trang chủ
            </Link>
            <PublicAuthActions variant="header" />
          </div>
        </div>
      </header>

      <section className="relative overflow-hidden bg-gradient-to-br from-slate-950 via-blue-950 to-indigo-950 px-5 py-16 text-white md:py-20">
        <div className="pointer-events-none absolute -right-24 -top-24 h-80 w-80 rounded-full bg-cyan-400/20 blur-3xl" />
        <div className="pointer-events-none absolute -bottom-32 left-10 h-80 w-80 rounded-full bg-violet-500/20 blur-3xl" />
        <div className="relative mx-auto max-w-4xl text-center">
          <span className="inline-flex rounded-full border border-cyan-200/30 bg-white/10 px-4 py-2 text-xs font-bold uppercase tracking-[.18em] text-cyan-200">
            AI Career Discovery · Khám phá bản thân
          </span>
          <h1 className="mt-6 text-4xl font-black leading-tight md:text-6xl">
            Hiểu mình hơn.
            <br />
            <span className="text-cyan-300">Chọn nghề đúng hướng.</span>
          </h1>
          <p className="mx-auto mt-5 max-w-2xl text-base leading-8 text-blue-100 md:text-lg">
            Bài khám phá sở thích và xu hướng nghề nghiệp chuẩn RIASEC dành cho
            học sinh, sinh viên và người đi làm. Chỉ mất khoảng 3 phút.
          </p>
          <div className="mt-8 flex flex-wrap justify-center gap-3 text-sm text-blue-100">
            <span className="rounded-full border border-white/15 bg-white/10 px-4 py-2">
              ✦ 12 câu hỏi ngắn
            </span>
            <span className="rounded-full border border-white/15 bg-white/10 px-4 py-2">
              ✦ 6 nhóm xu hướng RIASEC
            </span>
            <span className="rounded-full border border-white/15 bg-white/10 px-4 py-2">
              ✦ Tự động đồng bộ sang Career Mentor
            </span>
          </div>
        </div>
      </section>

      <section className="mx-auto max-w-4xl px-4 py-10 md:px-6 md:py-14">
        {!showResult && previousHistory && step === 0 && (
          <div className="mb-6 flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-sky-200 bg-sky-50 p-4 text-sm text-slate-700">
            <div>
              <p className="font-bold text-sky-900">
                📌 Kết quả gần nhất của bạn (
                {new Date(previousHistory.completedAt).toLocaleDateString(
                  "vi-VN"
                )}
                ):{" "}
                {previousHistory.topThree
                  .map((item) => `${item.short} (${item.score}%)`)
                  .join(" · ")}
              </p>
              <p className="mt-0.5 text-xs text-slate-600">
                Dữ liệu này đã được liên kết sẵn với công cụ AI Career Mentor.
              </p>
            </div>
            <Link
              href="/career-mentor"
              className="rounded-xl bg-blue-700 px-4 py-2 text-xs font-bold text-white transition hover:bg-blue-800"
            >
              Mở Career Mentor →
            </Link>
          </div>
        )}

        {!showResult ? (
          <div className="rounded-3xl border border-slate-200 bg-white p-5 shadow-xl shadow-slate-200/60 md:p-9">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <p className="text-xs font-bold uppercase tracking-widest text-cyan-700">
                  Bài khám phá nghề nghiệp
                </p>
                <h2 className="mt-1 text-2xl font-extrabold text-slate-900">
                  Khám phá xu hướng của bạn
                </h2>
              </div>
              <span className="rounded-full bg-blue-50 px-4 py-2 text-sm font-bold text-blue-700">
                Câu {step + 1}/{questions.length}
              </span>
            </div>

            <div className="mt-6 h-2 overflow-hidden rounded-full bg-slate-100">
              <div
                className="h-full rounded-full bg-gradient-to-r from-cyan-400 to-blue-600 transition-all"
                style={{ width: `${progress}%` }}
              />
            </div>
            <p className="mt-2 text-right text-xs font-medium text-slate-400">
              {progress}% hoàn thành
            </p>

            {step === 0 && (
              <div className="mt-7 grid gap-4 rounded-2xl bg-slate-50 p-4 md:grid-cols-2">
                <label className="block text-sm font-semibold text-slate-700">
                  Tên gọi (không bắt buộc)
                  <input
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    placeholder="Bạn muốn được gọi là..."
                    className="mt-2 w-full rounded-xl border border-slate-200 bg-white px-4 py-3 font-normal outline-none focus:border-blue-400 focus:ring-2 focus:ring-blue-100"
                  />
                </label>
                <label className="block text-sm font-semibold text-slate-700">
                  Bạn hiện là
                  <select
                    value={education}
                    onChange={(e) => setEducation(e.target.value)}
                    className="mt-2 w-full rounded-xl border border-slate-200 bg-white px-4 py-3 font-normal outline-none focus:border-blue-400 focus:ring-2 focus:ring-blue-100"
                  >
                    <option>THCS</option>
                    <option>THPT</option>
                    <option>Sinh viên</option>
                    <option>Đã đi làm</option>
                    <option>Khác</option>
                  </select>
                </label>
                <label className="block text-sm font-semibold text-slate-700 md:col-span-2">
                  Mục tiêu bạn đang quan tâm
                  <select
                    value={goal}
                    onChange={(e) => setGoal(e.target.value)}
                    className="mt-2 w-full rounded-xl border border-slate-200 bg-white px-4 py-3 font-normal outline-none focus:border-blue-400 focus:ring-2 focus:ring-blue-100"
                  >
                    <option>Chọn ngành học phù hợp</option>
                    <option>Tìm hiểu nghề nghiệp tương lai</option>
                    <option>Chọn hướng học tập và phát triển kỹ năng</option>
                    <option>Định hướng chuyển ngành hoặc công việc</option>
                  </select>
                </label>
              </div>
            )}

            <div className="mt-8">
              <p className="text-sm font-semibold text-cyan-700">
                Hãy chọn mức độ phù hợp với bạn
              </p>
              <h3 className="mt-3 min-h-16 text-xl font-bold leading-8 text-slate-900 md:text-2xl">
                {currentQuestion.text}
              </h3>
              <div className="mt-6 grid gap-3">
                {scale.map((item) => (
                  <button
                    key={item.value}
                    type="button"
                    onClick={() => choose(item.value)}
                    className={`flex items-center gap-4 rounded-2xl border p-4 text-left transition ${
                      answers[step] === item.value
                        ? "border-blue-500 bg-blue-50 ring-2 ring-blue-100"
                        : "border-slate-200 bg-white hover:border-blue-300 hover:bg-slate-50"
                    }`}
                  >
                    <span
                      className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-full border text-sm font-extrabold ${
                        answers[step] === item.value
                          ? "border-blue-600 bg-blue-600 text-white"
                          : "border-slate-300 text-slate-600"
                      }`}
                    >
                      {item.value}
                    </span>
                    <span
                      className={`text-sm font-semibold ${
                        answers[step] === item.value
                          ? "text-blue-800"
                          : "text-slate-700"
                      }`}
                    >
                      {item.label}
                    </span>
                    {answers[step] === item.value && (
                      <span className="ml-auto font-bold text-blue-600">✓</span>
                    )}
                  </button>
                ))}
              </div>
            </div>

            <div className="mt-8 flex items-center justify-between gap-3 border-t border-slate-100 pt-6">
              <button
                type="button"
                disabled={step === 0}
                onClick={() => setStep((s) => Math.max(0, s - 1))}
                className="rounded-xl border border-slate-200 px-5 py-3 text-sm font-bold text-slate-600 transition hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-40"
              >
                ← Quay lại
              </button>
              {step < questions.length - 1 ? (
                <button
                  type="button"
                  disabled={!hasCurrentAnswer}
                  onClick={() =>
                    setStep((s) => Math.min(questions.length - 1, s + 1))
                  }
                  className={`rounded-xl px-6 py-3 text-sm font-bold transition ${
                    hasCurrentAnswer
                      ? "bg-gradient-to-r from-sky-500 to-blue-700 text-white shadow-lg shadow-blue-200 hover:-translate-y-0.5"
                      : "cursor-not-allowed bg-slate-200 text-slate-400"
                  }`}
                >
                  Câu tiếp theo →
                </button>
              ) : (
                <button
                  type="button"
                  disabled={Object.keys(answers).length !== questions.length}
                  onClick={() => {
                    setShowResult(true);
                    void generateReport();
                  }}
                  className={`rounded-xl px-6 py-3 text-sm font-bold transition ${
                    Object.keys(answers).length === questions.length
                      ? "bg-gradient-to-r from-emerald-500 to-teal-600 text-white shadow-lg shadow-emerald-200 hover:-translate-y-0.5"
                      : "cursor-not-allowed bg-slate-200 text-slate-400"
                  }`}
                >
                  Xem kết quả của tôi ✦
                </button>
              )}
            </div>
          </div>
        ) : (
          <div className="space-y-6">
            <div className="rounded-3xl bg-gradient-to-br from-slate-950 via-blue-950 to-indigo-950 p-7 text-white shadow-xl md:p-10">
              <p className="text-sm font-bold uppercase tracking-widest text-cyan-300">
                Báo cáo khám phá nghề nghiệp
              </p>
              <h2 className="mt-3 text-3xl font-black md:text-4xl">
                {name.trim() ? `${name.trim()}, đây là` : "Đây là"} xu hướng nổi
                bật của bạn
              </h2>
              <p className="mt-3 max-w-2xl leading-7 text-blue-100">
                Dựa trên câu trả lời tự đánh giá của bạn với mục tiêu:{" "}
                {goal.toLocaleLowerCase("vi")}. Kết quả đã được lưu vào không
                gian của bạn.
              </p>
              <div className="mt-5 rounded-2xl border border-cyan-200/20 bg-white/10 p-4">
                {aiLoading ? (
                  <div className="flex items-center gap-3 text-blue-100">
                    <span className="h-5 w-5 animate-spin rounded-full border-2 border-cyan-200 border-t-transparent" />
                    AI đang phân tích điểm số và xây dựng báo cáo cá nhân hóa...
                  </div>
                ) : aiError ? (
                  <div className="space-y-3">
                    <p className="text-sm leading-6 text-amber-100">
                      {aiError}
                    </p>
                    <button
                      type="button"
                      onClick={() => void generateReport()}
                      className="rounded-xl bg-white px-4 py-2 text-sm font-bold text-blue-900"
                    >
                      Thử tạo báo cáo lại
                    </button>
                  </div>
                ) : aiReport ? (
                  <div>
                    <p className="text-xs font-bold uppercase tracking-widest text-cyan-200">
                      AI Career Insight
                    </p>
                    <p className="mt-2 leading-7 text-white">
                      {aiReport.profileSummary}
                    </p>
                  </div>
                ) : null}
              </div>
              <div className="mt-7 grid gap-3 sm:grid-cols-3">
                {ranked.slice(0, 3).map((key, index) => (
                  <div
                    key={key}
                    className="rounded-2xl border border-white/15 bg-white/10 p-4"
                  >
                    <p className="text-xs font-bold uppercase tracking-widest text-cyan-200">
                      #{index + 1} · {dimensions[key].short}
                    </p>
                    <p className="mt-2 font-extrabold">
                      {dimensions[key].name}
                    </p>
                    <p className="mt-1 text-3xl font-black">
                      {scores[key]}
                      <span className="text-base text-blue-200">/100</span>
                    </p>
                  </div>
                ))}
              </div>
            </div>

            {aiReport && (
              <>
                <div className="grid gap-6 md:grid-cols-2">
                  <div className="rounded-3xl border border-slate-200 bg-white p-6 shadow-sm md:p-8">
                    <h3 className="text-xl font-extrabold text-slate-900">
                      Thế mạnh có thể phát triển
                    </h3>
                    <ul className="mt-4 space-y-3">
                      {aiReport.strengths.map((item, index) => (
                        <li
                          key={index}
                          className="flex gap-3 text-sm leading-6 text-slate-600"
                        >
                          <span className="font-black text-emerald-600">✓</span>
                          {item}
                        </li>
                      ))}
                    </ul>
                  </div>
                  <div className="rounded-3xl border border-slate-200 bg-white p-6 shadow-sm md:p-8">
                    <h3 className="text-xl font-extrabold text-slate-900">
                      Kỹ năng nên bồi dưỡng
                    </h3>
                    <ul className="mt-4 space-y-3">
                      {aiReport.developmentAreas.map((item, index) => (
                        <li
                          key={index}
                          className="flex gap-3 text-sm leading-6 text-slate-600"
                        >
                          <span className="font-black text-amber-600">↗</span>
                          {item}
                        </li>
                      ))}
                    </ul>
                  </div>
                </div>
                <div className="rounded-3xl border border-slate-200 bg-white p-6 shadow-sm md:p-8">
                  <h3 className="text-xl font-extrabold text-slate-900">
                    Nhóm ngành AI đề xuất
                  </h3>
                  <div className="mt-4 grid gap-4 md:grid-cols-2">
                    {aiReport.suitableFields.map((item, index) => (
                      <div key={index} className="rounded-2xl bg-sky-50 p-4">
                        <p className="font-extrabold text-blue-950">
                          {item.name}
                        </p>
                        <p className="mt-2 text-sm leading-6 text-slate-600">
                          {item.reason}
                        </p>
                      </div>
                    ))}
                  </div>
                </div>
                <div className="rounded-3xl border border-slate-200 bg-white p-6 shadow-sm md:p-8">
                  <h3 className="text-xl font-extrabold text-slate-900">
                    Nghề nghiệp có thể tìm hiểu
                  </h3>
                  <div className="mt-4 grid gap-4 md:grid-cols-2">
                    {aiReport.careerIdeas.map((item, index) => (
                      <div
                        key={index}
                        className="rounded-2xl border border-slate-200 p-4"
                      >
                        <p className="font-extrabold text-slate-800">
                          {item.title}
                        </p>
                        <p className="mt-2 text-sm leading-6 text-slate-600">
                          {item.reason}
                        </p>
                      </div>
                    ))}
                  </div>
                </div>
                <div className="rounded-3xl border border-slate-200 bg-white p-6 shadow-sm md:p-8">
                  <h3 className="text-xl font-extrabold text-slate-900">
                    Lộ trình phát triển gợi ý
                  </h3>
                  <div className="mt-5 grid gap-4 md:grid-cols-3">
                    {aiReport.roadmap.map((item, index) => (
                      <div key={index} className="rounded-2xl bg-indigo-50 p-4">
                        <p className="font-extrabold text-indigo-950">
                          {item.stage}
                        </p>
                        <ul className="mt-3 space-y-2">
                          {item.actions.map((action, actionIndex) => (
                            <li
                              key={actionIndex}
                              className="text-sm leading-6 text-slate-600"
                            >
                              • {action}
                            </li>
                          ))}
                        </ul>
                      </div>
                    ))}
                  </div>
                </div>
              </>
            )}

            <div className="rounded-3xl border border-slate-200 bg-white p-6 shadow-sm md:p-8">
              <h3 className="text-xl font-extrabold text-slate-900">
                Bản đồ xu hướng của bạn
              </h3>
              <p className="mt-1 text-sm text-slate-500">
                Điểm được tính từ câu trả lời của bạn, không phải điểm năng lực
                hay kết quả tuyển sinh.
              </p>
              <div className="mt-6 space-y-5">
                {ranked.map((key) => (
                  <div key={key}>
                    <div className="mb-2 flex items-center justify-between gap-3 text-sm">
                      <span className="font-bold text-slate-700">
                        {dimensions[key].name}
                      </span>
                      <span className="font-extrabold text-slate-600">
                        {scores[key]}%
                      </span>
                    </div>
                    <div className="h-3 overflow-hidden rounded-full bg-slate-100">
                      <div
                        className={`h-full rounded-full bg-gradient-to-r ${dimensions[key].color}`}
                        style={{ width: `${scores[key]}%` }}
                      />
                    </div>
                  </div>
                ))}
              </div>
            </div>

            {ranked.slice(0, 3).map((key, index) => (
              <div
                key={key}
                className="rounded-3xl border border-slate-200 bg-white p-6 shadow-sm md:p-8"
              >
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <h3 className="text-xl font-extrabold text-slate-900">
                    {index + 1}. {dimensions[key].name}
                  </h3>
                  <span className="rounded-full bg-blue-50 px-3 py-1 text-xs font-bold text-blue-700">
                    {scores[key]} điểm
                  </span>
                </div>
                <p className="mt-3 leading-7 text-slate-600">
                  {dimensions[key].description}
                </p>
                <h4 className="mt-5 text-sm font-extrabold text-slate-800">
                  Nhóm ngành có thể tìm hiểu
                </h4>
                <div className="mt-3 flex flex-wrap gap-2">
                  {dimensions[key].fields.map((field) => (
                    <span
                      key={field}
                      className="rounded-full border border-slate-200 bg-slate-50 px-3 py-2 text-sm font-medium text-slate-700"
                    >
                      {field}
                    </span>
                  ))}
                </div>
              </div>
            ))}

            <div className="rounded-3xl border border-amber-200 bg-amber-50 p-6 text-sm leading-7 text-amber-900">
              <strong>Lưu ý:</strong> Đây là công cụ tự khám phá ban đầu, không
              phải bài trắc nghiệm tâm lý hoặc đánh giá năng lực được chuẩn hóa.
              Hãy kết hợp với môn học yêu thích, kết quả học tập và trải nghiệm
              thực tế.
            </div>

            <div className="flex flex-wrap justify-center gap-3">
              <button
                type="button"
                onClick={restart}
                className="rounded-xl border border-slate-300 bg-white px-6 py-3 font-bold text-slate-700 transition hover:bg-slate-100"
              >
                Làm lại bài kiểm tra
              </button>
              <Link
                href="/career-mentor"
                className="rounded-xl bg-gradient-to-r from-sky-500 to-blue-700 px-6 py-3 font-bold text-white shadow-lg shadow-blue-200 transition hover:-translate-y-0.5"
              >
                Tiếp tục tới AI Career Mentor →
              </Link>
            </div>
          </div>
        )}
      </section>

      <footer className="border-t border-slate-200 bg-white px-5 py-7 text-center text-xs text-slate-400">
        © 2026 D-CAREER · Khám phá bản thân, kiến tạo tương lai.
      </footer>
    </main>
  );
}
