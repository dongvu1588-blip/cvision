import { GoogleGenAI } from "@google/genai";
import OpenAI from "openai";

export type AIProvider = "gemini" | "openai";

export type AIResult = {
  text: string;
  provider: AIProvider;
};

export type FileInput = {
  base64: string;
  fileName: string;
  mimeType: string;
  extractedText?: string;
};

export type GenerateAiOptions = {
  file?: FileInput;
  jsonMode?: boolean;
  temperature?: number;
  maxOutputTokens?: number;
  preferredModel?: string;
};

const OPENAI_MODEL =
  process.env.OPENAI_FALLBACK_MODEL || "gpt-4.1-mini";

const MAX_ATTEMPTS_PER_MODEL = 2;

function getGeminiModelChain(preferredModel?: string): string[] {
  const configuredFallbacks = (process.env.GEMINI_FALLBACK_MODELS || "")
    .split(",")
    .map((m) => m.trim())
    .filter(Boolean);

  const candidates = [
    preferredModel?.trim(),
    process.env.GEMINI_MODEL?.trim(),
    process.env.AI_GEMINI_PRIMARY_MODEL?.trim(),
    process.env.CAREER_DISCOVERY_MODEL?.trim(),
    ...configuredFallbacks,
    process.env.AI_GEMINI_BACKUP_MODEL?.trim(),
    "gemini-2.5-flash",
    "gemini-2.5-flash-lite",
    "gemini-3.5-flash-lite",
    "gemini-3.5-flash",
  ].filter((item): item is string => Boolean(item));

  return [...new Set(candidates)];
}

function wait(ms: number) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

export function errorInfo(error: unknown) {
  const err = error as {
    status?: number;
    statusCode?: number;
    code?: number;
    message?: string;
    response?: { status?: number };
  };

  return {
    status: Number(
      err?.status ?? err?.statusCode ?? err?.code ?? err?.response?.status ?? 0
    ),
    message: String(err?.message || error || ""),
  };
}

export function normalizeJsonText(text: string) {
  const cleaned = text
    .trim()
    .replace(/^```(?:json)?\s*/i, "")
    .replace(/\s*```$/i, "")
    .trim();

  try {
    JSON.parse(cleaned);
    return cleaned;
  } catch {
    const startObject = cleaned.indexOf("{");
    const startArray = cleaned.indexOf("[");
    let start = -1;

    if (startObject === -1) start = startArray;
    else if (startArray === -1) start = startObject;
    else start = Math.min(startObject, startArray);

    if (start < 0) {
      throw new Error("AI_RESPONSE_INVALID_JSON");
    }

    const closing = cleaned[start] === "[" ? "]" : "}";
    const end = cleaned.lastIndexOf(closing);

    if (end <= start) {
      throw new Error("AI_RESPONSE_INVALID_JSON");
    }

    const result = cleaned.slice(start, end + 1);
    JSON.parse(result);

    return result;
  }
}

function isRetryableOnSameModel(error: unknown) {
  const details = errorInfo(error);

  const rateLimit =
    details.status === 429 &&
    /rate.?limit|too many requests|resource_exhausted/i.test(details.message);

  const temporary =
    [408, 500, 502, 503, 504].includes(details.status) ||
    /UNAVAILABLE|OVERLOADED|HIGH DEMAND|TIMEOUT|ECONNRESET|ETIMEDOUT/i.test(
      details.message
    );

  return rateLimit || temporary;
}

function isFatalAuthError(error: unknown) {
  const details = errorInfo(error);
  return (
    details.status === 401 ||
    details.status === 403 ||
    /API_KEY_INVALID|PERMISSION_DENIED|invalid api key/i.test(details.message)
  );
}

async function callSingleGeminiModel(
  model: string,
  prompt: string,
  options: GenerateAiOptions
): Promise<string> {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    throw new Error("GEMINI_API_KEY_MISSING");
  }

  const ai = new GoogleGenAI({ apiKey });
  const {
    file,
    jsonMode = true,
    temperature = 0.2,
    maxOutputTokens = 8192,
  } = options;

  const contents = file
    ? [
        {
          role: "user",
          parts: [
            ...(file.extractedText
              ? [
                  {
                    text: `NỘI DUNG ĐÃ TRÍCH XUẤT TỪ FILE ${file.fileName}:\n\n${file.extractedText}`,
                  },
                ]
              : [
                  {
                    inlineData: {
                      mimeType: file.mimeType,
                      data: file.base64,
                    },
                  },
                ]),
            {
              text: prompt,
            },
          ],
        },
      ]
    : prompt;

  let lastError: unknown;

  for (let attempt = 0; attempt < MAX_ATTEMPTS_PER_MODEL; attempt++) {
    try {
      const response = await ai.models.generateContent({
        model,
        contents,
        config: {
          temperature,
          maxOutputTokens,
          ...(jsonMode ? { responseMimeType: "application/json" } : {}),
        },
      });

      const text = response.text?.trim() || "";
      if (!text) {
        throw new Error("AI_RESPONSE_EMPTY");
      }

      return jsonMode ? normalizeJsonText(text) : text;
    } catch (error) {
      lastError = error;
      const details = errorInfo(error);

      console.warn("[D-CAREER] Gemini attempt failed:", {
        model,
        attempt: attempt + 1,
        status: details.status,
        message: details.message.slice(0, 240),
      });

      if (
        attempt < MAX_ATTEMPTS_PER_MODEL - 1 &&
        isRetryableOnSameModel(error)
      ) {
        await wait(1200 * (attempt + 1));
        continue;
      }

      throw error;
    }
  }

  throw lastError || new Error("GEMINI_UNAVAILABLE");
}

async function callGeminiChain(
  prompt: string,
  options: GenerateAiOptions
): Promise<string> {
  const models = getGeminiModelChain(options.preferredModel);
  let lastError: unknown;

  for (const model of models) {
    try {
      const result = await callSingleGeminiModel(model, prompt, options);
      return result;
    } catch (error) {
      lastError = error;
      if (isFatalAuthError(error)) {
        throw error;
      }
      // Nếu model không tồn tại (404), quá tải (429/503) hoặc lỗi định dạng, tự chuyển sang model tiếp theo.
    }
  }

  throw lastError || new Error("GEMINI_ALL_MODELS_FAILED");
}

async function callOpenAI(
  prompt: string,
  options: GenerateAiOptions
): Promise<string> {
  const apiKey = process.env.OPENAI_API_KEY;
  if (!apiKey) {
    throw new Error("OPENAI_FALLBACK_NOT_CONFIGURED");
  }

  const client = new OpenAI({
    apiKey,
    timeout: 45000,
    maxRetries: 0,
  });

  const { file, jsonMode = true, maxOutputTokens = 8192 } = options;
  let input: unknown = prompt;

  if (file) {
    if (file.extractedText) {
      input = [
        {
          role: "user",
          content: [
            {
              type: "input_text",
              text: `NỘI DUNG ĐÃ TRÍCH XUẤT TỪ FILE ${file.fileName}:\n\n${file.extractedText}`,
            },
            {
              type: "input_text",
              text: prompt,
            },
          ],
        },
      ];
    } else if (file.mimeType.startsWith("image/")) {
      input = [
        {
          role: "user",
          content: [
            {
              type: "input_image",
              image_url: `data:${file.mimeType};base64,${file.base64}`,
              detail: "high",
            },
            {
              type: "input_text",
              text: prompt,
            },
          ],
        },
      ];
    } else {
      input = [
        {
          role: "user",
          content: [
            {
              type: "input_file",
              filename: file.fileName,
              file_data: `data:${file.mimeType};base64,${file.base64}`,
            },
            {
              type: "input_text",
              text: prompt,
            },
          ],
        },
      ];
    }
  }

  try {
    const response = await client.responses.create({
      model: OPENAI_MODEL,
      input: input as Parameters<typeof client.responses.create>[0]["input"],
      ...(jsonMode
        ? {
            text: {
              format: {
                type: "json_object" as const,
              },
            },
          }
        : {}),
      max_output_tokens: maxOutputTokens,
      store: false,
    });

    const text = response.output_text?.trim() || "";
    if (!text) {
      throw new Error("OPENAI_RESPONSE_EMPTY");
    }

    return jsonMode ? normalizeJsonText(text) : text;
  } catch (error) {
    const details = errorInfo(error);
    console.error("[D-CAREER] OpenAI fallback failed:", {
      status: details.status,
      message: details.message.slice(0, 240),
    });

    if (
      details.status === 429 &&
      /credit_balance_exhausted|insufficient_quota|no credits remaining/i.test(
        details.message
      )
    ) {
      throw new Error("AI_QUOTA_TEMPORARILY_UNAVAILABLE");
    }

    throw error;
  }
}

export async function generateAiText(
  prompt: string,
  options: GenerateAiOptions = {}
): Promise<AIResult> {
  let geminiError: unknown;

  if (process.env.GEMINI_API_KEY) {
    try {
      const text = await callGeminiChain(prompt, options);
      return {
        text,
        provider: "gemini",
      };
    } catch (error) {
      geminiError = error;
      console.warn(
        "[D-CAREER] Gemini chain exhausted. Checking OpenAI fallback.",
        errorInfo(error)
      );
    }
  }

  if (!process.env.OPENAI_API_KEY) {
    if (geminiError) {
      throw new Error("ALL_AI_PROVIDERS_FAILED");
    }
    throw new Error("AI_PROVIDER_KEYS_MISSING");
  }

  try {
    const text = await callOpenAI(prompt, options);
    return {
      text,
      provider: "openai",
    };
  } catch (error) {
    console.error("[D-CAREER] All AI providers failed:", errorInfo(error));
    throw new Error("ALL_AI_PROVIDERS_FAILED");
  }
}

export function getFriendlyAiError(
  error: unknown,
  defaultMessage = "Hệ thống AI đang bận hoặc tạm gián đoạn. Bạn vui lòng thử lại sau ít phút."
): { message: string; status: number } {
  const raw = error instanceof Error ? error.message : String(error || "");

  if (raw === "AI_PROVIDER_KEYS_MISSING") {
    return {
      message: "Máy chủ chưa cấu hình khóa kết nối AI.",
      status: 500,
    };
  }

  if (
    raw === "ALL_AI_PROVIDERS_FAILED" ||
    raw === "AI_QUOTA_TEMPORARILY_UNAVAILABLE" ||
    raw === "OPENAI_CREDITS_EXHAUSTED" ||
    raw === "OPENAI_FALLBACK_NOT_CONFIGURED"
  ) {
    return {
      message: defaultMessage,
      status: 503,
    };
  }

  if (raw === "AI_RESPONSE_INVALID_JSON" || raw === "AI_RESPONSE_EMPTY") {
    return {
      message: "AI trả về dữ liệu chưa hoàn chỉnh. Bạn vui lòng bấm thử lại.",
      status: 502,
    };
  }

  return {
    message: defaultMessage,
    status: 503,
  };
}

// API đọc và dịch CV đa định dạng.
export async function generateCvJson(
  prompt: string,
  base64: string,
  fileName: string,
  mimeType = "application/pdf",
  extractedText?: string
): Promise<AIResult> {
  return generateAiText(prompt, {
    file: {
      base64,
      fileName,
      mimeType,
      extractedText,
    },
    jsonMode: true,
    temperature: 0.1,
  });
}

// API đối chiếu việc làm.
export async function generateJobMatchJson(prompt: string): Promise<AIResult> {
  return generateAiText(prompt, {
    jsonMode: true,
    temperature: 0.15,
  });
}
