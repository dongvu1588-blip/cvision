"use client";

import Link from "next/link";
import { useState } from "react";
import {
  CompetencyRadarChart,
  QuestionScoreBarChart,
  exportInterviewReportToPdf,
} from "@/components/interview/InterviewCharts";
import type { RoomEvaluation, RoomQuestion } from "@/components/interview/InterviewRoomView";

export type ReportRow = {
  overall_score: number;
  relevance_score: number;
  technical_score: number;
  logic_score: number;
  problem_solving_score: number;
  communication_score: number;
  jd_fit_score: number;
  executive_summary: string;
  question_scores: {
    questionIndex: number;
    questionText: string;
    overallScore: number;
  }[];
  strengths: string[];
  weaknesses: string[];
  weak_answers: {
    questionIndex: number;
    questionText: string;
    userAnswer: string;
    score: number;
    issue: string;
    sampleAnswer: string;
  }[];
  recommendations: string[];
  practice_roadmap: { phase: string; focus: string; actions: string[] }[];
};

export type ReportSessionMeta = {
  id: string;
  position: string;
  level: string;
  language: string;
  created_at: string;
  duration_seconds?: number;
};

export type TranscriptItem = {
  question: RoomQuestion;
  answerText: string;
  evaluation: RoomEvaluation | null;
};

function ringColor(score: number) {
  if (score >= 80) return "#10b981";
  if (score >= 65) return "#0ea5e9";
  if (score >= 50) return "#f59e0b";
  return "#f43f5e";
}

function verdict(score: number) {
  if (score >= 85) return "Xuất sắc";
  if (score >= 70) return "Tốt";
  if (score >= 55) return "Khá – cần trau chuốt thêm";
  return "Cần luyện tập thêm";
}

export default function InterviewReportView({
  session,
  report,
  transcript,
  onPracticeAgain,
}: {
  session: ReportSessionMeta;
  report: ReportRow;
  transcript: TranscriptItem[];
  onPracticeAgain: () => void;
}) {
  const [showTranscript, setShowTranscript] = useState(false);
  const overall = Number(report.overall_score) || 0;
  const circumference = 2 * Math.PI * 52;

  const metrics = [
    { label: "Chuyên môn", score: report.technical_score },
    { label: "Tư duy logic", score: report.logic_score },
    { label: "Giải quyết vấn đề", score: report.problem_solving_score },
    { label: "Giao tiếp", score: report.communication_score },
    { label: "Nội dung trọng tâm", score: report.relevance_score },
    { label: "Phù hợp JD", score: report.jd_fit_score },
  ].map((m) => ({ ...m, score: Number(m.score) || 0 }));

  function downloadPdf() {
    exportInterviewReportToPdf({
      position: session.position,
      level: session.level,
      language: session.language,
      createdAt: session.created_at,
      overallScore: overall,
      technicalScore: report.technical_score,
      logicScore: report.logic_score,
      problemSolvingScore: report.problem_solving_score,
      communicationScore: report.communication_score,
      jdFitScore: report.jd_fit_score,
      relevanceScore: report.relevance_score,
      executiveSummary: report.executive_summary,
      strengths: report.strengths || [],
      weaknesses: report.weaknesses || [],
      weakAnswers: report.weak_answers || [],
      recommendations: report.recommendations || [],
      practiceRoadmap: report.practice_roadmap || [],
    });
  }

  return (
    <div className="space-y-6">
      <section className="rounded-3xl border border-slate-200 bg-white p-5 shadow-sm sm:p-7">
        <div className="flex flex-col items-center gap-6 md:flex-row">
          <div className="relative h-36 w-36 shrink-0">
            <svg viewBox="0 0 120 120" className="h-full w-full -rotate-90">
              <circle cx="60" cy="60" r="52" fill="none" stroke="#e2e8f0" strokeWidth="10" />
              <circle
                cx="60"
                cy="60"
                r="52"
                fill="none"
                stroke={ringColor(overall)}
                strokeWidth="10"
                strokeLinecap="round"
                strokeDasharray={circumference}
                strokeDashoffset={circumference * (1 - overall / 100)}
              />
            </svg>
            <div className="absolute inset-0 flex flex-col items-center justify-center">
              <span className="text-4xl font-black text-slate-900">{overall}</span>
              <span className="text-xs font-bold text-slate-500">/100</span>
            </div>
          </div>
          <div className="flex-1 text-center md:text-left">
            <p className="text-xs font-extrabold uppercase tracking-wider text-violet-700">
              Báo cáo phỏng vấn AI
            </p>
            <h2 className="mt-1 text-2xl font-black text-slate-900">
              {session.position} · {session.level}
            </h2>
            <p className="mt-1 text-sm text-slate-500">
              {new Date(session.created_at).toLocaleString("vi-VN")} ·{" "}
              {session.language.toUpperCase()} · Xếp loại: <b>{verdict(overall)}</b>
            </p>
            <p className="mt-3 whitespace-pre-line text-sm leading-6 text-slate-700">
              {report.executive_summary}
            </p>
          </div>
        </div>
        <p className="mt-4 rounded-xl bg-amber-50 px-4 py-2 text-xs leading-5 text-amber-800">
          Điểm số do AI tạo ra phục vụ mục đích luyện tập, không phải đánh giá năng lực
          tuyển dụng chính thức và không dùng để loại ứng viên.
        </p>
      </section>

      <section className="grid gap-6 lg:grid-cols-2">
        <div className="rounded-3xl border border-slate-200 bg-white p-5 shadow-sm">
          <h3 className="mb-3 text-lg font-black text-slate-900">Biểu đồ năng lực</h3>
          <CompetencyRadarChart metrics={metrics} />
        </div>
        <div className="rounded-3xl border border-slate-200 bg-white p-5 shadow-sm">
          <h3 className="mb-3 text-lg font-black text-slate-900">Các chỉ số đánh giá</h3>
          <div className="space-y-3">
            {metrics.map((m) => (
              <div key={m.label}>
                <div className="mb-1 flex justify-between text-sm font-bold text-slate-700">
                  <span>{m.label}</span>
                  <span>{m.score}/100</span>
                </div>
                <div className="h-2.5 rounded-full bg-slate-100">
                  <div
                    className="h-full rounded-full"
                    style={{ width: `${m.score}%`, background: ringColor(m.score) }}
                  />
                </div>
              </div>
            ))}
          </div>
        </div>
      </section>

      <section className="rounded-3xl border border-slate-200 bg-white p-5 shadow-sm">
        <h3 className="mb-3 text-lg font-black text-slate-900">Điểm từng câu hỏi</h3>
        <QuestionScoreBarChart items={report.question_scores || []} />
      </section>

      <section className="grid gap-6 md:grid-cols-2">
        <div className="rounded-3xl border border-emerald-200 bg-emerald-50/60 p-5">
          <h3 className="mb-2 font-black text-emerald-800">Điểm mạnh</h3>
          <ul className="list-disc space-y-1.5 pl-5 text-sm text-slate-700">
            {(report.strengths || []).map((s, i) => (
              <li key={i}>{s}</li>
            ))}
          </ul>
        </div>
        <div className="rounded-3xl border border-rose-200 bg-rose-50/60 p-5">
          <h3 className="mb-2 font-black text-rose-800">Điểm cần cải thiện</h3>
          <ul className="list-disc space-y-1.5 pl-5 text-sm text-slate-700">
            {(report.weaknesses || []).map((s, i) => (
              <li key={i}>{s}</li>
            ))}
          </ul>
        </div>
      </section>

      {(report.weak_answers || []).length > 0 && (
        <section className="rounded-3xl border border-slate-200 bg-white p-5 shadow-sm">
          <h3 className="mb-3 text-lg font-black text-slate-900">
            Câu trả lời chưa tốt &amp; câu trả lời mẫu từ AI
          </h3>
          <div className="space-y-4">
            {report.weak_answers.map((w) => (
              <div key={w.questionIndex} className="rounded-2xl border border-slate-200 p-4">
                <p className="text-sm font-extrabold text-slate-900">
                  Câu {w.questionIndex} ({w.score}/100): {w.questionText}
                </p>
                <p className="mt-2 text-sm text-slate-600">
                  <b>Bạn trả lời:</b> {w.userAnswer}
                </p>
                <p className="mt-2 text-sm text-rose-700">
                  <b>Vấn đề:</b> {w.issue}
                </p>
                <p className="mt-2 rounded-xl bg-violet-50 p-3 text-sm text-slate-700">
                  <b className="text-violet-700">Gợi ý trả lời tốt hơn:</b> {w.sampleAnswer}
                </p>
              </div>
            ))}
          </div>
        </section>
      )}

      <section className="grid gap-6 md:grid-cols-2">
        <div className="rounded-3xl border border-slate-200 bg-white p-5 shadow-sm">
          <h3 className="mb-2 font-black text-slate-900">Khuyến nghị cải thiện</h3>
          <ul className="list-disc space-y-1.5 pl-5 text-sm text-slate-700">
            {(report.recommendations || []).map((s, i) => (
              <li key={i}>{s}</li>
            ))}
          </ul>
        </div>
        <div className="rounded-3xl border border-slate-200 bg-white p-5 shadow-sm">
          <h3 className="mb-2 font-black text-slate-900">Lộ trình luyện tập tiếp theo</h3>
          <div className="space-y-3">
            {(report.practice_roadmap || []).map((p, i) => (
              <div key={i} className="rounded-xl bg-slate-50 p-3 text-sm">
                <p className="font-extrabold text-violet-700">
                  {p.phase}: {p.focus}
                </p>
                <ul className="mt-1 list-disc pl-5 text-slate-700">
                  {(p.actions || []).map((a, j) => (
                    <li key={j}>{a}</li>
                  ))}
                </ul>
              </div>
            ))}
          </div>
        </div>
      </section>

      {showTranscript && (
        <section className="rounded-3xl border border-slate-200 bg-white p-5 shadow-sm">
          <h3 className="mb-3 text-lg font-black text-slate-900">Xem lại toàn bộ buổi phỏng vấn</h3>
          <div className="space-y-4">
            {transcript.map((t) => (
              <div key={t.question.id} className="rounded-2xl border border-slate-200 p-4 text-sm">
                <p className="font-extrabold text-slate-900">
                  Câu {t.question.question_index}: {t.question.question_text}
                </p>
                <p className="mt-2 text-slate-700">
                  <b>Trả lời:</b> {t.answerText || "(Chưa trả lời)"}
                </p>
                {t.evaluation && (
                  <div className="mt-2 rounded-xl bg-slate-50 p-3 text-slate-700">
                    <p>
                      <b>Điểm:</b> {t.evaluation.overall_score}/100 — {t.evaluation.ai_comment}
                    </p>
                    {t.evaluation.better_answer && (
                      <p className="mt-1">
                        <b>Gợi ý tốt hơn:</b> {t.evaluation.better_answer}
                      </p>
                    )}
                  </div>
                )}
              </div>
            ))}
          </div>
        </section>
      )}

      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <button
          type="button"
          onClick={() => setShowTranscript((v) => !v)}
          className="rounded-2xl border border-violet-300 bg-white px-4 py-3 text-sm font-extrabold text-violet-700 hover:bg-violet-50"
        >
          XEM LẠI PHỎNG VẤN
        </button>
        <button
          type="button"
          onClick={onPracticeAgain}
          className="rounded-2xl bg-violet-600 px-4 py-3 text-sm font-extrabold text-white hover:bg-violet-700"
        >
          LUYỆN TẬP LẠI
        </button>
        <button
          type="button"
          onClick={downloadPdf}
          className="rounded-2xl bg-emerald-600 px-4 py-3 text-sm font-extrabold text-white hover:bg-emerald-700"
        >
          TẢI BÁO CÁO PDF
        </button>
        <Link
          href="/ai-career"
          className="rounded-2xl border border-slate-300 bg-white px-4 py-3 text-center text-sm font-extrabold text-slate-700 hover:bg-slate-50"
        >
          QUAY VỀ AI CAREER
        </Link>
      </div>
    </div>
  );
}
