export type BillingCycle = "monthly" | "yearly";
export type MembershipPlanId = "free" | "student" | "pro";

export type MembershipPlanConfig = {
  id: MembershipPlanId;
  name: string;
  subtitle: string;
  /**
   * Giá các gói trả phí đã được điều chỉnh tăng chính xác +10.000 VNĐ
   * theo công thức: GIÁ MỚI = GIÁ HIỆN TẠI + 10.000 VNĐ
   * - STUDENT: 19.000đ -> 29.000đ/tháng | 190.000đ -> 200.000đ/năm
   * - PRO:     39.000đ -> 49.000đ/tháng | 390.000đ -> 400.000đ/năm
   */
  monthly: number;
  yearly: number;
  featured: boolean;
  features: string[];
  aiInterviewBenefit: string;
  limits: string;
};

export const MEMBERSHIP_PLANS: MembershipPlanConfig[] = [
  {
    id: "free",
    name: "FREE",
    subtitle: "Bắt đầu khám phá D-CAREER",
    monthly: 0,
    yearly: 0,
    featured: false,
    features: [
      "Tìm kiếm và khám phá việc làm",
      "Trải nghiệm phân tích CV AI cơ bản",
      "Khám phá định hướng nghề nghiệp",
      "Sử dụng Career Mentor AI giới hạn",
      "AI Interview – Mô phỏng phỏng vấn tuyển dụng bằng AI, đánh giá câu trả lời và nhận báo cáo năng lực (Trải nghiệm miễn phí 1 lần)",
    ],
    aiInterviewBenefit: "Trải nghiệm miễn phí 1 lần.",
    limits: "Hạn mức AI cơ bản · 1 lượt AI Interview miễn phí",
  },
  {
    id: "student",
    name: "STUDENT",
    subtitle: "Dành cho sinh viên và người mới đi làm",
    monthly: 29000,
    yearly: 200000,
    featured: true,
    features: [
      "Tất cả quyền lợi gói FREE",
      "AI Interview – Mô phỏng phỏng vấn tuyển dụng bằng AI, đánh giá câu trả lời và nhận báo cáo năng lực (Được sử dụng AI Interview theo quyền lợi thành viên)",
      "Phân tích CV AI nâng cao",
      "Gợi ý việc làm phù hợp với hồ sơ",
      "Career Mentor AI mở rộng",
      "Định hướng nghề nghiệp cá nhân hóa",
      "Lưu nhiều phiên bản CV & lịch sử phỏng vấn",
    ],
    aiInterviewBenefit: "Được sử dụng AI Interview theo quyền lợi thành viên.",
    limits: "Hạn mức AI cao hơn FREE · Luyện tập AI Interview nhiều lần",
  },
  {
    id: "pro",
    name: "PRO",
    subtitle: "Dành cho người muốn phát triển sự nghiệp",
    monthly: 49000,
    yearly: 400000,
    featured: false,
    features: [
      "Tất cả quyền lợi gói STUDENT",
      "AI Interview – Mô phỏng phỏng vấn tuyển dụng bằng AI, đánh giá câu trả lời và nhận báo cáo năng lực (Được sử dụng AI Interview theo quyền lợi thành viên)",
      "Phân tích CV và JD chuyên sâu",
      "Career Mentor AI nâng cao",
      "Lộ trình phát triển nghề nghiệp",
      "Ưu tiên hạn mức sử dụng AI",
      "Công cụ tối ưu CV chuyên sâu",
    ],
    aiInterviewBenefit: "Được sử dụng AI Interview theo quyền lợi thành viên.",
    limits: "Hạn mức AI cao nhất trong 3 gói · Không giới hạn lượt AI Interview",
  },
];

export function getPlanConfig(planId: string): MembershipPlanConfig {
  const normalized = planId.trim().toLowerCase();
  return (
    MEMBERSHIP_PLANS.find((item) => item.id === normalized) ||
    MEMBERSHIP_PLANS[0]
  );
}

export function getPlanPriceVnd(
  planId: MembershipPlanId,
  cycle: BillingCycle
): number {
  const plan = getPlanConfig(planId);
  return cycle === "yearly" ? plan.yearly : plan.monthly;
}

export function formatVnd(value: number): string {
  return new Intl.NumberFormat("vi-VN").format(value) + "đ";
}
