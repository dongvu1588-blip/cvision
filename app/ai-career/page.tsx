import Link from "next/link";
import AIJobMatcher from "@/components/AIJobMatcher";

export default function AICareerPage() {
  return (
    <main className="relative min-h-screen bg-slate-50 px-4 py-8 md:px-8">
      {/* NÚT QUAY VỀ TRANG CHỦ */}
      <Link
        href="/"
        aria-label="Quay về trang chủ D-CAREER"
        title="Quay về trang chủ"
        className="fixed right-5 top-5 z-[100] flex h-11 w-11 items-center justify-center rounded-full border border-white/40 bg-slate-950/80 text-2xl font-bold text-white shadow-xl backdrop-blur-md transition hover:scale-110 hover:bg-red-600"
      >
        ×
      </Link>

      <div className="mx-auto max-w-5xl">
        <div className="mb-6 text-center">
          <span className="inline-flex rounded-full bg-violet-100 px-4 py-2 text-sm font-bold text-violet-700">
            D-CAREER AI CAREER
          </span>

          <h1 className="mt-4 text-3xl font-extrabold text-slate-900">
            Phân tích CV và tìm việc phù hợp
          </h1>

          <p className="mx-auto mt-2 max-w-2xl text-sm leading-6 text-slate-600">
            Tải CV của bạn lên để AI tự động đọc hồ sơ, phân tích năng lực,
            đối chiếu với các vị trí đang tuyển và đề xuất công việc phù hợp
            trong hệ thống D-CAREER.
          </p>
        </div>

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
