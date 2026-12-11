import type { InterviewLanguage } from "@/lib/ai-interview-engine";

/**
 * Kiến trúc Voice Interview (PHẦN IX):
 * Cung cấp tầng trừu tượng cho Text-to-Speech (AI đọc câu hỏi) và
 * Speech-to-Text (Ứng viên trả lời bằng giọng nói qua Micro) hỗ trợ
 * Tiếng Việt (vi-VN), Tiếng Anh (en-US) và Tiếng Trung (zh-CN).
 */

export function getSpeechLocale(lang: InterviewLanguage): string {
  switch (lang) {
    case "en":
      return "en-US";
    case "zh":
      return "zh-CN";
    default:
      return "vi-VN";
  }
}

export function isTextToSpeechSupported(): boolean {
  return (
    typeof window !== "undefined" &&
    "speechSynthesis" in window &&
    typeof SpeechSynthesisUtterance !== "undefined"
  );
}

export function speakInterviewQuestion(
  text: string,
  lang: InterviewLanguage,
  onEnd?: () => void
): boolean {
  if (!isTextToSpeechSupported() || !text.trim()) return false;

  try {
    window.speechSynthesis.cancel();
    const utterance = new SpeechSynthesisUtterance(text.trim());
    const locale = getSpeechLocale(lang);
    utterance.lang = locale;
    utterance.rate = 0.98;

    const voices = window.speechSynthesis.getVoices();
    const matchedVoice = voices.find((v) =>
      v.lang.toLowerCase().startsWith(lang)
    );
    if (matchedVoice) {
      utterance.voice = matchedVoice;
    }

    if (onEnd) {
      utterance.onend = () => onEnd();
      utterance.onerror = () => onEnd();
    }

    window.speechSynthesis.speak(utterance);
    return true;
  } catch {
    onEnd?.();
    return false;
  }
}

export function stopSpeakingQuestion() {
  if (typeof window !== "undefined" && "speechSynthesis" in window) {
    window.speechSynthesis.cancel();
  }
}

type BrowserSpeechRecognition = {
  lang: string;
  continuous: boolean;
  interimResults: boolean;
  onresult: ((event: unknown) => void) | null;
  onerror: ((event: unknown) => void) | null;
  onend: (() => void) | null;
  start: () => void;
  stop: () => void;
};

function getSpeechRecognitionConstructor():
  | (new () => BrowserSpeechRecognition)
  | null {
  if (typeof window === "undefined") return null;
  const w = window as unknown as {
    SpeechRecognition?: new () => BrowserSpeechRecognition;
    webkitSpeechRecognition?: new () => BrowserSpeechRecognition;
  };
  return w.SpeechRecognition || w.webkitSpeechRecognition || null;
}

export function isSpeechToTextSupported(): boolean {
  return getSpeechRecognitionConstructor() !== null;
}

export function createVoiceAnswerRecorder(params: {
  language: InterviewLanguage;
  onTranscript: (transcript: string) => void;
  onStateChange: (listening: boolean) => void;
  onError?: (message: string) => void;
}): { start: () => void; stop: () => void } | null {
  const Ctor = getSpeechRecognitionConstructor();
  if (!Ctor) return null;

  const recognition = new Ctor();
  recognition.lang = getSpeechLocale(params.language);
  recognition.continuous = true;
  recognition.interimResults = true;

  recognition.onresult = (rawEvent: unknown) => {
    const event = rawEvent as {
      resultIndex: number;
      results: ArrayLike<{
        isFinal: boolean;
        0: { transcript: string };
      }>;
    };
    let finalChunk = "";
    for (let i = event.resultIndex; i < event.results.length; i++) {
      const item = event.results[i];
      if (item && item.isFinal && item[0]?.transcript) {
        finalChunk += item[0].transcript + " ";
      }
    }
    if (finalChunk.trim()) {
      params.onTranscript(finalChunk.trim());
    }
  };

  recognition.onerror = () => {
    params.onStateChange(false);
    params.onError?.(
      "Không nhận diện được micro hoặc trình duyệt chặn quyền thu âm. Vui lòng kiểm tra quyền Micro hoặc nhập văn bản trực tiếp."
    );
  };

  recognition.onend = () => {
    params.onStateChange(false);
  };

  return {
    start: () => {
      try {
        recognition.lang = getSpeechLocale(params.language);
        recognition.start();
        params.onStateChange(true);
      } catch {
        params.onStateChange(false);
      }
    },
    stop: () => {
      try {
        recognition.stop();
      } catch {
        // Ignore
      }
      params.onStateChange(false);
    },
  };
}
