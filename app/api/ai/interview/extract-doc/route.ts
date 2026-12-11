import { NextRequest, NextResponse } from "next/server";
import mammoth from "mammoth";
import { generateAiText, getFriendlyAiError } from "@/lib/ai-provider";
import { checkRateLimit } from "@/lib/rate-limit";
import { verifyBearerUser } from "@/lib/server-auth";

const MAX_DOC_SIZE = 10 * 1024 * 1024;

function getExtension(fileName: string): string {
  return fileName.split(".").pop()?.toLowerCase() || "";
}

export async function POST(request: NextRequest) {
  try {
    const rate = checkRateLimit(request, "ai-interview-doc", 10, 60_000);
    if (!rate.allowed) {
      return NextResponse.json(
        {
          success: false,
          error: `Bạn tải tài liệu hơi nhanh. Vui lòng đợi ${rate.retryAfterSeconds} giây rồi thử lại.`,
        },
        { status: 429 }
      );
    }

    const auth = await verifyBearerUser(request);
    if (!auth.authenticated) {
      return NextResponse.json(
        { success: false, error: auth.error },
        { status: auth.status }
      );
    }

    const formData = await request.formData();
    const file = formData.get("file");
    const docKind = String(formData.get("kind") || "cv").toLowerCase();
    const consent = formData.get("consent");

    if (consent !== "true") {
      return NextResponse.json(
        {
          success: false,
          error:
            "Vui lòng xác nhận đồng ý để D-CAREER AI xử lý nội dung tài liệu phục vụ buổi phỏng vấn.",
        },
        { status: 400 }
      );
    }

    if (!(file instanceof File)) {
      return NextResponse.json(
        { success: false, error: "Vui lòng chọn tệp tài liệu hợp lệ." },
        { status: 400 }
      );
    }

    if (file.size <= 0 || file.size > MAX_DOC_SIZE) {
      return NextResponse.json(
        {
          success: false,
          error: "Tệp phải lớn hơn 0 và không vượt quá 10 MB.",
        },
        { status: 400 }
      );
    }

    const ext = getExtension(file.name);
    if (!["pdf", "docx", "txt"].includes(ext)) {
      return NextResponse.json(
        {
          success: false,
          error: "Chỉ hỗ trợ định dạng PDF, DOCX hoặc TXT.",
        },
        { status: 400 }
      );
    }

    const bytes = Buffer.from(await file.arrayBuffer());

    if (ext === "txt") {
      const text = new TextDecoder("utf-8").decode(bytes).trim().slice(0, 8000);
      if (!text) {
        return NextResponse.json(
          { success: false, error: "Tệp văn bản đang trống." },
          { status: 400 }
        );
      }
      return NextResponse.json({
        success: true,
        fileName: file.name,
        extractedText: text,
      });
    }

    if (ext === "docx") {
      if (
        bytes.length < 4 ||
        !(
          bytes[0] === 0x50 &&
          bytes[1] === 0x4b &&
          bytes[2] === 0x03 &&
          bytes[3] === 0x04
        )
      ) {
        return NextResponse.json(
          { success: false, error: "Nội dung tệp không đúng định dạng DOCX." },
          { status: 400 }
        );
      }
      const result = await mammoth.extractRawText({ buffer: bytes });
      const text = result.value.trim().slice(0, 8000);
      if (!text) {
        return NextResponse.json(
          { success: false, error: "Không tìm thấy nội dung văn bản trong DOCX." },
          { status: 400 }
        );
      }
      return NextResponse.json({
        success: true,
        fileName: file.name,
        extractedText: text,
      });
    }

    // Định dạng PDF: kiểm tra chữ ký %PDF- và dùng AI trích xuất tóm tắt chuẩn xác
    if (
      bytes.length < 5 ||
      bytes.subarray(0, 5).toString("ascii") !== "%PDF-"
    ) {
      return NextResponse.json(
        { success: false, error: "Nội dung tệp không phải PDF hợp lệ." },
        { status: 400 }
      );
    }

    const prompt =
      docKind === "jd"
        ? `Hãy đọc file PDF Mô tả công việc (JD) này và trích xuất đầy đủ, trung thực nội dung chính (Vị trí, Trách nhiệm công việc, Yêu cầu chuyên môn/kỹ năng/ngoại ngữ). Không bịa thêm thông tin. Trả về JSON: {"summary": "nội dung JD đã trích xuất"}`
        : `Hãy đọc file PDF CV ứng viên này và trích xuất trung thực hồ sơ chuyên môn (Vị trí/Mục tiêu, Học vấn, Kinh nghiệm làm việc, Dự án, Kỹ năng chuyên môn, Ngoại ngữ, Chứng chỉ). Tuyệt đối không bịa thêm kinh nghiệm và không trích xuất số CCCD. Trả về JSON: {"summary": "nội dung hồ sơ CV đã trích xuất"}`;

    const aiRes = await generateAiText(prompt, {
      file: {
        base64: bytes.toString("base64"),
        fileName: file.name,
        mimeType: "application/pdf",
      },
      jsonMode: true,
      temperature: 0.1,
      maxOutputTokens: 3000,
    });

    const parsed = JSON.parse(aiRes.text) as { summary?: unknown };
    const summary =
      typeof parsed.summary === "string" ? parsed.summary.trim().slice(0, 8000) : "";

    if (!summary) {
      return NextResponse.json(
        {
          success: false,
          error: "AI chưa trích xuất được văn bản từ file PDF này. Vui lòng thử file PDF khác hoặc dán nội dung trực tiếp.",
        },
        { status: 422 }
      );
    }

    return NextResponse.json({
      success: true,
      fileName: file.name,
      extractedText: summary,
    });
  } catch (error) {
    console.error("[D-CAREER] Interview extract-doc error:", error);
    const friendly = getFriendlyAiError(
      error,
      "Không thể đọc tệp PDF lúc này. Bạn có thể thử lại hoặc dán nội dung trực tiếp."
    );
    return NextResponse.json(
      { success: false, error: friendly.message },
      { status: friendly.status }
    );
  }
}
