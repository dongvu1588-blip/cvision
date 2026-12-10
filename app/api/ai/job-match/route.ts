
import { NextRequest, NextResponse } from "next/server";
import { generateJobMatchJson } from "@/lib/ai-provider";
import {
  consumeAiQuota,
  attachVisitorCookie,
} from "@/lib/membership-quota";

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

type Job = {
  id: string;
  title?: string;
  position?: string;
  job_title?: string;
  description?: string;
  requirements?: string;
  salary?: string;
  location?: string;
  province?: string;
  experience?: string;
  education?: string;
  languages?: string;
  skills?: string;
  status?: string;
  [key: string]: unknown;
};

type Recommendation = {
  job_id: string;
  match_score: number;
  reasons: string[];
  missing_skills: string[];
  recommendation: string;
};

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
      throw new Error("AI không trả về JSON hợp lệ.");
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

function normalizeRecommendation(
  item: Record<string, unknown>,
  validJobIds: Set<string>
): Recommendation | null {
  const jobId =
    typeof item.job_id === "string"
      ? item.job_id
      : "";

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
  visitorCookie?: string
) {
  const response = NextResponse.json(
    {
      success: false,
      error: message,
    },
    { status }
  );

  return attachVisitorCookie(response, visitorCookie);
}

export async function POST(request: NextRequest) {
  let visitorCookie: string | undefined;

  try {
    const body = await request.json();

    const candidate = body?.candidate as Candidate;
    const rawJobs = body?.jobs;

    if (
      !candidate ||
      typeof candidate !== "object" ||
      Array.isArray(candidate)
    ) {
      return errorResponse(
        "Thông tin ứng viên không hợp lệ.",
        400
      );
    }

    if (!Array.isArray(rawJobs)) {
      return errorResponse(
        "Danh sách việc làm không hợp lệ.",
        400
      );
    }

    const jobs = rawJobs.filter(
      (job: unknown): job is Job =>
        Boolean(
          job &&
          typeof job === "object" &&
          !Array.isArray(job) &&
          typeof (job as Job).id === "string" &&
          (job as Job).id.trim()
        )
    );

    if (jobs.length === 0) {
      return errorResponse(
        "Hiện chưa có tin tuyển dụng hợp lệ để đối chiếu.",
        400
      );
    }

    // Chỉ đối chiếu với những công việc đang tuyển.
    // Client đã lọc status = "Đang tuyển" từ Supabase; nếu job không gửi kèm
    // status thì vẫn chấp nhận. Chuẩn hoá Unicode (NFC) để tránh lệch dấu.
    const activeJobs = jobs.filter((job) => {
      if (typeof job.status !== "string" || !job.status.trim()) {
        return true;
      }

      return (
        job.status.normalize("NFC").trim().toLowerCase() ===
        "đang tuyển".normalize("NFC")
      );
    });

    if (activeJobs.length === 0) {
      return errorResponse(
        "Hiện chưa có tin tuyển dụng đang tuyển để đối chiếu.",
        400
      );
    }

    // Kiểm tra và trừ lượt đề xuất việc làm.
    const quotaAccess = await consumeAiQuota(
      request,
      "job_match"
    );

    if (!quotaAccess.success) {
      return errorResponse(
        quotaAccess.error || "Không thể kiểm tra hạn mức AI.",
        quotaAccess.status
      );
    }

    visitorCookie = quotaAccess.visitorCookie;

    if (!quotaAccess.quota?.allowed) {
      const response = NextResponse.json(
        {
          success: false,
          error:
            "Bạn đã sử dụng hết lượt đề xuất việc làm trong tháng.",
          quota: quotaAccess.quota,
        },
        { status: 429 }
      );

      return attachVisitorCookie(response, visitorCookie);
    }

    const prompt = `
Bạn là chuyên gia tuyển dụng và tư vấn nghề nghiệp của nền tảng D-CAREER.

NHIỆM VỤ:
Phân tích hồ sơ ứng viên và so sánh với danh sách công việc đang tuyển.
Đưa ra những công việc phù hợp nhất với ứng viên.

THÔNG TIN ỨNG VIÊN:
${JSON.stringify(candidate, null, 2)}

DANH SÁCH CÔNG VIỆC ĐANG TUYỂN:
${JSON.stringify(activeJobs, null, 2)}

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

    if (
      !parsed ||
      typeof parsed !== "object" ||
      Array.isArray(parsed)
    ) {
      throw new Error("Dữ liệu AI trả về không hợp lệ.");
    }

    const aiData = parsed as Record<string, unknown>;

    const validJobIds = new Set(
      activeJobs.map((job) => job.id)
    );

    const rawRecommendations = Array.isArray(
      aiData.recommendations
    )
      ? aiData.recommendations
      : [];

    const recommendations = rawRecommendations
      .filter(
        (item): item is Record<string, unknown> =>
          Boolean(
            item &&
            typeof item === "object" &&
            !Array.isArray(item)
          )
      )
      .map((item) =>
        normalizeRecommendation(item, validJobIds)
      )
      .filter(
        (item): item is Recommendation => item !== null
      )
      .sort(
        (a, b) => b.match_score - a.match_score
      )
      .slice(0, 5);

    const summary =
      typeof aiData.summary === "string"
        ? aiData.summary.trim()
        : "AI đã hoàn thành việc đối chiếu hồ sơ với các vị trí đang tuyển.";

    console.log("[D-CAREER] Job matching completed:", {
      provider: result.provider,
      candidate: candidate.full_name || "Unknown",
      jobsCompared: activeJobs.length,
      recommendations: recommendations.length,
    });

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

    const message =
      error instanceof Error
        ? error.message
        : String(error);

    if (message === "OPENAI_FALLBACK_NOT_CONFIGURED") {
      return errorResponse(
        "Gemini đang gặp sự cố nhưng chưa cấu hình OPENAI_API_KEY.",
        503,
        visitorCookie
      );
    }

    if (message === "AI_PROVIDER_KEYS_MISSING") {
      return errorResponse(
        "Chưa cấu hình API Key cho các nhà cung cấp AI.",
        500,
        visitorCookie
      );
    }

    if (message === "ALL_AI_PROVIDERS_FAILED") {
      return errorResponse(
        "Các nhà cung cấp AI hiện không thể xử lý yêu cầu. Vui lòng thử lại sau.",
        503,
        visitorCookie
      );
    }

    return errorResponse(
      `Không thể đề xuất việc làm: ${message}`,
      500,
      visitorCookie
    );
  }
}
