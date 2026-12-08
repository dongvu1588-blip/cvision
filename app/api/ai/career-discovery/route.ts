import { GoogleGenAI } from "@google/genai";
import { NextRequest, NextResponse } from "next/server";

type DimensionScore = {
  key: string;
  name: string;
  score: number;
  description: string;
  fields: string[];
};

function cleanText(value: unknown, max = 1200): string {
  return typeof value === "string" ? value.trim().slice(0, max) : "";
}

function cleanStringArray(value: unknown, maxItems = 8): string[] {
  if (!Array.isArray(value)) return [];
  return value
    .filter((item): item is string => typeof item === "string")
    .map((item) => item.trim().slice(0, 500))
    .filter(Boolean)
    .slice(0, maxItems);
}

function parseJson(raw: string): unknown {
  const cleaned = raw.trim().replace(/^```(?:json)?\s*/i, "").replace(/\s*```$/i, "");
  try {
    return JSON.parse(cleaned);
  } catch {
    const start = cleaned.indexOf("{");
    const end = cleaned.lastIndexOf("}");
    if (start < 0 || end <= start) throw new Error("AI không trả về JSON hợp lệ.");
    return JSON.parse(cleaned.slice(start, end + 1));
  }
}

function normalizeReport(value: unknown) {
  if (!value || typeof value !== "object" || Array.isArray(value)) {
    throw new Error("Cấu trúc báo cáo AI không hợp lệ.");
  }
  const item = value as Record<string, unknown>;
  const suitableFields = Array.isArray(item.suitableFields)
    ? item.suitableFields.slice(0, 6).map((entry) => {
        const row = (entry && typeof entry === "object" ? entry : {}) as Record<string, unknown>;
        return { name: cleanText(row.name, 160), reason: cleanText(row.reason, 700) };
      }).filter((row) => row.name && row.reason)
    : [];
  const careerIdeas = Array.isArray(item.careerIdeas)
    ? item.careerIdeas.slice(0, 6).map((entry) => {
        const row = (entry && typeof entry === "object" ? entry : {}) as Record<string, unknown>;
        return { title: cleanText(row.title, 160), reason: cleanText(row.reason, 700) };
      }).filter((row) => row.title && row.reason)
    : [];
  const roadmap = Array.isArray(item.roadmap)
    ? item.roadmap.slice(0, 4).map((entry) => {
        const row = (entry && typeof entry === "object" ? entry : {}) as Record<string, unknown>;
        return { stage: cleanText(row.stage, 120), actions: cleanStringArray(row.actions, 5) };
      }).filter((row) => row.stage && row.actions.length)
    : [];

  const report = {
    profileSummary: cleanText(item.profileSummary, 1800),
    strengths: cleanStringArray(item.strengths, 6),
    suitableFields,
    careerIdeas,
    developmentAreas: cleanStringArray(item.developmentAreas, 6),
    roadmap,
    note: cleanText(item.note, 800) || "Kết quả chỉ mang tính tham khảo và cần được đối chiếu với trải nghiệm thực tế.",
  };

  if (!report.profileSummary || report.strengths.length === 0 || suitableFields.length === 0 || roadmap.length === 0) {
    throw new Error("Báo cáo AI còn thiếu nội dung bắt buộc. Vui lòng thử lại.");
  }
  return report;
}

export async function POST(request: NextRequest) {
  try {
    const apiKey = process.env.GEMINI_API_KEY;
    if (!apiKey) {
      return NextResponse.json(
        { success: false, error: "Máy chủ chưa cấu hình GEMINI_API_KEY." },
        { status: 500 }
      );
    }

    const body = await request.json();
    const name = cleanText(body?.name, 80);
    const education = cleanText(body?.education, 60);
    const goal = cleanText(body?.goal, 160);
    const scores = body?.scores as Record<string, unknown> | undefined;
    const topDimensions = body?.topDimensions as DimensionScore[] | undefined;
    const answers = body?.answers;

    if (!scores || !topDimensions || !Array.isArray(topDimensions) || topDimensions.length < 3 ||
        !Array.isArray(answers) || answers.length !== 12) {
      return NextResponse.json(
        { success: false, error: "Dữ liệu bài kiểm tra chưa đầy đủ. Vui lòng làm lại bài kiểm tra." },
        { status: 400 }
      );
    }

    const validScores = Object.entries(scores).every(([, score]) =>
      typeof score === "number" && Number.isFinite(score) && score >= 0 && score <= 100
    );
    const validAnswers = answers.every((answer: any) =>
      answer && typeof answer.question === "string" &&
      Number.isInteger(answer.score) && answer.score >= 1 && answer.score <= 5
    );
    if (!validScores || !validAnswers) {
      return NextResponse.json(
        { success: false, error: "Dữ liệu câu trả lời không hợp lệ." },
        { status: 400 }
      );
    }

    const safeTop: DimensionScore[] = topDimensions.slice(0, 3).map((item) => ({
      key: cleanText(item?.key, 30),
      name: cleanText(item?.name, 100),
      score: Math.max(0, Math.min(100, Number(item?.score) || 0)),
      description: cleanText(item?.description, 700),
      fields: Array.isArray(item?.fields) ? item.fields.filter((x) => typeof x === "string").slice(0, 8) : [],
    }));

    const prompt = `
Bạn là chuyên gia hướng nghiệp cho học sinh THCS, THPT, sinh viên và người mới đi làm tại Việt Nam.
Hãy tạo báo cáo định hướng nghề nghiệp bằng tiếng Việt, dễ hiểu, thực tế, khích lệ nhưng không tâng bốc.
Đây là kết quả tự đánh giá theo 6 nhóm xu hướng RIASEC, KHÔNG phải bài kiểm tra tâm lý chuẩn hóa hay đo năng lực.
Không kết luận người dùng chắc chắn phù hợp/không phù hợp với một nghề. Không chẩn đoán tính cách.
Không bịa điểm chuẩn, trường đại học, học phí, mức lương, nhu cầu tuyển dụng hoặc yêu cầu tuyển sinh.
Chỉ đề xuất nhóm ngành và nghề để người dùng tìm hiểu, nêu rõ cần kiểm chứng chương trình đào tạo và điều kiện thực tế.
Dựa trên điểm số và câu trả lời, giải thích rõ vì sao đề xuất đó phù hợp với xu hướng thể hiện trong dữ liệu.
Nếu điểm các nhóm gần nhau, nói rằng người dùng có nhiều xu hướng kết hợp.
Tạo lộ trình theo giai đoạn phù hợp với cấp học hiện tại; không mặc định người dùng đã có CV hay kinh nghiệm.

Thông tin:
Tên gọi: ${name || "Không cung cấp"}
Giai đoạn: ${education || "Không cung cấp"}
Mục tiêu: ${goal || "Khám phá nghề nghiệp"}
Điểm 6 nhóm (0-100): ${JSON.stringify(scores)}
3 nhóm nổi bật: ${JSON.stringify(safeTop)}
Câu trả lời: ${JSON.stringify(answers)}

Chỉ trả JSON hợp lệ theo cấu trúc:
{
 "profileSummary": "Tóm tắt chân dung xu hướng 3-5 câu",
 "strengths": ["3-6 thế mạnh có thể phát triển, tránh khẳng định tuyệt đối"],
 "suitableFields": [{"name":"Tên nhóm ngành","reason":"Lý do gắn với điểm số/câu trả lời"}],
 "careerIdeas": [{"title":"Tên nghề/vai trò","reason":"Lý do và điều người dùng cần tìm hiểu thêm"}],
 "developmentAreas": ["3-6 kỹ năng/kiến thức nên bồi dưỡng"],
 "roadmap": [{"stage":"Giai đoạn","actions":["hành động cụ thể"]}],
 "note": "Lưu ý cá nhân hóa và kiểm chứng thông tin"
}
Yêu cầu số lượng: suitableFields 4-6; careerIdeas 4-6; roadmap 3 giai đoạn; mỗi giai đoạn 2-4 hành động.
`;
    const ai = new GoogleGenAI({ apiKey });
    const model = process.env.CAREER_DISCOVERY_MODEL || process.env.GEMINI_MODEL || "gemini-3.5-flash-lite";
    const response = await ai.models.generateContent({
      model,
      contents: prompt,
      config: {
        temperature: 0.35,
        responseMimeType: "application/json",
      },
    });

    if (!response.text) throw new Error("AI chưa trả về nội dung báo cáo.");
    const report = normalizeReport(parseJson(response.text));
    return NextResponse.json({ success: true, report });
  } catch (error) {
    const err = error as {
      message?: string;
      status?: number;
      statusText?: string;
      error?: unknown;
      response?: {
        status?: number;
        statusText?: string;
        data?: unknown;
      };
    };

    // Ghi log chi tiết ở phía máy chủ để xác định đúng lỗi từ Gemini.
    // Không trả API key hoặc dữ liệu nhạy cảm về trình duyệt.
    console.error("[D-CAREER] Career Discovery AI error:", {
      message: err?.message || "Lỗi không xác định.",
      status: err?.status ?? err?.response?.status,
      statusText: err?.statusText ?? err?.response?.statusText,
      details: err?.error ?? err?.response?.data,
    });

    const message = err?.message || "Lỗi không xác định.";
    const status = err?.status ?? err?.response?.status;
    const overloaded =
      status === 429 ||
      status === 503 ||
      /429|503|UNAVAILABLE|RESOURCE_EXHAUSTED|overloaded|high demand|quota/i.test(message);

    return NextResponse.json(
      {
        success: false,
        error: overloaded
          ? "AI đang bận hoặc đã chạm giới hạn yêu cầu. Bạn hãy đợi một chút rồi thử lại."
          : "Chưa thể tạo báo cáo AI lúc này. Vui lòng thử lại sau.",
      },
      { status: overloaded ? 503 : 500 }
    );
  }
}
