import { NextRequest, NextResponse } from "next/server";
import { generateJobMatchJson, getFriendlyAiError } from "@/lib/ai-provider";
import { cleanJobString } from "@/lib/job-utils";
import {
  consumeAiQuota,
  attachVisitorCookie,
  QuotaResult,
} from "@/lib/membership-quota";
import { checkRateLimit } from "@/lib/rate-limit";
import { getServiceSupabase } from "@/lib/server-auth";

type Candidate = {
  full_name?: string | null;
  birth_year?: number | null;
  phone?: string | null;
  email?: string | null;
  address?: string | null;
  province?: string | null;
  education?: string | null;
  languages?: string[];
  skills?: string[];
  experience?: string | null;
  latest_position?: string | null;
  latest_company?: string | null;
};

type CompactJob = {
  id: string;
  title: string;
  company: string;
  location: string;
  salary: string;
  description: string;
  requirements: string;
};

type Recommendation = {
  job_id: string;
  match_score: number;
  reasons: string[];
  missing_skills: string[];
  recommendation: string;
};

const MAX_JOBS_FOR_PROMPT = 35;

function parseJson(raw: string): unknown {
  const cleaned = raw
    .trim()
    .replace(/^```(?:json)?\s*/i, "")
    .replace(/\s*```$/i, "")
    .trim();

  try {
    return JSON.parse(cleaned);
  } catch {
    const start = cleaned.indexOf("{");
    const end = cleaned.lastIndexOf("}");

    if (start < 0 || end <= start) {
      throw new Error("AI_RESPONSE_INVALID_JSON");
    }

    return JSON.parse(cleaned.slice(start, end + 1));
  }
}

function toStringArray(value: unknown): string[] {
  if (Array.isArray(value)) {
    return value
      .filter((item) => typeof item === "string")
      .map((item) => item.trim())
      .filter(Boolean);
  }

  if (typeof value === "string" && value.trim()) {
    return [value.trim()];
  }

  return [];
}

function selectRelevantJobsForCandidate(
  candidate: Candidate,
  jobs: CompactJob[]
): CompactJob[] {
  if (jobs.length <= MAX_JOBS_FOR_PROMPT) return jobs;

  const tokens = [
    candidate.latest_position,
    candidate.education,
    candidate.province,
    candidate.address,
    ...(Array.isArray(candidate.skills) ? candidate.skills : []),
    ...(Array.isArray(candidate.languages) ? candidate.languages : []),
  ]
    .filter(Boolean)
    .join(" ")
    .toLocaleLowerCase("vi")
    .split(/[\s,;/|().-]+/)
    .filter((token) => token.length >= 2)
    .slice(0, 40);

  if (tokens.length === 0) {
    return jobs.slice(0, MAX_JOBS_FOR_PROMPT);
  }

  const scored = jobs.map((job, idx) => {
    const haystack =
      `${job.title} ${job.location} ${job.requirements} ${job.description}`.toLocaleLowerCase(
        "vi"
      );
    let score = 0;
    for (const token of tokens) {
      if (job.title.toLocaleLowerCase("vi").includes(token)) score += 3;
      else if (haystack.includes(token)) score += 1;
    }
    return { job, score, idx };
  });

  scored.sort((a, b) => b.score - a.score || a.idx - b.idx);
  return scored.slice(0, MAX_JOBS_FOR_PROMPT).map((entry) => entry.job);
}

function normalizeRecommendation(
  item: Record<string, unknown>,
  validJobIds: Set<string>
): Recommendation | null {
  const jobId = typeof item.job_id === "string" ? item.job_id : "";

  if (!jobId || !validJobIds.has(jobId)) {
    return null;
  }

  const rawScore = Number(item.match_score);
  const score = Number.isFinite(rawScore)
    ? Math.max(0, Math.min(100, Math.round(rawScore)))
    : 0;

  return {
    job_id: jobId,
    match_score: score,
    reasons: toStringArray(item.reasons),
    missing_skills: toStringArray(item.missing_skills),
    recommendation:
      typeof item.recommendation === "string"
        ? item.recommendation.trim()
        : "",
  };
}

function errorResponse(
  message: string,
  status: number,
  visitorCookie?: string,
  quota?: QuotaResult
) {
  const response = NextResponse.json(
    {
      success: false,
      error: message,
      ...(quota ? { quota } : {}),
    },
    { status }
  );

  return attachVisitorCookie(response, visitorCookie);
}

export async function POST(request: NextRequest) {
  let visitorCookie: string | undefined;
  let latestQuota: QuotaResult | undefined;

  try {
    const rate = checkRateLimit(request, "ai-job-match", 12, 60_000);
    if (!rate.allowed) {
      return errorResponse(
        `Hệ thống đang xử lý nhiều yêu cầu đối chiếu việc làm. Vui lòng đợi ${rate.retryAfterSeconds} giây rồi thử lại.`,
        429
      );
    }

    const body = await request.json();
    const candidate = body?.candidate as Candidate;

    if (
      !candidate ||
      typeof candidate !== "object" ||
      Array.isArray(candidate)
    ) {
      return errorResponse("Thông tin ứng viên không hợp lệ.", 400);
    }

    // Truy vấn danh sách việc làm đang tuyển trực tiếp từ máy chủ để bảo mật và tối ưu dung lượng token.
    const supabase = getServiceSupabase();
    const { data: serverJobs, error: jobsError } = await supabase
      .from("jobs")
      .select(
        "id, title, location, salary, description, requirements, status, companies(name)"
      )
      .eq("status", "Đang tuyển")
      .order("created_at", { ascending: false })
      .limit(250);

    if (jobsError) {
      console.error("[D-CAREER] Job match DB query error:", jobsError);
      return errorResponse(
        "Không thể tải danh sách việc làm để đối chiếu. Vui lòng thử lại sau.",
        503
      );
    }

    const activeJobs: CompactJob[] = (serverJobs || []).map((row) => {
      const companyObj = row.companies as unknown as
        | { name?: string }
        | { name?: string }[]
        | null;
      const companyName = Array.isArray(companyObj)
        ? companyObj[0]?.name
        : companyObj?.name;

      return {
        id: String(row.id),
        title: cleanJobString(row.title).slice(0, 220),
        company: cleanJobString(companyName).slice(0, 180) || "Doanh nghiệp",
        location: cleanJobString(row.location).slice(0, 180) || "Thỏa thuận",
        salary: cleanJobString(row.salary).slice(0, 120) || "Thỏa thuận",
        description: cleanJobString(row.description).slice(0, 850),
        requirements: cleanJobString(row.requirements).slice(0, 850),
      };
    });

    if (activeJobs.length === 0) {
      return errorResponse(
        "Hiện chưa có tin tuyển dụng đang tuyển để đối chiếu.",
        400
      );
    }

    const candidateJobsPool = selectRelevantJobsForCandidate(
      candidate,
      activeJobs
    );

    const quotaAccess = await consumeAiQuota(request, "job_match");

    if (!quotaAccess.success) {
      return errorResponse(
        quotaAccess.error || "Không thể kiểm tra hạn mức AI.",
        quotaAccess.status
      );
    }

    visitorCookie = quotaAccess.visitorCookie;
    latestQuota = quotaAccess.quota;

    if (!quotaAccess.quota?.allowed) {
      const response = NextResponse.json(
        {
          success: false,
          error: "Bạn đã sử dụng hết lượt đề xuất việc làm trong tháng.",
          quota: quotaAccess.quota,
        },
        { status: 429 }
      );

      return attachVisitorCookie(response, visitorCookie);
    }

    const safeCandidate = {
      full_name: String(candidate.full_name || "").slice(0, 200) || null,
      birth_year: candidate.birth_year ?? null,
      province: String(candidate.province || "").slice(0, 150) || null,
      address: String(candidate.address || "").slice(0, 250) || null,
      education: String(candidate.education || "").slice(0, 600) || null,
      languages: Array.isArray(candidate.languages)
        ? candidate.languages.slice(0, 10)
        : [],
      skills: Array.isArray(candidate.skills)
        ? candidate.skills.slice(0, 30)
        : [],
      experience: String(candidate.experience || "").slice(0, 3500) || null,
      latest_position:
        String(candidate.latest_position || "").slice(0, 250) || null,
      latest_company:
        String(candidate.latest_company || "").slice(0, 250) || null,
    };

    const prompt = `
Bạn là chuyên gia tuyển dụng và tư vấn nghề nghiệp của nền tảng D-CAREER.

NHIỆM VỤ:
Phân tích hồ sơ ứng viên và so sánh với danh sách công việc đang tuyển.
Đưa ra những công việc phù hợp nhất với ứng viên.

THÔNG TIN ỨNG VIÊN:
${JSON.stringify(safeCandidate, null, 2)}

DANH SÁCH CÔNG VIỆC ĐANG TUYỂN:
${JSON.stringify(candidateJobsPool, null, 2)}

NGUYÊN TẮC ĐÁNH GIÁ:
1. Đánh giá dựa trên kỹ năng, kinh nghiệm, học vấn, vị trí và ngoại ngữ.
2. Ưu tiên công việc có yêu cầu gần với năng lực thực tế của ứng viên.
3. Không tự bịa thông tin ứng viên hoặc yêu cầu tuyển dụng.
4. Không đề xuất công việc không có trong danh sách được cung cấp.
5. Chỉ sử dụng job_id có trong danh sách công việc.
6. Điểm phù hợp từ 0 đến 100.
7. reasons phải nêu lý do phù hợp cụ thể.
8. missing_skills nêu những kỹ năng ứng viên còn thiếu so với công việc.
9. recommendation đưa ra lời khuyên ngắn gọn, thực tế.
10. Sắp xếp công việc theo điểm phù hợp giảm dần.
11. Tối đa 5 công việc phù hợp nhất.
12. Tất cả nội dung trả lời bằng tiếng Việt.

ĐỊNH DẠNG KẾT QUẢ:
Chỉ trả về JSON hợp lệ theo cấu trúc:

{
  "summary": "Nhận xét tổng quan về mức độ phù hợp của ứng viên",
  "recommendations": [
    {
      "job_id": "ID công việc trong danh sách",
      "match_score": 85,
      "reasons": [
        "Lý do phù hợp thứ nhất",
        "Lý do phù hợp thứ hai"
      ],
      "missing_skills": [
        "Kỹ năng còn thiếu"
      ],
      "recommendation": "Lời khuyên dành cho ứng viên"
    }
  ]
}

Không sử dụng Markdown.
Không giải thích bên ngoài JSON.
`;

    const result = await generateJobMatchJson(prompt);
    const parsed = parseJson(result.text);

    if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) {
      throw new Error("AI_RESPONSE_INVALID_JSON");
    }

    const aiData = parsed as Record<string, unknown>;
    const validJobIds = new Set(activeJobs.map((job) => job.id));

    const rawRecommendations = Array.isArray(aiData.recommendations)
      ? aiData.recommendations
      : [];

    const recommendations = rawRecommendations
      .filter(
        (item): item is Record<string, unknown> =>
          Boolean(item && typeof item === "object" && !Array.isArray(item))
      )
      .map((item) => normalizeRecommendation(item, validJobIds))
      .filter((item): item is Recommendation => item !== null)
      .sort((a, b) => b.match_score - a.match_score)
      .slice(0, 5);

    const summary =
      typeof aiData.summary === "string"
        ? aiData.summary.trim()
        : "AI đã hoàn thành việc đối chiếu hồ sơ với các vị trí đang tuyển.";

    const response = NextResponse.json({
      success: true,
      provider: result.provider,
      result: {
        summary,
        recommendations,
      },
      quota: quotaAccess.quota,
    });

    return attachVisitorCookie(response, visitorCookie);
  } catch (error) {
    console.error("[D-CAREER] Job match error:", error);

    const friendly = getFriendlyAiError(
      error,
      "Hệ thống AI hiện chưa thể đối chiếu việc làm. Bạn vui lòng thử lại sau ít phút."
    );

    return errorResponse(
      friendly.message,
      friendly.status,
      visitorCookie,
      latestQuota
    );
  }
}
