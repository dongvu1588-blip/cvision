"use client";

import Link from "next/link";
import { useCallback, useEffect, useMemo, useState } from "react";
import { supabase } from "@/lib/supabase";
import {
  FREE_LIMIT_EXHAUSTED_MESSAGE,
  INTERVIEW_LANGUAGES,
  INTERVIEW_LEVELS,
  INTERVIEW_TYPES,
  PRESET_INTERVIEW_POSITIONS,
  QUESTION_COUNT_OPTIONS,
  type InterviewLanguage,
  type InterviewLevel,
  type InterviewType,
  type TotalQuestionsOption,
} from "@/lib/ai-interview-engine";
import InterviewRoomView, {
  type CompletedQAPair,
  type RoomEvaluation,
  type RoomQuestion,
  type RoomSessionData,
} from "@/components/interview/InterviewRoomView";
import InterviewReportView, {
  type ReportRow,
  type ReportSessionMeta,
  type TranscriptItem,
} from "@/components/interview/InterviewReportView";
import { SessionProgressTrendChart } from "@/components/interview/InterviewCharts";

type Entitlement = {
  plan: "free" | "student" | "pro";
  isStaff: boolean;
  isPaidActive: boolean;
  hasExpiredPaidSubscription: boolean;
  freeTrialUsed: boolean;
  canStartNew: boolean;
  endAt: string | null;
};

type SessionListItem = {
  id: string;
  position: string;
  level: string;
  language: string;
  interview_type: string;
  total_questions: number;
  current_question_index: number;
  overall_score: number | null;
  status: string;
  created_at: string;
};

type JobOption = { id: string; title: string; description: string | null; requirements: string | null };

type View = "setup" | "room" | "report";
type JdMode = "paste" | "job" | "upload";

const OTHER = "__other__";

async function authHeaders(): Promise<Record<string, string>> {
  const { data } = await supabase.auth.getSession();
  const token = data.session?.access_token;
  return token ? { Authorization: `Bearer ${token}` } : {};
}

async function api<T = Record<string, unknown>>(
  url: string,
  init: RequestInit = {}
): Promise<T & { success?: boolean; error?: string; code?: string }> {
  const headers = { ...(await authHeaders()), ...(init.headers as Record<string, string> | undefined) };
  const res = await fetch(url, { ...init, headers, cache: "no-store" });
  const json = await res.json().catch(() => ({}));
  if (!res.ok && !json.error) json.error = `Lỗi hệ thống (${res.status}).`;
  return json;
}

export default function AIInterviewWorkspace() {
  const [loading, setLoading] = useState(true);
  const [loggedIn, setLoggedIn] = useState(false);
  const [dbReady, setDbReady] = useState(true);
  const [entitlement, setEntitlement] = useState<Entitlement | null>(null);
  const [sessions, setSessions] = useState<SessionListItem[]>([]);
  const [tab, setTab] = useState<"practice" | "history">("practice");
  const [view, setView] = useState<View>("setup");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState("");

  // setup form
  const [positionChoice, setPositionChoice] = useState<string>(PRESET_INTERVIEW_POSITIONS[0]);
  const [customPosition, setCustomPosition] = useState("");
  const [level, setLevel] = useState<InterviewLevel>("Junior");
  const [language, setLanguage] = useState<InterviewLanguage>("vi");
  const [interviewType, setInterviewType] = useState<InterviewType>("comprehensive");
  const [totalQuestions, setTotalQuestions] = useState<TotalQuestionsOption>(5);
  const [cvSummary, setCvSummary] = useState("");
  const [cvFileName, setCvFileName] = useState("");
  const [jdMode, setJdMode] = useState<JdMode>("paste");
  const [jdText, setJdText] = useState("");
  const [jobs, setJobs] = useState<JobOption[]>([]);
  const [sourceJobId, setSourceJobId] = useState("");
  const [consent, setConsent] = useState(false);

  // room
  const [session, setSession] = useState<RoomSessionData | null>(null);
  const [activeQuestion, setActiveQuestion] = useState<RoomQuestion | null>(null);
  const [pairs, setPairs] = useState<CompletedQAPair[]>([]);
  const [latestEval, setLatestEval] = useState<RoomEvaluation | null>(null);
  const [pendingNext, setPendingNext] = useState<RoomQuestion | null>(null);
  const [isLast, setIsLast] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [finishing, setFinishing] = useState(false);
  const [roomError, setRoomError] = useState("");

  // report
  const [report, setReport] = useState<ReportRow | null>(null);
  const [reportSession, setReportSession] = useState<ReportSessionMeta | null>(null);
  const [transcript, setTranscript] = useState<TranscriptItem[]>([]);

  const refreshAccess = useCallback(async () => {
    const { data } = await supabase.auth.getSession();
    if (!data.session) {
      setLoggedIn(false);
      setLoading(false);
      return;
    }
    setLoggedIn(true);
    const json = await api<{
      dbReady: boolean;
      entitlement: Entitlement;
      sessions: SessionListItem[];
    }>("/api/ai/interview/access");
    if (json.success === false) {
      setError(json.error || "Không thể kiểm tra quyền truy cập.");
    } else {
      setDbReady(json.dbReady !== false);
      setEntitlement(json.entitlement || null);
      setSessions(json.sessions || []);
    }
    setLoading(false);
  }, []);

  useEffect(() => {
    void refreshAccess();
  }, [refreshAccess]);

  // Tải danh sách JD đang tuyển + tự chọn JD theo ?jobId=
  useEffect(() => {
    let active = true;
    (async () => {
      const { data } = await supabase
        .from("jobs")
        .select("id, title, description, requirements")
        .eq("status", "Đang tuyển")
        .order("created_at", { ascending: false })
        .limit(100);
      if (!active) return;
      const list = (data || []) as JobOption[];
      setJobs(list);
      const wanted = new URLSearchParams(window.location.search).get("jobId");
      const found = wanted ? list.find((j) => j.id === wanted) : null;
      if (found) {
        setJdMode("job");
        setSourceJobId(found.id);
        setJdText([found.title, found.description, found.requirements].filter(Boolean).join("\n\n"));
        setPositionChoice(OTHER);
        setCustomPosition(found.title);
      }
    })();
    return () => {
      active = false;
    };
  }, []);

  const position = positionChoice === OTHER ? customPosition.trim() : positionChoice;
  const blocked = entitlement ? !entitlement.canStartNew : false;

  const badge = useMemo(() => {
    if (!entitlement) return null;
    if (entitlement.isStaff) return { text: "Quản trị / Nhà tuyển dụng", cls: "bg-slate-800 text-white" };
    if (entitlement.isPaidActive)
      return { text: `Gói ${entitlement.plan.toUpperCase()} · Luyện tập không giới hạn`, cls: "bg-emerald-100 text-emerald-800" };
    if (!entitlement.freeTrialUsed)
      return {
        text: entitlement.hasExpiredPaidSubscription
          ? "Thành viên đã hết hạn · Còn 1 lượt miễn phí"
          : "FREE · Còn 1 lượt miễn phí",
        cls: "bg-sky-100 text-sky-800",
      };
    return {
      text: entitlement.hasExpiredPaidSubscription
        ? "Thành viên đã hết hạn · Hết lượt miễn phí"
        : "FREE · Đã dùng lượt miễn phí",
      cls: "bg-rose-100 text-rose-800",
    };
  }, [entitlement]);

  async function uploadDoc(file: File, kind: "cv" | "jd") {
    if (!consent) {
      setError("Vui lòng đồng ý xử lý dữ liệu CV/JD trước khi tải tệp.");
      return;
    }
    setError("");
    setBusy(kind === "cv" ? "Đang đọc CV..." : "Đang đọc JD...");
    const fd = new FormData();
    fd.append("file", file);
    fd.append("kind", kind);
    fd.append("consent", "true");
    const json = await api<{ extractedText: string; fileName: string }>(
      "/api/ai/interview/extract-doc",
      { method: "POST", body: fd }
    );
    setBusy("");
    if (!json.success) {
      setError(json.error || "Không đọc được tệp.");
      return;
    }
    if (kind === "cv") {
      setCvSummary(json.extractedText);
      setCvFileName(json.fileName);
    } else {
      setJdText(json.extractedText);
    }
  }

  async function startInterview() {
    setError("");
    if (!position) return setError("Vui lòng chọn hoặc nhập vị trí ứng tuyển.");
    if ((cvSummary.trim() || jdText.trim()) && !consent)
      return setError("Vui lòng đồng ý cho D-CAREER AI xử lý thông tin CV/JD.");
    setBusy("AI đang chuẩn bị phòng phỏng vấn...");
    const json = await api<{ session: RoomSessionData; currentQuestion: RoomQuestion }>(
      "/api/ai/interview/start",
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          position,
          level,
          language,
          interviewType,
          totalQuestions,
          cvSummary,
          cvFileName,
          jdText,
          sourceJobId: jdMode === "job" ? sourceJobId : "",
          consent,
        }),
      }
    );
    setBusy("");
    if (!json.success) {
      setError(json.error || "Không thể bắt đầu phỏng vấn.");
      void refreshAccess();
      return;
    }
    openRoom(json.session, json.currentQuestion, []);
    void refreshAccess();
  }

  function openRoom(s: RoomSessionData, q: RoomQuestion, done: CompletedQAPair[]) {
    setSession(s);
    setActiveQuestion(q);
    setPairs(done);
    setLatestEval(null);
    setPendingNext(null);
    setIsLast(false);
    setRoomError("");
    setView("room");
    setTab("practice");
  }

  async function submitAnswer(p: {
    answerText: string;
    answerMode: "text" | "voice";
    questionSeconds: number;
    totalElapsedSeconds: number;
  }) {
    if (!session || !activeQuestion) return;
    setSubmitting(true);
    setRoomError("");
    const json = await api<{
      evaluation: RoomEvaluation;
      nextQuestion: RoomQuestion | null;
      isLastQuestion: boolean;
    }>("/api/ai/interview/answer", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        sessionId: session.id,
        questionId: activeQuestion.id,
        answerText: p.answerText,
        answerMode: p.answerMode,
        timeSpentSeconds: p.questionSeconds,
        totalElapsedSeconds: p.totalElapsedSeconds,
      }),
    });
    setSubmitting(false);
    if (!json.success) {
      setRoomError(json.error || "Chưa chấm được câu trả lời. Vui lòng gửi lại.");
      return;
    }
    setPairs((prev) => [
      ...prev,
      { question: activeQuestion, answerText: p.answerText, answerMode: p.answerMode, evaluation: json.evaluation },
    ]);
    setLatestEval(json.evaluation);
    setPendingNext(json.nextQuestion || null);
    setIsLast(Boolean(json.isLastQuestion) || !json.nextQuestion);
  }

  function advanceNext() {
    if (!pendingNext) return;
    setActiveQuestion(pendingNext);
    setPendingNext(null);
    setLatestEval(null);
  }

  async function finishInterview(totalElapsed: number) {
    if (!session) return;
    setFinishing(true);
    setRoomError("");
    const json = await api<{ report: ReportRow; abandoned?: boolean }>("/api/ai/interview/complete", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ sessionId: session.id, durationSeconds: totalElapsed }),
    });
    setFinishing(false);
    if (!json.success) {
      setRoomError(json.error || "Chưa tạo được báo cáo.");
      if (json.abandoned) {
        setView("setup");
        void refreshAccess();
      }
      return;
    }
    await openReport(session.id);
    void refreshAccess();
  }

  async function openReport(id: string) {
    setError("");
    setBusy("Đang tải báo cáo...");
    const json = await api<{
      session: ReportSessionMeta & Record<string, unknown>;
      questions: RoomQuestion[];
      answers: { question_id: string; answer_text: string }[];
      evaluations: RoomEvaluation[];
      report: ReportRow | null;
    }>(`/api/ai/interview/sessions/${id}`);
    setBusy("");
    if (!json.success || !json.session) {
      setError(json.error || "Không tải được báo cáo.");
      return;
    }
    if (!json.report) {
      setError("Buổi phỏng vấn này chưa có báo cáo.");
      return;
    }
    const ansMap = new Map(json.answers.map((a) => [a.question_id, a.answer_text]));
    const evMap = new Map(json.evaluations.map((e) => [e.question_id, e]));
    setTranscript(
      json.questions.map((q) => ({
        question: q,
        answerText: ansMap.get(q.id) || "",
        evaluation: evMap.get(q.id) || null,
      }))
    );
    setReport(json.report);
    setReportSession(json.session);
    setView("report");
    setTab("practice");
  }

  async function resumeSession(id: string) {
    setError("");
    setBusy("Đang mở lại buổi phỏng vấn...");
    const json = await api<{
      session: RoomSessionData;
      questions: RoomQuestion[];
      answers: { question_id: string; answer_text: string; answer_mode: "text" | "voice" }[];
      evaluations: RoomEvaluation[];
    }>(`/api/ai/interview/sessions/${id}`);
    setBusy("");
    if (!json.success || !json.session) {
      setError(json.error || "Không mở được buổi phỏng vấn.");
      return;
    }
    const ansMap = new Map(json.answers.map((a) => [a.question_id, a]));
    const evMap = new Map(json.evaluations.map((e) => [e.question_id, e]));
    const done: CompletedQAPair[] = [];
    let next: RoomQuestion | null = null;
    for (const q of json.questions) {
      const a = ansMap.get(q.id);
      const e = evMap.get(q.id);
      if (a && e) done.push({ question: q, answerText: a.answer_text, answerMode: a.answer_mode, evaluation: e });
      else if (!next) next = q;
    }
    if (!next) {
      // Đã trả lời hết -> tạo báo cáo
      setSession(json.session);
      await finishInterviewById(json.session.id, json.session.duration_seconds || 0);
      return;
    }
    openRoom(json.session, next, done);
  }

  async function finishInterviewById(id: string, secs: number) {
    setBusy("AI đang tổng hợp báo cáo...");
    const json = await api("/api/ai/interview/complete", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ sessionId: id, durationSeconds: secs }),
    });
    setBusy("");
    if (!json.success) return setError(json.error || "Chưa tạo được báo cáo.");
    await openReport(id);
    void refreshAccess();
  }

  async function deleteSession(id: string) {
    if (
      !window.confirm(
        "Xóa buổi phỏng vấn này khỏi tài khoản? Dữ liệu CV/JD, câu trả lời và báo cáo sẽ bị xóa vĩnh viễn. Lượt miễn phí đã dùng sẽ KHÔNG được cấp lại."
      )
    )
      return;
    const json = await api(`/api/ai/interview/sessions/${id}`, { method: "DELETE" });
    if (!json.success) return setError(json.error || "Không xóa được.");
    void refreshAccess();
  }

  function practiceAgain() {
    setReport(null);
    setReportSession(null);
    setView("setup");
    setTab("practice");
    void refreshAccess();
  }

  const input =
    "w-full rounded-xl border border-slate-300 bg-white px-3 py-2.5 text-sm text-slate-900 outline-none focus:border-violet-500 focus:ring-2 focus:ring-violet-200";
  const pill = (on: boolean) =>
    `rounded-full border px-4 py-2 text-sm font-bold transition ${
      on ? "border-violet-600 bg-violet-600 text-white" : "border-slate-300 bg-white text-slate-700 hover:border-violet-400"
    }`;

  const exhaustedGate = (
    <div className="rounded-3xl border border-amber-300 bg-amber-50 p-6 text-center">
      <p className="text-base font-bold leading-7 text-amber-900">{FREE_LIMIT_EXHAUSTED_MESSAGE}</p>
      <Link
        href="/membership"
        className="mt-4 inline-block rounded-2xl bg-violet-600 px-6 py-3 text-sm font-extrabold text-white hover:bg-violet-700"
      >
        NÂNG CẤP THÀNH VIÊN
      </Link>
    </div>
  );

  if (loading) {
    return <div className="rounded-3xl bg-white p-10 text-center text-sm text-slate-500 shadow-sm">Đang tải D-CAREER AI Interview...</div>;
  }

  if (!loggedIn) {
    return (
      <div className="rounded-3xl border border-slate-200 bg-white p-8 text-center shadow-sm">
        <h2 className="text-xl font-black text-slate-900">Đăng nhập để luyện phỏng vấn cùng AI</h2>
        <p className="mt-2 text-sm text-slate-600">Tài khoản Free được trải nghiệm miễn phí 1 lần.</p>
        <Link href="/candidate/login" className="mt-5 inline-block rounded-2xl bg-violet-600 px-6 py-3 text-sm font-extrabold text-white hover:bg-violet-700">
          Đăng nhập / Đăng ký
        </Link>
      </div>
    );
  }

  return (
    <div className="space-y-5">
      {badge && (
        <div className="flex flex-wrap items-center justify-center gap-3">
          <span className={`rounded-full px-4 py-1.5 text-xs font-extrabold ${badge.cls}`}>{badge.text}</span>
          {entitlement && !entitlement.isPaidActive && !entitlement.isStaff && (
            <Link href="/membership" className="text-xs font-bold text-violet-700 underline">
              Nâng cấp thành viên
            </Link>
          )}
        </div>
      )}

      {!dbReady && (
        <div className="rounded-2xl border border-amber-300 bg-amber-50 p-4 text-sm text-amber-900">
          Cơ sở dữ liệu chưa được cập nhật cho AI Interview. Quản trị viên cần chạy file{" "}
          <code>supabase/migrations/20261211_dcareer_ai_interview.sql</code> trên Supabase.
        </div>
      )}

      {view !== "room" && (
        <div className="flex justify-center gap-2">
          <button type="button" className={pill(tab === "practice")} onClick={() => { setTab("practice"); }}>
            🎙️ Phỏng vấn thử
          </button>
          <button type="button" className={pill(tab === "history")} onClick={() => { setTab("history"); void refreshAccess(); }}>
            📊 Lịch sử phỏng vấn
          </button>
        </div>
      )}

      {error && <div className="rounded-2xl border border-rose-200 bg-rose-50 p-3 text-sm font-semibold text-rose-700">{error}</div>}
      {busy && <div className="rounded-2xl bg-violet-50 p-3 text-center text-sm font-bold text-violet-700">⏳ {busy}</div>}

      {view === "room" && session && activeQuestion && (
        <InterviewRoomView
          session={session}
          activeQuestion={activeQuestion}
          completedPairs={pairs}
          submittingAnswer={submitting}
          finishingSession={finishing}
          error={roomError}
          onSubmitAnswer={submitAnswer}
          onAdvanceNext={advanceNext}
          onFinishInterview={finishInterview}
          pendingNextQuestion={pendingNext}
          latestEvaluation={latestEval}
          isLastQuestionAnswered={isLast}
        />
      )}

      {view === "report" && tab === "practice" && report && reportSession && (
        <InterviewReportView session={reportSession} report={report} transcript={transcript} onPracticeAgain={practiceAgain} />
      )}

      {tab === "history" && view !== "room" && (
        <div className="space-y-4">
          <SessionProgressTrendChart sessions={sessions.map((s) => ({ id: s.id, position: s.position, overall_score: s.status === "completed" ? s.overall_score : null, created_at: s.created_at }))} />
          {sessions.length === 0 ? (
            <div className="rounded-3xl border border-dashed border-slate-300 bg-white p-8 text-center text-sm text-slate-500">
              Bạn chưa có buổi phỏng vấn nào. Hãy bắt đầu buổi luyện tập đầu tiên!
            </div>
          ) : (
            sessions.map((s) => (
              <div key={s.id} className="flex flex-col gap-3 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm sm:flex-row sm:items-center sm:justify-between">
                <div>
                  <p className="font-extrabold text-slate-900">
                    {s.position} · {s.level}
                  </p>
                  <p className="text-xs text-slate-500">
                    {new Date(s.created_at).toLocaleString("vi-VN")} · {s.total_questions} câu · {s.language.toUpperCase()}
                  </p>
                  <p className="mt-1 text-xs font-bold">
                    {s.status === "completed"
                      ? `✅ Đã hoàn thành · ${s.overall_score ?? 0}/100`
                      : s.status === "in_progress"
                        ? `⏳ Đang dở dang (câu ${s.current_question_index}/${s.total_questions})`
                        : "⏹ Đã kết thúc sớm"}
                  </p>
                </div>
                <div className="flex gap-2">
                  {s.status === "completed" && (
                    <button type="button" onClick={() => void openReport(s.id)} className="rounded-xl bg-violet-600 px-4 py-2 text-xs font-extrabold text-white">
                      Xem báo cáo
                    </button>
                  )}
                  {s.status === "in_progress" && (
                    <button type="button" onClick={() => void resumeSession(s.id)} className="rounded-xl bg-emerald-600 px-4 py-2 text-xs font-extrabold text-white">
                      Tiếp tục
                    </button>
                  )}
                  <button type="button" onClick={() => void deleteSession(s.id)} className="rounded-xl border border-rose-300 px-4 py-2 text-xs font-extrabold text-rose-700">
                    Xóa
                  </button>
                </div>
              </div>
            ))
          )}
        </div>
      )}

      {view === "setup" && tab === "practice" && (
        blocked && dbReady ? (
          exhaustedGate
        ) : (
          <div className="space-y-6 rounded-3xl border border-slate-200 bg-white p-5 shadow-sm sm:p-7">
            <h2 className="text-xl font-black text-slate-900">Thiết lập buổi phỏng vấn</h2>

            <div>
              <label className="mb-2 block text-sm font-extrabold text-slate-800">A. Vị trí ứng tuyển</label>
              <select className={input} value={positionChoice} onChange={(e) => setPositionChoice(e.target.value)}>
                {PRESET_INTERVIEW_POSITIONS.map((p) => (
                  <option key={p} value={p}>{p}</option>
                ))}
                <option value={OTHER}>Các vị trí khác</option>
              </select>
              {positionChoice === OTHER && (
                <input className={`${input} mt-2`} placeholder="Nhập vị trí ứng tuyển của bạn" value={customPosition} maxLength={160} onChange={(e) => setCustomPosition(e.target.value)} />
              )}
            </div>

            <div>
              <label className="mb-2 block text-sm font-extrabold text-slate-800">B. Cấp bậc</label>
              <div className="flex flex-wrap gap-2">
                {INTERVIEW_LEVELS.map((l) => (
                  <button key={l} type="button" className={pill(level === l)} onClick={() => setLevel(l)}>{l}</button>
                ))}
              </div>
            </div>

            <div>
              <label className="mb-2 block text-sm font-extrabold text-slate-800">C. Ngôn ngữ phỏng vấn</label>
              <div className="flex flex-wrap gap-2">
                {INTERVIEW_LANGUAGES.map((l) => (
                  <button key={l.code} type="button" className={pill(language === l.code)} onClick={() => setLanguage(l.code)}>{l.label}</button>
                ))}
              </div>
            </div>

            <div>
              <label className="mb-2 block text-sm font-extrabold text-slate-800">D. Loại phỏng vấn</label>
              <div className="grid gap-2 sm:grid-cols-2">
                {INTERVIEW_TYPES.map((t) => (
                  <button
                    key={t.code}
                    type="button"
                    onClick={() => setInterviewType(t.code)}
                    className={`rounded-2xl border p-3 text-left ${interviewType === t.code ? "border-violet-600 bg-violet-50" : "border-slate-200 bg-white hover:border-violet-300"}`}
                  >
                    <p className="text-sm font-extrabold text-slate-900">{t.label}</p>
                    <p className="mt-1 text-xs text-slate-600">{t.description}</p>
                  </button>
                ))}
              </div>
            </div>

            <div>
              <label className="mb-2 block text-sm font-extrabold text-slate-800">E. Số lượng câu hỏi</label>
              <div className="flex flex-wrap gap-2">
                {QUESTION_COUNT_OPTIONS.map((n) => (
                  <button key={n} type="button" className={pill(totalQuestions === n)} onClick={() => setTotalQuestions(n)}>{n} câu</button>
                ))}
              </div>
            </div>

            <div className="space-y-4">
              <label className="block text-sm font-extrabold text-slate-800">F. Hồ sơ đầu vào</label>

              <div className="rounded-2xl border border-slate-200 p-4">
                <p className="mb-2 text-sm font-bold text-slate-700">CV của bạn (PDF / DOCX / TXT)</p>
                <input
                  type="file"
                  accept=".pdf,.docx,.txt"
                  className="text-sm"
                  onChange={(e) => {
                    const f = e.target.files?.[0];
                    if (f) void uploadDoc(f, "cv");
                    e.target.value = "";
                  }}
                />
                {cvFileName && <p className="mt-2 text-xs font-bold text-emerald-700">✓ Đã đọc: {cvFileName}</p>}
                {cvSummary && (
                  <textarea className={`${input} mt-2 h-28`} value={cvSummary} maxLength={8000} onChange={(e) => setCvSummary(e.target.value)} />
                )}
              </div>

              <div className="rounded-2xl border border-slate-200 p-4">
                <p className="mb-2 text-sm font-bold text-slate-700">Mô tả công việc (JD)</p>
                <div className="mb-3 flex flex-wrap gap-2">
                  <button type="button" className={pill(jdMode === "paste")} onClick={() => setJdMode("paste")}>Nhập trực tiếp</button>
                  <button type="button" className={pill(jdMode === "job")} onClick={() => setJdMode("job")}>Chọn JD trên hệ thống</button>
                  <button type="button" className={pill(jdMode === "upload")} onClick={() => setJdMode("upload")}>Tải tệp JD</button>
                </div>

                {jdMode === "job" && (
                  <select
                    className={`${input} mb-2`}
                    value={sourceJobId}
                    onChange={(e) => {
                      const job = jobs.find((j) => j.id === e.target.value);
                      setSourceJobId(e.target.value);
                      if (job) {
                        setJdText([job.title, job.description, job.requirements].filter(Boolean).join("\n\n"));
                        setPositionChoice(OTHER);
                        setCustomPosition(job.title);
                      }
                    }}
                  >
                    <option value="">-- Chọn vị trí đang tuyển --</option>
                    {jobs.map((j) => (
                      <option key={j.id} value={j.id}>{j.title}</option>
                    ))}
                  </select>
                )}

                {jdMode === "upload" && (
                  <input
                    type="file"
                    accept=".pdf,.docx,.txt"
                    className="mb-2 text-sm"
                    onChange={(e) => {
                      const f = e.target.files?.[0];
                      if (f) void uploadDoc(f, "jd");
                      e.target.value = "";
                    }}
                  />
                )}

                <textarea
                  className={`${input} h-32`}
                  placeholder="Dán nội dung JD tại đây (không bắt buộc nhưng giúp câu hỏi sát thực tế hơn)"
                  value={jdText}
                  maxLength={8000}
                  onChange={(e) => setJdText(e.target.value)}
                />
              </div>

              <label className="flex items-start gap-2 text-xs leading-5 text-slate-600">
                <input type="checkbox" className="mt-1" checked={consent} onChange={(e) => setConsent(e.target.checked)} />
                <span>
                  Tôi đồng ý cho D-CAREER AI xử lý và lưu nội dung CV/JD, câu trả lời của tôi cho mục đích phỏng vấn thử. Tôi có thể xóa dữ liệu bất cứ lúc nào. Xem{" "}
                  <Link href="/privacy-policy" className="font-bold text-violet-700 underline">Chính sách bảo mật</Link>.
                </span>
              </label>
            </div>

            <button
              type="button"
              disabled={!!busy || !dbReady}
              onClick={() => void startInterview()}
              className="w-full rounded-2xl bg-gradient-to-r from-violet-600 to-indigo-600 px-6 py-4 text-base font-black text-white shadow-lg hover:opacity-95 disabled:opacity-50"
            >
              BẮT ĐẦU PHỎNG VẤN AI
            </button>
            {entitlement && !entitlement.isPaidActive && !entitlement.isStaff && (
              <p className="text-center text-xs text-slate-500">
                Tài khoản Free được dùng đúng 1 lượt. Lượt chỉ bị tính khi phòng phỏng vấn được tạo thành công.
              </p>
            )}
          </div>
        )
      )}
    </div>
  );
}
