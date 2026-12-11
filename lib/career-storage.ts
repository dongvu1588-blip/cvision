export type SavedJobItem = {
  id: string;
  title: string;
  company: string;
  location: string;
  salary: string;
  savedAt: string;
};

export type AppliedJobItem = {
  jobId: string;
  title: string;
  company: string;
  location: string;
  appliedAt: string;
  cvName?: string | null;
};

export type SavedRiasecHistory = {
  completedAt: string;
  education: string;
  goal: string;
  topThree: { key: string; name: string; short: string; score: number }[];
  profileSummary?: string;
};

export type SavedMentorHistory = {
  analyzedAt: string;
  targetRole: string;
  readinessScore: number;
  profileSummary: string;
  suggestedRoles: string[];
};

export type SavedCvAnalysisHistory = {
  analyzedAt: string;
  fileName: string;
  fullName: string | null;
  latestPosition: string | null;
  skills: string[];
  matchedJobsCount: number;
};

export type CandidateCareerExtras = {
  education: string;
  skills: string;
  targetRole: string;
  preferredLocation: string;
  careerGoal: string;
  openToWork: boolean;
};

const KEYS = {
  savedJobs: "dcareer_saved_jobs_v1",
  appliedJobs: "dcareer_applied_jobs_v1",
  riasec: "dcareer_riasec_latest_v1",
  mentor: "dcareer_mentor_latest_v1",
  cvAnalysis: "dcareer_cv_analysis_latest_v1",
  careerExtras: "dcareer_candidate_extras_v1",
};

function readStorage<T>(key: string, fallback: T): T {
  if (typeof window === "undefined") return fallback;
  try {
    const raw = window.localStorage.getItem(key);
    if (!raw) return fallback;
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

function writeStorage<T>(key: string, value: T) {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(key, JSON.stringify(value));
  } catch {
    // Ignore storage quota errors
  }
}

export function getSavedJobs(): SavedJobItem[] {
  const list = readStorage<SavedJobItem[]>(KEYS.savedJobs, []);
  return Array.isArray(list) ? list : [];
}

export function toggleSavedJob(item: Omit<SavedJobItem, "savedAt">): {
  saved: boolean;
  items: SavedJobItem[];
} {
  const current = getSavedJobs();
  const exists = current.some((job) => job.id === item.id);
  const next = exists
    ? current.filter((job) => job.id !== item.id)
    : [
        {
          ...item,
          savedAt: new Date().toISOString(),
        },
        ...current,
      ].slice(0, 50);

  writeStorage(KEYS.savedJobs, next);
  return { saved: !exists, items: next };
}

export function getAppliedJobs(): AppliedJobItem[] {
  const list = readStorage<AppliedJobItem[]>(KEYS.appliedJobs, []);
  return Array.isArray(list) ? list : [];
}

export function recordAppliedJob(
  item: Omit<AppliedJobItem, "appliedAt">
): AppliedJobItem[] {
  const current = getAppliedJobs().filter((row) => row.jobId !== item.jobId);
  const next: AppliedJobItem[] = [
    {
      ...item,
      appliedAt: new Date().toISOString(),
    },
    ...current,
  ].slice(0, 50);
  writeStorage(KEYS.appliedJobs, next);
  return next;
}

export function getLatestRiasecHistory(): SavedRiasecHistory | null {
  return readStorage<SavedRiasecHistory | null>(KEYS.riasec, null);
}

export function saveLatestRiasecHistory(data: SavedRiasecHistory) {
  writeStorage(KEYS.riasec, data);
}

export function getLatestMentorHistory(): SavedMentorHistory | null {
  return readStorage<SavedMentorHistory | null>(KEYS.mentor, null);
}

export function saveLatestMentorHistory(data: SavedMentorHistory) {
  writeStorage(KEYS.mentor, data);
}

export function getLatestCvAnalysisHistory(): SavedCvAnalysisHistory | null {
  return readStorage<SavedCvAnalysisHistory | null>(KEYS.cvAnalysis, null);
}

export function saveLatestCvAnalysisHistory(data: SavedCvAnalysisHistory) {
  writeStorage(KEYS.cvAnalysis, data);
}

export function getCandidateCareerExtras(
  userId?: string | null
): CandidateCareerExtras {
  const key = userId ? `${KEYS.careerExtras}:${userId}` : KEYS.careerExtras;
  return readStorage<CandidateCareerExtras>(key, {
    education: "",
    skills: "",
    targetRole: "",
    preferredLocation: "",
    careerGoal: "",
    openToWork: true,
  });
}

export function saveCandidateCareerExtras(
  extras: CandidateCareerExtras,
  userId?: string | null
) {
  const key = userId ? `${KEYS.careerExtras}:${userId}` : KEYS.careerExtras;
  writeStorage(key, extras);
}
