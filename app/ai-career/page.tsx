import Link from "next/link";
import AIJobMatcher from "@/components/AIJobMatcher";
import SiteLogo from "@/components/SiteLogo";
import PublicAuthActions from "@/components/PublicAuthActions";

export default function AICareerPage() {
  return (
    <main className="min-h-screen bg-slate-50 text-slate-900">
      <header className="border-b border-slate-200 bg-white">
        <div className="mx-auto flex max-w-5xl items-center justify-between gap-3 px-4 py-4 md:px-6">
          <Link href="/" aria-label="D-CAREER - Trang chủ">
            <SiteLogo size="small" />
          </Link>

          <div className="flex items-center gap-3">
            <Link
              href="/"
              className="text-sm font-semibold text-slate-600 hover:text-violet-700"
            >
              Trang chủ
            </Link>
            <PublicAuthActions variant="header" />
          </div>
        </div>
      </header>

      <div className="mx-auto max-w-5xl px-4 py-8 md:px-6">
        <div className="mb-6 text-center">
          <span className="inline-flex rounded-full bg-violet-100 px-4 py-2 text-xs font-bold tracking-wider text-violet-700">
            D-CAREER AI CAREER
          </span>

          <h1 className="mt-4 text-3xl font-extrabold text-slate-900 md:text-4xl">
            Phân tích CV và tìm việc phù hợp
          </h1>

          <p className="mx-auto mt-3 max-w-2xl text-sm leading-6 text-slate-600 md:text-base">
            Tải CV của bạn lên để AI tự động đọc hồ sơ, dịch thuật đa ngôn ngữ,
            đối chiếu với các vị trí đang tuyển và gợi ý công việc phù hợp nhất.
          </p>
        </div>

        <div className="mb-6 flex justify-center gap-2 text-sm font-bold">
          <span className="rounded-full bg-violet-600 px-4 py-2 text-white">
            📄 Phân tích CV &amp; Khớp việc
          </span>
          <Link
            href="/ai-interview"
            className="rounded-full border border-slate-300 bg-white px-4 py-2 text-slate-700 hover:border-violet-400"
          >
            🎙️ AI Interview
          </Link>
        </div>

        <Link
          href="/ai-interview"
          className="mb-6 block rounded-3xl bg-gradient-to-r from-violet-600 to-indigo-600 p-5 text-white shadow-lg hover:opacity-95"
        >
          <p className="text-xs font-extrabold tracking-wider text-violet-200">MỚI · D-CAREER AI INTERVIEW</p>
          <p className="mt-1 text-lg font-black">Luyện phỏng vấn với AI – Tự tin chinh phục công việc mơ ước</p>
          <p className="mt-1 text-sm text-violet-100">
            Mô phỏng phỏng vấn theo CV &amp; JD thực tế, nhận đánh giá từng câu trả lời và báo cáo năng lực. →
          </p>
        </Link>

        <AIJobMatcher />

        <p className="mt-6 text-center text-xs leading-5 text-slate-500">
          Bằng việc gửi CV, bạn đồng ý để D-CAREER xử lý thông tin hồ sơ nhằm
          phân tích, tư vấn cơ hội việc làm và hỗ trợ kết nối với doanh nghiệp
          tuyển dụng.
        </p>
      </div>
    </main>
  );
}
