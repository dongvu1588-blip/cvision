import Link from "next/link";
import AIInterviewWorkspace from "@/components/interview/AIInterviewWorkspace";
import SiteLogo from "@/components/SiteLogo";
import PublicAuthActions from "@/components/PublicAuthActions";

export const metadata = {
  title: "D-CAREER AI Interview – Luyện phỏng vấn với AI",
  description:
    "Luyện phỏng vấn với AI – Tự tin chinh phục công việc mơ ước. Mô phỏng phỏng vấn theo CV và JD thực tế, nhận đánh giá và báo cáo năng lực.",
};

export default function AIInterviewPage() {
  return (
    <main className="min-h-screen bg-slate-50 text-slate-900">
      <header className="border-b border-slate-200 bg-white">
        <div className="mx-auto flex max-w-5xl items-center justify-between gap-3 px-4 py-4 md:px-6">
          <Link href="/" aria-label="D-CAREER - Trang chủ">
            <SiteLogo size="small" />
          </Link>
          <div className="flex items-center gap-3">
            <Link href="/ai-career" className="text-sm font-semibold text-slate-600 hover:text-violet-700">
              AI Career
            </Link>
            <PublicAuthActions variant="header" />
          </div>
        </div>
      </header>

      <div className="mx-auto max-w-5xl px-4 py-8 md:px-6">
        <div className="mb-6 flex justify-center gap-2 text-sm font-bold">
          <Link href="/ai-career" className="rounded-full border border-slate-300 bg-white px-4 py-2 text-slate-700 hover:border-violet-400">
            📄 Phân tích CV &amp; Việc làm
          </Link>
          <span className="rounded-full bg-violet-600 px-4 py-2 text-white">🎙️ AI Interview</span>
        </div>

        <div className="mb-6 text-center">
          <span className="inline-flex rounded-full bg-violet-100 px-4 py-2 text-xs font-bold tracking-wider text-violet-700">
            D-CAREER AI INTERVIEW
          </span>
          <h1 className="mt-4 text-3xl font-extrabold md:text-4xl">Trình mô phỏng phỏng vấn bằng AI</h1>
          <p className="mx-auto mt-3 max-w-2xl text-sm leading-6 text-slate-600 md:text-base">
            Luyện phỏng vấn với AI – Tự tin chinh phục công việc mơ ước.
          </p>
        </div>

        <AIInterviewWorkspace />
      </div>
    </main>
  );
}
