"use client";

import React from "react";

export type RadarMetric = {
  label: string;
  score: number;
};

/**
 * Biểu đồ Radar 6 trục năng lực (SVG thuần, sắc nét, responsive trên mọi thiết bị)
 */
export function CompetencyRadarChart({ metrics }: { metrics: RadarMetric[] }) {
  const size = 340;
  const center = size / 2;
  const radius = 105;
  const levels = [20, 40, 60, 80, 100];
  const count = metrics.length || 6;

  function pointAt(index: number, valuePercent: number) {
    const angle = (Math.PI * 2 * index) / count - Math.PI / 2;
    const r = (Math.max(0, Math.min(100, valuePercent)) / 100) * radius;
    return {
      x: center + r * Math.cos(angle),
      y: center + r * Math.sin(angle),
    };
  }

  const polygonPoints = metrics
    .map((m, i) => {
      const p = pointAt(i, m.score);
      return `${p.x.toFixed(1)},${p.y.toFixed(1)}`;
    })
    .join(" ");

  return (
    <div className="flex flex-col items-center">
      <svg
        viewBox={`0 0 ${size} ${size}`}
        className="h-auto w-full max-w-[340px] select-none"
        role="img"
        aria-label="Biểu đồ Radar đánh giá 6 nhóm năng lực phỏng vấn"
      >
        {/* Các vòng lưới đồng tâm */}
        {levels.map((lv) => {
          const ringPoints = metrics
            .map((_, i) => {
              const p = pointAt(i, lv);
              return `${p.x.toFixed(1)},${p.y.toFixed(1)}`;
            })
            .join(" ");
          return (
            <polygon
              key={lv}
              points={ringPoints}
              fill="none"
              stroke="#e2e8f0"
              strokeWidth={lv === 100 ? 1.5 : 1}
            />
          );
        })}

        {/* Các trục nối tâm */}
        {metrics.map((_, i) => {
          const end = pointAt(i, 100);
          return (
            <line
              key={i}
              x1={center}
              y1={center}
              x2={end.x}
              y2={end.y}
              stroke="#cbd5e1"
              strokeDasharray="3 3"
              strokeWidth={1}
            />
          );
        })}

        {/* Vùng điểm số thực tế */}
        <polygon
          points={polygonPoints}
          fill="rgba(14, 165, 233, 0.24)"
          stroke="#0284c7"
          strokeWidth={2.5}
        />

        {/* Các điểm đỉnh & nhãn */}
        {metrics.map((m, i) => {
          const p = pointAt(i, m.score);
          const labelPos = pointAt(i, 128);
          return (
            <g key={m.label}>
              <circle
                cx={p.x}
                cy={p.y}
                r={4.5}
                fill="#0369a1"
                stroke="#ffffff"
                strokeWidth={1.5}
              />
              <text
                x={labelPos.x}
                y={labelPos.y - 5}
                textAnchor="middle"
                className="fill-slate-700 text-[10.5px] font-bold"
              >
                {m.label}
              </text>
              <text
                x={labelPos.x}
                y={labelPos.y + 9}
                textAnchor="middle"
                className="fill-sky-700 text-[11px] font-extrabold"
              >
                {m.score}/100
              </text>
            </g>
          );
        })}
      </svg>
    </div>
  );
}

/**
 * Biểu đồ Cột hiển thị điểm từng câu hỏi trong buổi phỏng vấn
 */
export function QuestionScoreBarChart({
  items,
}: {
  items: { questionIndex: number; overallScore: number; questionText: string }[];
}) {
  if (!items.length) return null;

  return (
    <div className="space-y-3">
      <div className="flex h-48 items-end gap-2.5 overflow-x-auto rounded-2xl border border-slate-100 bg-slate-50/70 p-4 pt-8">
        {items.map((item) => {
          const score = Math.max(0, Math.min(100, Number(item.overallScore) || 0));
          const barColor =
            score >= 80
              ? "from-emerald-500 to-teal-600"
              : score >= 65
                ? "from-sky-500 to-blue-600"
                : score >= 50
                  ? "from-amber-400 to-amber-600"
                  : "from-rose-400 to-rose-600";

          return (
            <div
              key={item.questionIndex}
              title={`Câu ${item.questionIndex}: ${item.questionText}`}
              className="flex min-w-[44px] flex-1 flex-col items-center justify-end gap-1.5"
            >
              <span className="text-xs font-extrabold text-slate-700">
                {score}
              </span>
              <div className="flex h-28 w-full max-w-[38px] items-end rounded-t-xl bg-slate-200/70">
                <div
                  className={`w-full rounded-t-xl bg-gradient-to-t ${barColor} transition-all duration-500`}
                  style={{ height: `${Math.max(8, score)}%` }}
                />
              </div>
              <span className="text-[11px] font-bold text-slate-500">
                Câu {item.questionIndex}
              </span>
            </div>
          );
        })}
      </div>
    </div>
  );
}

/**
 * Biểu đồ so sánh sự tiến bộ điểm số qua các lần luyện tập phỏng vấn
 */
export function SessionProgressTrendChart({
  sessions,
}: {
  sessions: {
    id: string;
    position: string;
    overall_score: number | null;
    created_at: string;
  }[];
}) {
  const completed = sessions
    .filter((s) => typeof s.overall_score === "number")
    .slice(0, 8)
    .reverse();

  if (completed.length < 2) return null;

  const firstScore = Number(completed[0].overall_score) || 0;
  const latestScore = Number(completed[completed.length - 1].overall_score) || 0;
  const diff = latestScore - firstScore;

  return (
    <div className="rounded-3xl border border-emerald-100 bg-white p-5 shadow-sm sm:p-6">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <p className="text-xs font-extrabold uppercase tracking-wider text-emerald-700">
            SO SÁNH KẾT QUẢ QUA CÁC LẦN LUYỆN TẬP
          </p>
          <h3 className="mt-1 text-lg font-black text-slate-900">
            Biểu đồ tiến bộ kỹ năng phỏng vấn
          </h3>
        </div>
        <span
          className={`rounded-full px-3.5 py-1 text-xs font-extrabold ${
            diff >= 0
              ? "bg-emerald-50 text-emerald-700"
              : "bg-amber-50 text-amber-800"
          }`}
        >
          {diff >= 0 ? `↗ Tăng +${diff} điểm` : `↘ Thay đổi ${diff} điểm`} so
          với lần đầu
        </span>
      </div>

      <div className="mt-4 flex h-40 items-end gap-3 overflow-x-auto rounded-2xl bg-slate-50 p-4">
        {completed.map((s, idx) => {
          const score = Number(s.overall_score) || 0;
          return (
            <div
              key={s.id}
              className="flex min-w-[64px] flex-1 flex-col items-center justify-end gap-1.5"
            >
              <span className="text-xs font-black text-emerald-800">
                {score}/100
              </span>
              <div className="flex h-20 w-full max-w-[42px] items-end rounded-t-xl bg-emerald-100">
                <div
                  className="w-full rounded-t-xl bg-gradient-to-t from-emerald-600 to-teal-400"
                  style={{ height: `${Math.max(10, score)}%` }}
                />
              </div>
              <span className="text-[10px] font-bold text-slate-600">
                Lần {idx + 1} (
                {new Date(s.created_at).toLocaleDateString("vi-VN", {
                  day: "2-digit",
                  month: "2-digit",
                })}
                )
              </span>
            </div>
          );
        })}
      </div>
    </div>
  );
}

function escapeHtml(str: string): string {
  return str
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

/**
 * Xuất Báo cáo Phỏng vấn ra PDF chuẩn A4 (hỗ trợ hoàn hảo tiếng Việt, Anh, Trung)
 */
export function exportInterviewReportToPdf(params: {
  position: string;
  level: string;
  language: string;
  createdAt: string;
  overallScore: number;
  technicalScore: number;
  logicScore: number;
  problemSolvingScore: number;
  communicationScore: number;
  jdFitScore: number;
  relevanceScore: number;
  executiveSummary: string;
  strengths: string[];
  weaknesses: string[];
  weakAnswers: {
    questionIndex: number;
    questionText: string;
    userAnswer: string;
    score: number;
    issue: string;
    sampleAnswer: string;
  }[];
  recommendations: string[];
  practiceRoadmap: {
    phase: string;
    focus: string;
    actions: string[];
  }[];
}) {
  if (typeof window === "undefined") return;

  const printWin = window.open("", "_blank", "width=960,height=800");
  if (!printWin) {
    alert(
      "Trình duyệt đang chặn cửa sổ bật lên (Popup). Vui lòng cho phép mở cửa sổ mới để tải Báo cáo PDF."
    );
    return;
  }

  const dateText = new Date(params.createdAt).toLocaleString("vi-VN");

  const html = `<!DOCTYPE html>
<html lang="vi">
<head>
  <meta charset="utf-8" />
  <title>D-CAREER AI Interview Report - ${escapeHtml(params.position)}</title>
  <style>
    * { box-sizing: border-box; }
    body {
      font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, Arial, sans-serif;
      color: #0f172a;
      line-height: 1.6;
      margin: 0;
      padding: 32px;
      background: #ffffff;
    }
    .header {
      display: flex;
      justify-content: space-between;
      align-items: flex-start;
      border-bottom: 3px solid #0284c7;
      padding-bottom: 16px;
      margin-bottom: 24px;
    }
    .brand { font-size: 24px; font-weight: 900; color: #0369a1; letter-spacing: -0.02em; }
    .subtitle { font-size: 12px; color: #64748b; font-weight: 600; }
    .score-box {
      background: #f0f9ff;
      border: 2px solid #bae6fd;
      border-radius: 16px;
      padding: 12px 20px;
      text-align: center;
    }
    .score-num { font-size: 32px; font-weight: 900; color: #0369a1; }
    .grid-3 { display: grid; grid-template-columns: repeat(3, 1fr); gap: 12px; margin: 18px 0; }
    .metric { border: 1px solid #e2e8f0; border-radius: 12px; padding: 12px; background: #f8fafc; }
    .metric-label { font-size: 12px; color: #475569; font-weight: 700; }
    .metric-val { font-size: 20px; font-weight: 900; color: #0f172a; margin-top: 4px; }
    h2 { font-size: 17px; color: #0369a1; border-left: 4px solid #0284c7; padding-left: 10px; margin-top: 26px; }
    .card { border: 1px solid #e2e8f0; border-radius: 12px; padding: 14px; margin-bottom: 12px; page-break-inside: avoid; }
    ul { margin: 8px 0; padding-left: 20px; }
    li { margin-bottom: 5px; font-size: 13.5px; }
    p { font-size: 13.5px; margin: 6px 0; }
    .sample { background: #ecfdf5; border: 1px solid #a7f3d0; border-radius: 10px; padding: 10px; margin-top: 8px; }
    .footer { margin-top: 32px; border-top: 1px solid #e2e8f0; padding-top: 12px; font-size: 11px; color: #64748b; text-align: center; }
    @media print {
      body { padding: 14px; }
    }
  </style>
</head>
<body>
  <div class="header">
    <div>
      <div class="brand">D-CAREER AI INTERVIEW</div>
      <div class="subtitle">BÁO CÁO ĐÁNH GIÁ NĂNG LỰC PHỎNG VẤN</div>
      <p style="margin-top:10px;"><strong>Vị trí ứng tuyển:</strong> ${escapeHtml(params.position)} (${escapeHtml(params.level)})</p>
      <p><strong>Ngôn ngữ:</strong> ${escapeHtml(params.language.toUpperCase())} · <strong>Thời gian:</strong> ${escapeHtml(dateText)}</p>
    </div>
    <div class="score-box">
      <div class="subtitle">TỔNG ĐIỂM</div>
      <div class="score-num">${params.overallScore}/100</div>
    </div>
  </div>

  <h2>1. Tổng quan nhận xét từ AI</h2>
  <p>${escapeHtml(params.executiveSummary)}</p>

  <h2>2. Chỉ số đánh giá năng lực (Thang 100)</h2>
  <div class="grid-3">
    <div class="metric"><div class="metric-label">Kiến thức chuyên môn</div><div class="metric-val">${params.technicalScore}/100</div></div>
    <div class="metric"><div class="metric-label">Tư duy logic</div><div class="metric-val">${params.logicScore}/100</div></div>
    <div class="metric"><div class="metric-label">Giải quyết vấn đề</div><div class="metric-val">${params.problemSolvingScore}/100</div></div>
    <div class="metric"><div class="metric-label">Khả năng giao tiếp</div><div class="metric-val">${params.communicationScore}/100</div></div>
    <div class="metric"><div class="metric-label">Nội dung trọng tâm</div><div class="metric-val">${params.relevanceScore}/100</div></div>
    <div class="metric"><div class="metric-label">Mức độ phù hợp JD</div><div class="metric-val">${params.jdFitScore}/100</div></div>
  </div>

  <h2>3. Điểm mạnh & Điểm cần cải thiện</h2>
  <div class="card">
    <p><strong>Điểm mạnh nổi bật:</strong></p>
    <ul>${params.strengths.map((s) => `<li>${escapeHtml(s)}</li>`).join("")}</ul>
    <p style="margin-top:10px;"><strong>Điểm yếu cần khắc phục:</strong></p>
    <ul>${params.weaknesses.map((w) => `<li>${escapeHtml(w)}</li>`).join("")}</ul>
  </div>

  <h2>4. Phân tích câu trả lời cần tối ưu & Câu trả lời mẫu AI đề xuất</h2>
  ${params.weakAnswers
    .map(
      (item) => `
    <div class="card">
      <p><strong>Câu ${item.questionIndex} (${item.score}/100):</strong> ${escapeHtml(item.questionText)}</p>
      <p><strong>Vấn đề cần cải thiện:</strong> ${escapeHtml(item.issue)}</p>
      <div class="sample">
        <p><strong>✨ Câu trả lời mẫu đề xuất:</strong></p>
        <p>${escapeHtml(item.sampleAnswer)}</p>
      </div>
    </div>`
    )
    .join("")}

  <h2>5. Khuyến nghị cải thiện & Lộ trình luyện tập tiếp theo</h2>
  <div class="card">
    <ul>${params.recommendations.map((r) => `<li>${escapeHtml(r)}</li>`).join("")}</ul>
  </div>
  ${params.practiceRoadmap
    .map(
      (step) => `
    <div class="card">
      <p><strong>${escapeHtml(step.phase)}</strong> — ${escapeHtml(step.focus)}</p>
      <ul>${step.actions.map((a) => `<li>${escapeHtml(a)}</li>`).join("")}</ul>
    </div>`
    )
    .join("")}

  <div class="footer">
    Báo cáo được tạo tự động bởi D-CAREER AI INTERVIEW (https://dongvu1588.id.vn) · Kết quả mang tính chất tham khảo hỗ trợ rèn luyện kỹ năng phỏng vấn, không phải quyết định tuyển dụng chính thức.
  </div>
  <script>
    window.onload = function() {
      setTimeout(function() { window.print(); }, 250);
    };
  </script>
</body>
</html>`;

  printWin.document.open();
  printWin.document.write(html);
  printWin.document.close();
}
