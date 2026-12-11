"use client";

import { useEffect, useRef, useState } from "react";
import type {
  InterviewLanguage,
  InterviewType,
} from "@/lib/ai-interview-engine";
import {
  createVoiceAnswerRecorder,
  isSpeechToTextSupported,
  isTextToSpeechSupported,
  speakInterviewQuestion,
  stopSpeakingQuestion,
} from "@/lib/voice-interview";

export type RoomSessionData = {
  id: string;
  position: string;
  level: string;
  language: InterviewLanguage;
  interview_type: InterviewType;
  total_questions: number;
  current_question_index: number;
  greeting_message: string | null;
  duration_seconds: number;
};

export type RoomQuestion = {
  id: string;
  question_index: number;
  question_text: string;
  question_category: string | null;
  interviewer_intent: string | null;
  is_follow_up: boolean;
};

export type RoomEvaluation = {
  id: string;
  question_id: string;
  overall_score: number;
  relevance_score: number;
  technical_score: number;
  logic_score: number;
  problem_solving_score: number;
  communication_score: number;
  jd_fit_score: number;
  ai_comment: string;
  strengths: string[];
  weaknesses: string[];
  missing_points: string[];
  recruiter_expectations: string;
  better_answer: string;
};

export type CompletedQAPair = {
  question: RoomQuestion;
  answerText: string;
  answerMode: "text" | "voice";
  evaluation: RoomEvaluation;
};

function formatClock(totalSeconds: number): string {
  const mins = Math.floor(totalSeconds / 60);
  const secs = totalSeconds % 60;
  return `${String(mins).padStart(2, "0")}:${String(secs).padStart(2, "0")}`;
}

function scoreColor(score: number): string {
  if (score >= 80) return "bg-emerald-500";
  if (score >= 65) return "bg-sky-500";
  if (score >= 50) return "bg-amber-500";
  return "bg-rose-500";
}

function scoreBadgeClass(score: number): string {
  if (score >= 80) return "bg-emerald-50 text-emerald-700 border-emerald-200";
  if (score >= 65) return "bg-sky-50 text-sky-700 border-sky-200";
  if (score >= 50) return "bg-amber-50 text-amber-800 border-amber-200";
  return "bg-rose-50 text-rose-700 border-rose-200";
}

const TYPE_LABELS: Record<string, string> = {
  hr: "Phỏng vấn HR",
  technical: "Phỏng vấn chuyên môn",
  situational: "Phỏng vấn tình huống",
  comprehensive: "Phỏng vấn tổng hợp",
};

const LANG_LABELS: Record<InterviewLanguage, string> = {
  vi: "Tiếng Việt",
  en: "English",
  zh: "简体中文",
};

export default function InterviewRoomView({
  session,
  activeQuestion,
  completedPairs,
  submittingAnswer,
  finishingSession,
  error,
  onSubmitAnswer,
  onAdvanceNext,
  onFinishInterview,
  pendingNextQuestion,
  latestEvaluation,
  isLastQuestionAnswered,
}: {
  session: RoomSessionData;
  activeQuestion: RoomQuestion;
  completedPairs: CompletedQAPair[];
  submittingAnswer: boolean;
  finishingSession: boolean;
  error: string;
  onSubmitAnswer: (params: {
    answerText: string;
    answerMode: "text" | "voice";
    questionSeconds: number;
    totalElapsedSeconds: number;
  }) => Promise<void>;
  onAdvanceNext: () => void;
  onFinishInterview: (totalElapsedSeconds: number) => Promise<void>;
  pendingNextQuestion: RoomQuestion | null;
  latestEvaluation: RoomEvaluation | null;
  isLastQuestionAnswered: boolean;
}) {
  const [answerInput, setAnswerInput] = useState("");
  const [usedVoice, setUsedVoice] = useState(false);
  const [elapsedSeconds, setElapsedSeconds] = useState(
    session.duration_seconds || 0
  );
  const [questionStartSec, setQuestionStartSec] = useState(
    session.duration_seconds || 0
  );
  const [showPrevious, setShowPrevious] = useState(false);

  const [ttsAvailable, setTtsAvailable] = useState(false);
  const [sttAvailable, setSttAvailable] = useState(false);
  const [speaking, setSpeaking] = useState(false);
  const [listening, setListening] = useState(false);
  const [voiceNotice, setVoiceNotice] = useState("");

  const recorderRef = useRef<{ start: () => void; stop: () => void } | null>(
    null
  );

  useEffect(() => {
    setTtsAvailable(isTextToSpeechSupported());
    setSttAvailable(isSpeechToTextSupported());
    return () => {
      stopSpeakingQuestion();
      recorderRef.current?.stop();
    };
  }, []);

  // Đồng hồ đếm thời gian phỏng vấn thực tế
  useEffect(() => {
    const timer = window.setInterval(() => {
      setElapsedSeconds((prev) => prev + 1);
    }, 1000);
    return () => window.clearInterval(timer);
  }, []);

  // Reset ô trả lời khi chuyển sang câu hỏi mới
  useEffect(() => {
    setAnswerInput("");
    setUsedVoice(false);
    setQuestionStartSec(elapsedSeconds);
    setVoiceNotice("");
    stopSpeakingQuestion();
    setSpeaking(false);
    recorderRef.current?.stop();
    setListening(false);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activeQuestion.id]);

  function handleSpeakQuestion() {
    if (speaking) {
      stopSpeakingQuestion();
      setSpeaking(false);
      return;
    }
    setSpeaking(true);
    const ok = speakInterviewQuestion(
      activeQuestion.question_text,
      session.language,
      () => setSpeaking(false)
    );
    if (!ok) setSpeaking(false);
  }

  function handleToggleVoiceInput() {
    setVoiceNotice("");
    if (listening) {
      recorderRef.current?.stop();
      setListening(false);
      return;
    }

    const recorder = createVoiceAnswerRecorder({
      language: session.language,
      onTranscript: (chunk) => {
        setUsedVoice(true);
        setAnswerInput((prev) =>
          prev.trim() ? `${prev.trim()} ${chunk}` : chunk
        );
      },
      onStateChange: (state) => setListening(state),
      onError: (msg) => setVoiceNotice(msg),
    });

    if (!recorder) {
      setVoiceNotice(
        "Trình duyệt hiện tại chưa hỗ trợ nhận diện giọng nói trực tiếp. Hãy sử dụng Chrome/Edge hoặc nhập câu trả lời bằng văn bản."
      );
      return;
    }

    recorderRef.current = recorder;
    recorder.start();
  }

  async function handleSend() {
    if (!answerInput.trim() || submittingAnswer) return;
    if (listening) {
      recorderRef.current?.stop();
      setListening(false);
    }
    stopSpeakingQuestion();
    setSpeaking(false);

    const spent = Math.max(1, elapsedSeconds - questionStartSec);
    await onSubmitAnswer({
      answerText: answerInput.trim(),
      answerMode: usedVoice ? "voice" : "text",
      questionSeconds: spent,
      totalElapsedSeconds: elapsedSeconds,
    });
  }

  const answeredCount = completedPairs.length;
  const progressPercent = Math.min(
    100,
    Math.round((answeredCount / session.total_questions) * 100)
  );

  return (
    <div className="space-y-6">
      {/* THANH TRẠNG THÁI PHÒNG PHỎNG VẤN */}
      <section className="rounded-3xl border border-slate-200 bg-white p-4 shadow-sm sm:p-6">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-50 px-3 py-1 text-xs font-extrabold text-emerald-700">
                <span className="h-2 w-2 animate-pulse rounded-full bg-emerald-500" />
                PHÒNG PHỎNG VẤN TRỰC TUYẾN
              </span>
              <span className="rounded-full bg-slate-100 px-3 py-1 text-xs font-bold text-slate-700">
                {TYPE_LABELS[session.interview_type] || session.interview_type}
              </span>
              <span className="rounded-full bg-sky-50 px-3 py-1 text-xs font-bold text-sky-700">
                🌐 {LANG_LABELS[session.language] || session.language}
              </span>
            </div>
            <h2 className="mt-2 text-lg font-black text-slate-900 sm:text-xl">
              {session.position} ·{" "}
              <span className="text-sky-700">{session.level}</span>
            </h2>
          </div>

          <div className="flex flex-wrap items-center gap-3">
            <div className="rounded-2xl border border-slate-200 bg-slate-50 px-4 py-2 text-center">
              <p className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
                Thời gian
              </p>
              <p className="font-mono text-base font-black text-slate-800">
                ⏱ {formatClock(elapsedSeconds)}
              </p>
            </div>

            <div className="rounded-2xl border border-sky-100 bg-sky-50 px-4 py-2 text-center">
              <p className="text-[10px] font-bold uppercase tracking-wider text-sky-600">
                Tiến độ
              </p>
              <p className="text-base font-black text-sky-800">
                Câu {activeQuestion.question_index}/{session.total_questions}
              </p>
            </div>

            <button
              type="button"
              disabled={finishingSession || submittingAnswer}
              onClick={() => void onFinishInterview(elapsedSeconds)}
              className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-2.5 text-xs font-extrabold text-rose-700 transition hover:bg-rose-100 disabled:opacity-50"
            >
              {finishingSession
                ? "⏳ Đang tạo báo cáo..."
                : "Kết thúc phỏng vấn"}
            </button>
          </div>
        </div>

        <div className="mt-4">
          <div className="flex items-center justify-between text-xs font-semibold text-slate-500">
            <span>
              Đã hoàn thành {answeredCount}/{session.total_questions} câu hỏi
            </span>
            <span>{progressPercent}%</span>
          </div>
          <div className="mt-1.5 h-2.5 overflow-hidden rounded-full bg-slate-100">
            <div
              className="h-full rounded-full bg-gradient-to-r from-sky-500 to-indigo-600 transition-all duration-500"
              style={{ width: `${progressPercent}%` }}
            />
          </div>
        </div>
      </section>

      {/* LỜI CHÀO MỞ ĐẦU CỦA NHÀ TUYỂN DỤNG AI */}
      {session.greeting_message && activeQuestion.question_index === 1 && !latestEvaluation && (
        <section className="rounded-3xl border border-sky-200 bg-gradient-to-r from-sky-50 via-white to-indigo-50 p-5 shadow-sm sm:p-6">
          <div className="flex items-start gap-3.5">
            <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-gradient-to-br from-sky-500 to-blue-700 text-lg font-black text-white shadow-md">
              AI
            </div>
            <div>
              <p className="text-xs font-extrabold uppercase tracking-wider text-sky-700">
                Nhà tuyển dụng D-CAREER AI
              </p>
              <p className="mt-1.5 whitespace-pre-line text-sm leading-7 text-slate-700">
                {session.greeting_message}
              </p>
            </div>
          </div>
        </section>
      )}

      {/* CÂU HỎI HIỆN TẠI */}
      <section className="rounded-3xl border border-slate-200 bg-white p-5 shadow-md sm:p-8">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap items-center gap-2">
            <span className="rounded-xl bg-blue-700 px-3.5 py-1.5 text-xs font-extrabold text-white">
              CÂU HỎI {activeQuestion.question_index}/{session.total_questions}
            </span>
            {activeQuestion.question_category && (
              <span className="rounded-xl bg-sky-50 px-3 py-1.5 text-xs font-bold text-sky-700">
                {activeQuestion.question_category}
              </span>
            )}
            {activeQuestion.is_follow_up && (
              <span className="rounded-xl bg-indigo-50 px-3 py-1.5 text-xs font-bold text-indigo-700">
                ↳ Câu hỏi đào sâu từ câu trả lời trước
              </span>
            )}
          </div>

          {ttsAvailable && (
            <button
              type="button"
              onClick={handleSpeakQuestion}
              className={`inline-flex items-center gap-1.5 rounded-xl border px-3.5 py-1.5 text-xs font-bold transition ${
                speaking
                  ? "border-sky-400 bg-sky-100 text-sky-800"
                  : "border-slate-200 bg-slate-50 text-slate-700 hover:bg-sky-50 hover:text-sky-700"
              }`}
            >
              <span>{speaking ? "⏹" : "🔊"}</span>
              <span>{speaking ? "Dừng đọc" : "AI đọc câu hỏi"}</span>
            </button>
          )}
        </div>

        <h3 className="mt-5 text-xl font-extrabold leading-8 text-slate-900 sm:text-2xl">
          {activeQuestion.question_text}
        </h3>

        {activeQuestion.interviewer_intent && (
          <p className="mt-3 rounded-xl bg-slate-50 px-3.5 py-2 text-xs text-slate-500">
            🎯 <strong>Trọng tâm đánh giá:</strong>{" "}
            {activeQuestion.interviewer_intent}
          </p>
        )}

        {/* KHUNG NHẬP CÂU TRẢ LỜI (Ẩn khi đã chấm xong câu hiện tại và đang xem nhận xét) */}
        {!latestEvaluation ? (
          <div className="mt-6 space-y-4">
            <div>
              <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
                <label
                  htmlFor="candidate-interview-answer"
                  className="text-sm font-bold text-slate-700"
                >
                  Câu trả lời của bạn
                </label>

                {sttAvailable && (
                  <button
                    type="button"
                    disabled={submittingAnswer}
                    onClick={handleToggleVoiceInput}
                    className={`inline-flex items-center gap-1.5 rounded-xl border px-3.5 py-1.5 text-xs font-bold transition ${
                      listening
                        ? "animate-pulse border-rose-400 bg-rose-50 text-rose-700"
                        : "border-sky-200 bg-sky-50 text-sky-700 hover:bg-sky-100"
                    }`}
                  >
                    <span>🎙️</span>
                    <span>
                      {listening
                        ? "Đang thu âm... (Nhấn để dừng)"
                        : "Trả lời bằng giọng nói"}
                    </span>
                  </button>
                )}
              </div>

              <textarea
                id="candidate-interview-answer"
                rows={6}
                maxLength={5000}
                disabled={submittingAnswer}
                value={answerInput}
                onChange={(e) => setAnswerInput(e.target.value)}
                placeholder="Trình bày câu trả lời của bạn rõ ràng, ưu tiên nêu tình huống thực tế, hành động bạn đã thực hiện và kết quả đạt được (mô hình STAR)..."
                className="w-full rounded-2xl border border-slate-300 bg-slate-50/50 p-4 text-sm leading-7 text-slate-800 outline-none transition placeholder:text-slate-400 focus:border-sky-500 focus:bg-white focus:ring-4 focus:ring-sky-100 disabled:opacity-60"
              />

              <div className="mt-1.5 flex items-center justify-between text-xs text-slate-400">
                <span>
                  {listening
                    ? "🔴 Micro đang bật — hãy nói rõ ràng bằng ngôn ngữ đã chọn."
                    : "Mẹo: Đưa ví dụ hoặc số liệu cụ thể để đạt điểm Chuyên môn & Logic cao hơn."}
                </span>
                <span>{answerInput.length}/5000</span>
              </div>
            </div>

            {voiceNotice && (
              <p className="rounded-xl border border-amber-200 bg-amber-50 p-3 text-xs text-amber-800">
                {voiceNotice}
              </p>
            )}

            {error && (
              <p
                role="alert"
                className="rounded-xl border border-red-200 bg-red-50 p-3.5 text-sm text-red-700"
              >
                {error}
              </p>
            )}

            <div className="flex flex-wrap items-center justify-end gap-3">
              <button
                type="button"
                disabled={!answerInput.trim() || submittingAnswer}
                onClick={() => void handleSend()}
                className="inline-flex items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-sky-500 to-blue-700 px-7 py-3.5 text-sm font-extrabold text-white shadow-lg shadow-blue-200 transition hover:-translate-y-0.5 hover:brightness-105 disabled:cursor-not-allowed disabled:opacity-50"
              >
                {submittingAnswer ? (
                  <>
                    <span className="h-4 w-4 animate-spin rounded-full border-2 border-white border-t-transparent" />
                    <span>AI đang phân tích & chấm điểm câu trả lời...</span>
                  </>
                ) : (
                  <span>Gửi câu trả lời →</span>
                )}
              </button>
            </div>
          </div>
        ) : (
          /* BẢNG ĐÁNH GIÁ TỨC THÌ SAU CÂU TRẢ LỜI */
          <div className="mt-6 space-y-5 border-t border-slate-100 pt-6">
            <div className="rounded-2xl bg-slate-50 p-4">
              <p className="text-xs font-bold uppercase tracking-wider text-slate-400">
                Câu trả lời bạn đã gửi
              </p>
              <p className="mt-1.5 whitespace-pre-line text-sm leading-6 text-slate-700">
                {completedPairs[completedPairs.length - 1]?.answerText}
              </p>
            </div>

            <div className="rounded-3xl border border-sky-200 bg-gradient-to-br from-sky-50/70 via-white to-indigo-50/50 p-5 sm:p-6">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <span className="text-xs font-extrabold uppercase tracking-wider text-sky-700">
                    ĐÁNH GIÁ TỪ NHÀ TUYỂN DỤNG AI
                  </span>
                  <h4 className="mt-1 text-lg font-black text-slate-900">
                    Phân tích năng lực câu {activeQuestion.question_index}
                  </h4>
                </div>
                <div
                  className={`rounded-2xl border px-4 py-2 text-center ${scoreBadgeClass(
                    latestEvaluation.overall_score
                  )}`}
                >
                  <p className="text-[10px] font-bold uppercase">Điểm câu này</p>
                  <p className="text-2xl font-black">
                    {latestEvaluation.overall_score}/100
                  </p>
                </div>
              </div>

              {/* 6 TIÊU CHÍ CHẤM ĐIỂM */}
              <div className="mt-5 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
                {[
                  ["Phù hợp câu hỏi (Nội dung)", latestEvaluation.relevance_score],
                  ["Kiến thức chuyên môn", latestEvaluation.technical_score],
                  ["Tư duy logic", latestEvaluation.logic_score],
                  ["Giải quyết vấn đề", latestEvaluation.problem_solving_score],
                  ["Khả năng giao tiếp", latestEvaluation.communication_score],
                  ["Mức độ phù hợp JD", latestEvaluation.jd_fit_score],
                ].map(([label, val]) => {
                  const num = Number(val) || 0;
                  return (
                    <div
                      key={String(label)}
                      className="rounded-xl border border-slate-200/80 bg-white p-3"
                    >
                      <div className="flex items-center justify-between text-xs font-bold text-slate-700">
                        <span>{label}</span>
                        <span>{num}/100</span>
                      </div>
                      <div className="mt-2 h-2 overflow-hidden rounded-full bg-slate-100">
                        <div
                          className={`h-full rounded-full ${scoreColor(num)}`}
                          style={{ width: `${num}%` }}
                        />
                      </div>
                    </div>
                  );
                })}
              </div>

              <div className="mt-5 rounded-2xl bg-white p-4 text-sm leading-7 text-slate-700 shadow-xs">
                <p className="font-bold text-slate-900">💬 Nhận xét chi tiết:</p>
                <p className="mt-1 whitespace-pre-line">
                  {latestEvaluation.ai_comment}
                </p>
              </div>

              <div className="mt-4 grid gap-4 md:grid-cols-3">
                <div className="rounded-2xl border border-emerald-100 bg-emerald-50/60 p-4">
                  <p className="text-xs font-extrabold uppercase text-emerald-800">
                    ✓ Điểm mạnh
                  </p>
                  <ul className="mt-2 space-y-1.5 text-xs leading-5 text-slate-700">
                    {latestEvaluation.strengths?.length ? (
                      latestEvaluation.strengths.map((s, idx) => (
                        <li key={idx}>• {s}</li>
                      ))
                    ) : (
                      <li>• Đã trả lời trực diện vào câu hỏi</li>
                    )}
                  </ul>
                </div>

                <div className="rounded-2xl border border-amber-100 bg-amber-50/60 p-4">
                  <p className="text-xs font-extrabold uppercase text-amber-800">
                    ⚠ Điểm yếu
                  </p>
                  <ul className="mt-2 space-y-1.5 text-xs leading-5 text-slate-700">
                    {latestEvaluation.weaknesses?.length ? (
                      latestEvaluation.weaknesses.map((w, idx) => (
                        <li key={idx}>• {w}</li>
                      ))
                    ) : (
                      <li>• Cần bổ sung thêm ví dụ định lượng</li>
                    )}
                  </ul>
                </div>

                <div className="rounded-2xl border border-rose-100 bg-rose-50/60 p-4">
                  <p className="text-xs font-extrabold uppercase text-rose-800">
                    📌 Nội dung còn thiếu
                  </p>
                  <ul className="mt-2 space-y-1.5 text-xs leading-5 text-slate-700">
                    {latestEvaluation.missing_points?.length ? (
                      latestEvaluation.missing_points.map((m, idx) => (
                        <li key={idx}>• {m}</li>
                      ))
                    ) : (
                      <li>• Kết quả đo lường cụ thể từ hành động</li>
                    )}
                  </ul>
                </div>
              </div>

              <div className="mt-4 rounded-2xl border border-indigo-100 bg-indigo-50/60 p-4 text-xs leading-6 text-indigo-950">
                <p className="font-extrabold uppercase text-indigo-800">
                  🎯 Nhà tuyển dụng mong đợi gì ở câu hỏi này?
                </p>
                <p className="mt-1 whitespace-pre-line">
                  {latestEvaluation.recruiter_expectations}
                </p>
              </div>

              <div className="mt-4 rounded-2xl border border-emerald-200 bg-white p-4 text-xs leading-6 text-slate-700">
                <p className="font-extrabold uppercase text-emerald-700">
                  ✨ Gợi ý câu trả lời tốt hơn
                </p>
                <p className="mt-1.5 whitespace-pre-line">
                  {latestEvaluation.better_answer}
                </p>
              </div>

              <p className="mt-3 text-[11px] text-slate-400">
                * Điểm số do AI phân tích để hỗ trợ bạn luyện tập, không phải
                đánh giá năng lực tuyển dụng chính thức.
              </p>

              {error && (
                <p className="mt-3 rounded-xl bg-red-50 p-3 text-sm text-red-700">
                  {error}
                </p>
              )}

              <div className="mt-5 flex flex-wrap justify-end gap-3">
                {!isLastQuestionAnswered && pendingNextQuestion ? (
                  <button
                    type="button"
                    onClick={onAdvanceNext}
                    className="rounded-xl bg-gradient-to-r from-sky-500 to-blue-700 px-7 py-3.5 text-sm font-extrabold text-white shadow-lg shadow-blue-200 transition hover:-translate-y-0.5"
                  >
                    Tiếp tục Câu {pendingNextQuestion.question_index}/
                    {session.total_questions} →
                  </button>
                ) : (
                  <button
                    type="button"
                    disabled={finishingSession}
                    onClick={() => void onFinishInterview(elapsedSeconds)}
                    className="rounded-xl bg-gradient-to-r from-emerald-600 to-teal-700 px-7 py-3.5 text-sm font-extrabold text-white shadow-lg shadow-emerald-200 transition hover:-translate-y-0.5 disabled:opacity-60"
                  >
                    {finishingSession
                      ? "⏳ AI đang tổng hợp Báo cáo năng lực..."
                      : "✦ Hoàn tất & Xem Báo cáo sau phỏng vấn →"}
                  </button>
                )}
              </div>
            </div>
          </div>
        )}
      </section>

      {/* XEM LẠI CÁC CÂU HỎI VÀ TRẢ LỜI TRƯỚC ĐÓ */}
      {completedPairs.length > 0 && (
        <section className="rounded-3xl border border-slate-200 bg-white p-5 shadow-sm">
          <button
            type="button"
            onClick={() => setShowPrevious((cur) => !cur)}
            className="flex w-full items-center justify-between text-left"
          >
            <span className="text-sm font-extrabold text-slate-800">
              📋 Xem lại các câu hỏi & câu trả lời trước đó (
              {completedPairs.length} câu)
            </span>
            <span className="text-sm font-bold text-sky-700">
              {showPrevious ? "Thu gọn ↑" : "Mở rộng ↓"}
            </span>
          </button>

          {showPrevious && (
            <div className="mt-4 space-y-4 border-t border-slate-100 pt-4">
              {completedPairs.map((pair) => (
                <div
                  key={pair.question.id}
                  className="rounded-2xl border border-slate-100 bg-slate-50 p-4 text-sm"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <p className="font-bold text-slate-900">
                      Câu {pair.question.question_index}:{" "}
                      {pair.question.question_text}
                    </p>
                    <span
                      className={`rounded-full border px-3 py-0.5 text-xs font-extrabold ${scoreBadgeClass(
                        pair.evaluation.overall_score
                      )}`}
                    >
                      {pair.evaluation.overall_score}/100
                    </span>
                  </div>
                  <p className="mt-2 whitespace-pre-line text-xs leading-6 text-slate-600">
                    <strong>Trả lời của bạn:</strong> {pair.answerText}
                  </p>
                  <p className="mt-1.5 text-xs leading-6 text-sky-800">
                    <strong>AI nhận xét:</strong> {pair.evaluation.ai_comment}
                  </p>
                </div>
              ))}
            </div>
          )}
        </section>
      )}
    </div>
  );
}
