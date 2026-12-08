"use client";

import { FormEvent, useCallback, useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { supabase } from "@/lib/supabase";
import SiteLogo from "@/components/SiteLogo";

type Revenue = {
  id: string;
  revenue_type: string;
  description: string;
  amount: number;
  customer_name: string | null;
  payment_date: string;
  status: string;
  created_at: string;
};

type Expense = {
  id: string;
  category: string;
  description: string;
  amount: number;
  expense_date: string;
  paid_to: string | null;
  receipt_url: string | null;
  created_by: string | null;
  created_at: string;
};

type Tab = "overview" | "revenues" | "expenses" | "transactions" | "reports";
type FormKind = "revenue" | "expense";

const menu = [
  { icon: "▦", name: "Dashboard", href: "/admin/dashboard" },
  { icon: "♙", name: "Ứng viên", href: "/admin/candidates" },
  { icon: "▤", name: "Quản lý công việc", href: "/admin/jobs" },
  { icon: "✉", name: "Dịch vụ CV", href: "/admin/cv-requests" },
  { icon: "◈", name: "Quản lý tài chính", href: "/admin/finance" },
];

const inputClass =
  "w-full rounded-xl border border-slate-200 bg-white px-3 py-2.5 text-sm text-slate-700 outline-none transition focus:border-blue-400 focus:ring-4 focus:ring-blue-50";

const money = (value: number) =>
  new Intl.NumberFormat("vi-VN", {
    style: "currency",
    currency: "VND",
    maximumFractionDigits: 0,
  }).format(Number(value) || 0);

const dateText = (value: string) =>
  value ? new Date(`${value.slice(0, 10)}T00:00:00`).toLocaleDateString("vi-VN") : "—";

const currentDate = () => {
  const today = new Date();
  return `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, "0")}-${String(today.getDate()).padStart(2, "0")}`;
};

const monthOf = (date: string) => (date || "").slice(0, 7);
const monthLabel = (value: string) => {
  const [year, month] = value.split("-");
  return `Tháng ${Number(month)}/${year}`;
};

const revenueTypeLabel = (type: string) => {
  if (type === "B2B") return "B2B";
  if (type === "B2C") return "B2C";
  if (type === "RECRUITMENT_FEE") return "Phí tuyển dụng";
  return `Chưa phân loại (${type || "trống"})`;
};

const expenseCategories = [
  "Marketing",
  "Vận hành",
  "Công cụ",
  "Thưởng nhân viên",
  "Khác",
];

export default function FinancePage() {
  const router = useRouter();
  const [userId, setUserId] = useState("");
  const [userName, setUserName] = useState("");
  const [isAdmin, setIsAdmin] = useState(false);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [month, setMonth] = useState("");
  const [revenues, setRevenues] = useState<Revenue[]>([]);
  const [expenses, setExpenses] = useState<Expense[]>([]);
  const [tab, setTab] = useState<Tab>("overview");
  const [formKind, setFormKind] = useState<FormKind>("revenue");
  const [showForm, setShowForm] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);

  const [description, setDescription] = useState("");
  const [customerName, setCustomerName] = useState("");
  const [amount, setAmount] = useState("");
  const [transactionDate, setTransactionDate] = useState("");
  const [revenueType, setRevenueType] = useState("B2C");
  const [expenseCategory, setExpenseCategory] = useState("Marketing");
  const [paidTo, setPaidTo] = useState("");

  const loadData = useCallback(async () => {
    setLoading(true);
    setError("");

    const { data: authData, error: authError } = await supabase.auth.getUser();
    const user = authData.user;
    if (authError || !user) {
      router.replace("/admin/login");
      setLoading(false);
      return;
    }

    setUserId(user.id);
    const { data: profile, error: profileError } = await supabase
      .from("profiles")
      .select("id, full_name, role")
      .eq("id", user.id)
      .single();

    if (profileError || !profile) {
      setError(profileError?.message || "Không tìm thấy hồ sơ tài khoản.");
      setLoading(false);
      return;
    }

    setUserName(profile.full_name || user.email || "Thành viên D-CAREER");
    setIsAdmin(profile.role === "admin");

    // Tải theo từng trang để không bị giới hạn mặc định 1.000 dòng của Supabase.
    const pageSize = 500;

    const fetchAllRevenues = async (): Promise<{ data: Revenue[]; error: string | null }> => {
      const rows: Revenue[] = [];
      for (let from = 0; ; from += pageSize) {
        const { data, error } = await supabase
          .from("finance_revenues")
          .select("*")
          .order("payment_date", { ascending: false })
          .range(from, from + pageSize - 1);

        if (error) return { data: rows, error: error.message };

        const page = (data || []) as Revenue[];
        rows.push(...page);
        if (page.length < pageSize) break;
      }
      return { data: rows, error: null };
    };

    const fetchAllExpenses = async (): Promise<{ data: Expense[]; error: string | null }> => {
      const rows: Expense[] = [];
      for (let from = 0; ; from += pageSize) {
        const { data, error } = await supabase
          .from("finance_expenses")
          .select("*")
          .order("expense_date", { ascending: false })
          .range(from, from + pageSize - 1);

        if (error) return { data: rows, error: error.message };

        const page = (data || []) as Expense[];
        rows.push(...page);
        if (page.length < pageSize) break;
      }
      return { data: rows, error: null };
    };

    const [revenueResult, expenseResult] = await Promise.all([
      fetchAllRevenues(),
      fetchAllExpenses(),
    ]);

    const messages: string[] = [];
    if (revenueResult.error) messages.push(`Doanh thu: ${revenueResult.error}`);
    if (expenseResult.error) messages.push(`Chi phí: ${expenseResult.error}`);

    if (!revenueResult.error) setRevenues(revenueResult.data);
    if (!expenseResult.error) setExpenses(expenseResult.data);
    if (messages.length) setError(messages.join(" · "));
    setLoading(false);
  }, [router]);

  useEffect(() => {
    // Mặc định hiển thị toàn bộ dữ liệu; người dùng có thể chọn riêng từng tháng.
    setMonth("");
    setTransactionDate(currentDate());
    void loadData();
  }, [loadData]);

  const confirmedRevenues = useMemo(
    () => revenues.filter((item) => item.status === "confirmed" && item.payment_date),
    [revenues]
  );
  const monthRevenues = useMemo(
    () => confirmedRevenues.filter((item) => !month || monthOf(item.payment_date) === month),
    [confirmedRevenues, month]
  );
  const monthExpenses = useMemo(
    () => expenses.filter((item) => !month || monthOf(item.expense_date) === month),
    [expenses, month]
  );

  const revenueTotal = monthRevenues.reduce((sum, item) => sum + Number(item.amount || 0), 0);
  const expenseTotal = monthExpenses.reduce((sum, item) => sum + Number(item.amount || 0), 0);
  const profit = revenueTotal - expenseTotal;
  const margin = revenueTotal > 0 ? (profit / revenueTotal) * 100 : 0;

  const revenueBreakdown = useMemo(() => {
    const types = ["B2B", "B2C", "RECRUITMENT_FEE"];
    return types.map((type) => ({
      type,
      label: revenueTypeLabel(type),
      total: monthRevenues
        .filter((item) => item.revenue_type === type)
        .reduce((sum, item) => sum + Number(item.amount || 0), 0),
    }));
  }, [monthRevenues]);

  const maxBreakdown = Math.max(1, ...revenueBreakdown.map((item) => item.total));
  const breakdownGradient = useMemo(() => {
    const colors = ["#1677ed", "#12b981", "#f59e0b"];
    let cursor = 0;
    const segments = revenueBreakdown.map((item, index) => {
      const start = cursor;
      cursor += revenueTotal > 0 ? (item.total / revenueTotal) * 100 : 0;
      return `${colors[index]} ${start}% ${cursor}%`;
    });
    return revenueTotal > 0
      ? `conic-gradient(${segments.join(", ")})`
      : "conic-gradient(#e2e8f0 0% 100%)";
  }, [revenueBreakdown, revenueTotal]);

  const monthlySummary = useMemo(() => {
    const keys = new Set<string>();
    confirmedRevenues.forEach((item) => keys.add(monthOf(item.payment_date)));
    expenses.forEach((item) => keys.add(monthOf(item.expense_date)));
    return Array.from(keys)
      .filter(Boolean)
      .sort((a, b) => b.localeCompare(a))
      .map((key) => {
        const income = confirmedRevenues
          .filter((item) => monthOf(item.payment_date) === key)
          .reduce((sum, item) => sum + Number(item.amount || 0), 0);
        const cost = expenses
          .filter((item) => monthOf(item.expense_date) === key)
          .reduce((sum, item) => sum + Number(item.amount || 0), 0);
        return {
          key,
          income,
          cost,
          profit: income - cost,
          margin: income > 0 ? ((income - cost) / income) * 100 : 0,
        };
      });
  }, [confirmedRevenues, expenses]);

  const recentTransactions = useMemo(() => {
    const income = monthRevenues.map((item) => ({
      id: item.id,
      date: item.payment_date,
      type: "Thu" as const,
      category: revenueTypeLabel(item.revenue_type),
      description: item.description,
      party: item.customer_name || "—",
      amount: Number(item.amount || 0),
    }));
    const cost = monthExpenses.map((item) => ({
      id: item.id,
      date: item.expense_date,
      type: "Chi" as const,
      category: item.category,
      description: item.description,
      party: item.paid_to || "—",
      amount: Number(item.amount || 0),
    }));
    return [...income, ...cost].sort((a, b) => b.date.localeCompare(a.date));
  }, [monthRevenues, monthExpenses]);

  const comparison = useMemo(() => {
    if (!month) {
      return { previousKey: "", revenue: null, expense: null, profit: null };
    }
    const [year, monthNumber] = month.split("-").map(Number);
    const previousDate = new Date(year, monthNumber - 2, 1);
    const previousKey = `${previousDate.getFullYear()}-${String(previousDate.getMonth() + 1).padStart(2, "0")}`;
    const previous = monthlySummary.find((item) => item.key === previousKey);
    const current = monthlySummary.find((item) => item.key === month);
    const pct = (now: number, before: number) =>
      before > 0 ? ((now - before) / before) * 100 : null;
    return {
      previousKey,
      revenue: pct(current?.income || 0, previous?.income || 0),
      expense: pct(current?.cost || 0, previous?.cost || 0),
      profit: pct(current?.profit || 0, previous?.profit || 0),
    };
  }, [month, monthlySummary]);

  const allTimeRevenue = confirmedRevenues.reduce((sum, item) => sum + Number(item.amount || 0), 0);
  const allTimeExpenses = expenses.reduce((sum, item) => sum + Number(item.amount || 0), 0);

  function openAdd(kind: FormKind) {
    if (!isAdmin) return;
    setFormKind(kind);
    setEditingId(null);
    setDescription("");
    setCustomerName("");
    setPaidTo("");
    setAmount("");
    setTransactionDate(currentDate());
    setRevenueType("B2C");
    setExpenseCategory("Marketing");
    setShowForm(true);
  }

  function openEditRevenue(item: Revenue) {
    if (!isAdmin) return;
    setFormKind("revenue");
    setEditingId(item.id);
    setDescription(item.description);
    setCustomerName(item.customer_name || "");
    setPaidTo("");
    setAmount(String(item.amount));
    setTransactionDate(item.payment_date);
    setRevenueType(item.revenue_type);
    setShowForm(true);
  }

  function openEditExpense(item: Expense) {
    if (!isAdmin) return;
    setFormKind("expense");
    setEditingId(item.id);
    setDescription(item.description);
    setCustomerName("");
    setPaidTo(item.paid_to || "");
    setAmount(String(item.amount));
    setTransactionDate(item.expense_date);
    setExpenseCategory(item.category);
    setShowForm(true);
  }

  async function saveTransaction(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!isAdmin) {
      alert("Bạn không có quyền quản lý giao dịch.");
      return;
    }
    if (!description.trim() || !transactionDate || Number(amount) <= 0) return;

    setSaving(true);
    let result: { error: { message: string } | null };

    if (formKind === "revenue") {
      const payload = {
        revenue_type: revenueType,
        description: description.trim(),
        customer_name: customerName.trim() || null,
        amount: Number(amount),
        payment_date: transactionDate,
      };
      result = editingId
        ? await supabase.from("finance_revenues").update(payload).eq("id", editingId)
        : await supabase.from("finance_revenues").insert({
            ...payload,
            status: "confirmed",
            created_by: userId,
            confirmed_by: userId,
            confirmed_at: new Date().toISOString(),
          });
    } else {
      const payload = {
        category: expenseCategory,
        description: description.trim(),
        amount: Number(amount),
        expense_date: transactionDate,
        paid_to: paidTo.trim() || null,
      };
      result = editingId
        ? await supabase.from("finance_expenses").update(payload).eq("id", editingId)
        : await supabase.from("finance_expenses").insert({
            ...payload,
            created_by: userId,
          });
    }

    setSaving(false);
    if (result.error) {
      alert(`Không lưu được giao dịch: ${result.error.message}`);
      return;
    }
    setShowForm(false);
    setEditingId(null);
    await loadData();
  }

  async function deleteTransaction(kind: FormKind, id: string, descriptionText: string) {
    if (!isAdmin) {
      alert("Bạn không có quyền xóa giao dịch.");
      return;
    }
    if (!window.confirm(`Bạn có chắc muốn xóa giao dịch "${descriptionText}"?`)) return;
    const { error: deleteError } = kind === "revenue"
      ? await supabase.from("finance_revenues").delete().eq("id", id)
      : await supabase.from("finance_expenses").delete().eq("id", id);
    if (deleteError) {
      alert(`Không xóa được giao dịch: ${deleteError.message}`);
      return;
    }
    await loadData();
  }

  async function logout() {
    await supabase.auth.signOut();
    router.replace("/admin/login");
  }

  const tabs: { id: Tab; label: string }[] = [
    { id: "overview", label: "Tổng quan" },
    { id: "revenues", label: "Doanh thu" },
    { id: "expenses", label: "Chi phí" },
    { id: "transactions", label: "Giao dịch" },
    { id: "reports", label: "Báo cáo tháng" },
  ];

  const selectedMonthLabel = month ? monthLabel(month) : "Tất cả thời gian";

  return (
    <div className="min-h-screen bg-[#eef4ff] text-slate-900 md:flex">
      <aside className="hidden w-64 shrink-0 flex-col bg-[#102e59] px-5 py-6 text-white md:flex">
        <a href="/" className="mb-9 flex flex-col items-start gap-2">
          <SiteLogo size="large" />
          <span className="text-[10px] font-black tracking-[0.22em] text-blue-200">D-CAREER FINANCE</span>
        </a>
        <p className="mb-3 px-3 text-[10px] font-extrabold uppercase tracking-[0.2em] text-blue-200/70">Workspace</p>
        <nav className="space-y-2">
          {menu.map((item) => (
            <a
              key={item.name}
              href={item.href}
              className={`flex items-center gap-3 rounded-xl px-4 py-3 text-sm font-bold transition ${
                item.href === "/admin/finance" ? "bg-blue-500 text-white shadow-lg shadow-blue-950/20" : "text-blue-50 hover:bg-white/10"
              }`}
            >
              <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-white/10 text-lg">{item.icon}</span>
              {item.name}
            </a>
          ))}
          <a href="/admin/users" className="flex items-center gap-3 rounded-xl px-4 py-3 text-sm font-bold text-blue-50 hover:bg-white/10">
            <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-white/10">♙</span>
            Quản lý nhân viên
          </a>
          <a href="/admin/brand-settings" className="flex items-center gap-3 rounded-xl px-4 py-3 text-sm font-bold text-blue-50 hover:bg-white/10">
            <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-white/10">⚙</span>
            Cài đặt thương hiệu
          </a>
        </nav>
        <div className="mt-auto rounded-2xl border border-white/10 bg-white/10 p-4">
          <p className="font-extrabold">D-CAREER</p>
          <p className="mt-1 text-xs leading-5 text-blue-100">Hệ thống quản trị kinh doanh và tài chính toàn đội.</p>
        </div>
        <div className="mt-4 rounded-2xl border border-white/10 p-3">
          <p className="truncate text-sm font-bold">{userName || "Đang tải tài khoản..."}</p>
          <p className="text-xs text-blue-200">{isAdmin ? "Quản trị viên" : "Nhân viên – Chỉ xem"}</p>
          <button onClick={logout} className="mt-3 text-xs font-semibold text-blue-100 hover:text-white">↪ Đăng xuất</button>
        </div>
      </aside>

      <main className="min-w-0 flex-1">
        <header className="sticky top-0 z-20 border-b border-blue-100 bg-white/95 px-4 py-4 backdrop-blur md:px-7">
          <div className="flex flex-wrap items-center justify-between gap-4">
            <div>
              <p className="text-xs font-bold text-blue-500">Workspace / Quản lý tài chính</p>
              <h1 className="mt-1 text-2xl font-black tracking-tight md:text-3xl">Quản lý tài chính D-CAREER</h1>
              <p className="mt-1 text-sm text-slate-500">Theo dõi doanh thu, chi phí, lợi nhuận và hiệu quả kinh doanh của toàn đội.</p>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <div className="rounded-full border border-blue-100 bg-blue-50 px-4 py-2 text-xs font-bold text-blue-800">
                {isAdmin ? "Bạn đang là: Admin" : "Bạn đang là: Nhân viên"}
              </div>
              <select
                aria-label="Lọc thời gian"
                value={month}
                onChange={(event) => setMonth(event.target.value)}
                className={inputClass + " w-auto min-w-[190px]"}
              >
                <option value="">Tất cả thời gian</option>
                {monthlySummary.map((item) => (
                  <option key={item.key} value={item.key}>{monthLabel(item.key)}</option>
                ))}
              </select>
              <button onClick={() => void loadData()} disabled={loading} className="rounded-xl border border-slate-200 bg-white px-4 py-2.5 text-sm font-bold hover:bg-slate-50 disabled:opacity-50">
                ↻ Làm mới
              </button>
            </div>
          </div>
          <div className="mt-4 flex flex-wrap items-center justify-between gap-3">
            <div className="flex max-w-full gap-1 overflow-x-auto rounded-2xl bg-slate-100 p-1">
              {tabs.map((item) => (
                <button key={item.id} onClick={() => setTab(item.id)} className={`whitespace-nowrap rounded-xl px-4 py-2.5 text-sm font-bold transition ${tab === item.id ? "bg-blue-600 text-white shadow" : "text-slate-600 hover:bg-white"}`}>
                  {item.label}
                </button>
              ))}
            </div>
            <div className="rounded-xl border border-blue-100 bg-blue-50 px-3 py-2 text-xs text-blue-800">
              Dữ liệu chia sẻ cho toàn bộ thành viên · {isAdmin ? "Admin có quyền quản lý giao dịch" : "Chế độ chỉ xem"}
            </div>
          </div>
        </header>

        <div className="space-y-5 p-4 md:p-7">
          {error && <div className="rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-700">{error}</div>}
          {!isAdmin && !loading && (
            <div className="rounded-xl border border-blue-200 bg-blue-50 p-3 text-sm text-blue-800">
              Bạn đang xem dữ liệu tài chính chung ở chế độ chỉ xem. Quyền thêm, sửa và xóa giao dịch thuộc Admin.
            </div>
          )}

          <section className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
            <MetricCard title="Doanh thu" value={loading ? "Đang tải..." : money(revenueTotal)} subtitle={`${monthRevenues.length} khoản thu đã xác nhận`} icon="▤" tone="green" />
            <MetricCard title="Chi phí" value={loading ? "Đang tải..." : money(expenseTotal)} subtitle={`${monthExpenses.length} khoản chi`} icon="▣" tone="red" />
            <MetricCard title="Lợi nhuận" value={loading ? "Đang tải..." : money(profit)} subtitle="Doanh thu trừ chi phí" icon="↗" tone="cyan" />
            <MetricCard title="Biên lợi nhuận" value={loading ? "Đang tải..." : `${margin.toFixed(1).replace(".", ",")} %`} subtitle="Lợi nhuận / doanh thu" icon="％" tone="purple" />
          </section>

          {tab === "overview" && (
            <>
              <section className="grid gap-5 xl:grid-cols-[0.9fr_1.35fr]">
                <div className="rounded-3xl border border-blue-100 bg-white p-5 shadow-sm md:p-6">
                  <SectionTitle title="Cơ cấu doanh thu theo nguồn" subtitle={selectedMonthLabel} />
                  <div className="mt-5 flex flex-wrap items-center justify-center gap-7">
                    <div className="relative h-52 w-52 shrink-0 rounded-full" style={{ background: breakdownGradient }}>
                      <div className="absolute inset-9 flex flex-col items-center justify-center rounded-full bg-white text-center">
                        <strong className="text-xl font-black text-slate-900">{money(revenueTotal)}</strong>
                        <span className="mt-1 text-xs font-bold text-slate-500">Tổng doanh thu</span>
                      </div>
                    </div>
                    <div className="min-w-[170px] flex-1 space-y-4">
                      {revenueBreakdown.map((item, index) => {
                        const color = ["bg-blue-500", "bg-emerald-500", "bg-amber-400"][index];
                        const percent = revenueTotal > 0 ? (item.total / revenueTotal) * 100 : 0;
                        return (
                          <div key={item.type}>
                            <div className="flex items-center justify-between gap-2 text-sm font-bold">
                              <span className="flex items-center gap-2"><span className={`h-3 w-3 rounded ${color}`} />{item.label}</span>
                              <span>{percent.toFixed(1).replace(".", ",")}%</span>
                            </div>
                            <p className="mt-1 pl-5 text-sm font-extrabold text-slate-700">{money(item.total)}</p>
                          </div>
                        );
                      })}
                      {revenueTotal === 0 && <p className="text-xs text-slate-400">Chưa có doanh thu trong tháng được chọn.</p>}
                    </div>
                  </div>
                </div>

                <div className="rounded-3xl border border-blue-100 bg-white p-5 shadow-sm md:p-6">
                  {month ? (
                    <>
                      <SectionTitle title="Tăng trưởng và so sánh doanh thu" subtitle={`So với ${monthLabel(comparison.previousKey)}`} />
                      <div className="mt-5 space-y-5">
                        <ComparisonBar label="Doanh thu" current={revenueTotal} previous={monthlySummary.find((item) => item.key === comparison.previousKey)?.income || 0} color="bg-blue-600" />
                        <ComparisonBar label="Chi phí" current={expenseTotal} previous={monthlySummary.find((item) => item.key === comparison.previousKey)?.cost || 0} color="bg-rose-500" />
                        <ComparisonBar label="Lợi nhuận" current={profit} previous={monthlySummary.find((item) => item.key === comparison.previousKey)?.profit || 0} color="bg-emerald-500" />
                      </div>
                      <div className="mt-5 grid grid-cols-3 gap-2 border-t border-slate-100 pt-4 text-center">
                        <GrowthValue label="Doanh thu" value={comparison.revenue} />
                        <GrowthValue label="Chi phí" value={comparison.expense} />
                        <GrowthValue label="Lợi nhuận" value={comparison.profit} />
                      </div>
                    </>
                  ) : (
                    <>
                      <SectionTitle title="Tổng hợp tài chính toàn thời gian" subtitle="Số liệu cộng dồn từ tất cả giao dịch đã ghi nhận" />
                      <div className="mt-6 grid gap-4 sm:grid-cols-3">
                        <MiniTotal label="Tổng doanh thu" value={money(allTimeRevenue)} />
                        <MiniTotal label="Tổng chi phí" value={money(allTimeExpenses)} />
                        <MiniTotal label="Lợi nhuận lũy kế" value={money(allTimeRevenue - allTimeExpenses)} />
                      </div>
                      <p className="mt-5 text-xs leading-5 text-slate-500">
                        Chọn một tháng ở bộ lọc phía trên để xem mức tăng trưởng và so sánh với tháng liền trước.
                      </p>
                    </>
                  )}
                </div>
              </section>

              <section className="grid gap-5 xl:grid-cols-[1.05fr_1fr]">
                <div className="overflow-hidden rounded-3xl border border-blue-100 bg-white shadow-sm">
                  <div className="flex items-center justify-between gap-3 p-5">
                    <SectionTitle title="Giao dịch thu – chi gần đây" subtitle={selectedMonthLabel} />
                    <button onClick={() => setTab("transactions")} className="text-sm font-bold text-blue-600 hover:text-blue-800">Xem tất cả →</button>
                  </div>
                  <TransactionTable rows={recentTransactions} isAdmin={isAdmin} onEditRevenue={openEditRevenue} onEditExpense={openEditExpense} onDelete={deleteTransaction} revenues={revenues} expenses={expenses} />
                </div>
                <div className="overflow-hidden rounded-3xl border border-blue-100 bg-white shadow-sm">
                  <div className="p-5"><SectionTitle title="Báo cáo tài chính theo tháng" subtitle="Tổng hợp doanh thu, chi phí và lợi nhuận" /></div>
                  <MonthlyTable rows={monthlySummary} />
                </div>
              </section>
            </>
          )}

          {tab === "revenues" && (
            <DataPanel
              title="Quản lý doanh thu"
              subtitle="Chỉ tính doanh thu có trạng thái đã xác nhận."
              action={isAdmin ? <button onClick={() => openAdd("revenue")} className="rounded-xl bg-blue-600 px-4 py-2.5 text-sm font-bold text-white hover:bg-blue-700">＋ Thêm khoản thu</button> : null}
            >
              <RevenueTable items={monthRevenues} isAdmin={isAdmin} onEdit={openEditRevenue} onDelete={(item) => void deleteTransaction("revenue", item.id, item.description)} />
            </DataPanel>
          )}

          {tab === "expenses" && (
            <DataPanel
              title="Quản lý chi phí"
              subtitle="Các khoản chi được tổng hợp theo ngày chi."
              action={isAdmin ? <button onClick={() => openAdd("expense")} className="rounded-xl bg-blue-600 px-4 py-2.5 text-sm font-bold text-white hover:bg-blue-700">＋ Thêm khoản chi</button> : null}
            >
              <ExpenseTable items={monthExpenses} isAdmin={isAdmin} onEdit={openEditExpense} onDelete={(item) => void deleteTransaction("expense", item.id, item.description)} />
            </DataPanel>
          )}

          {tab === "transactions" && (
            <DataPanel title="Toàn bộ giao dịch" subtitle={`Các giao dịch trong ${selectedMonthLabel}.`} action={isAdmin ? <div className="flex gap-2"><button onClick={() => openAdd("revenue")} className="rounded-xl bg-blue-600 px-3 py-2.5 text-xs font-bold text-white">＋ Khoản thu</button><button onClick={() => openAdd("expense")} className="rounded-xl bg-rose-600 px-3 py-2.5 text-xs font-bold text-white">＋ Khoản chi</button></div> : null}>
              <TransactionTable rows={recentTransactions} isAdmin={isAdmin} onEditRevenue={openEditRevenue} onEditExpense={openEditExpense} onDelete={deleteTransaction} revenues={revenues} expenses={expenses} />
            </DataPanel>
          )}

          {tab === "reports" && (
            <DataPanel title="Báo cáo tài chính theo tháng" subtitle="Tổng hợp các giao dịch đã ghi nhận theo từng tháng." action={null}>
              <div className="grid gap-4 p-5 sm:grid-cols-3">
                <MiniTotal label="Tổng doanh thu toàn thời gian" value={money(allTimeRevenue)} />
                <MiniTotal label="Tổng chi phí toàn thời gian" value={money(allTimeExpenses)} />
                <MiniTotal label="Lợi nhuận lũy kế" value={money(allTimeRevenue - allTimeExpenses)} />
              </div>
              <MonthlyTable rows={monthlySummary} />
            </DataPanel>
          )}

          {loading && <p className="text-center text-xs text-slate-400">Đang đồng bộ dữ liệu tài chính từ Supabase…</p>}
        </div>
      </main>

      {isAdmin && showForm && (
        <div className="fixed inset-0 z-50 flex items-center justify-center overflow-y-auto bg-slate-950/50 p-4">
          <form onSubmit={saveTransaction} className="my-8 w-full max-w-xl space-y-4 rounded-3xl bg-white p-6 shadow-2xl">
            <div className="flex items-center justify-between">
              <div>
                <p className="text-xs font-bold uppercase tracking-wider text-blue-600">{editingId ? "Cập nhật giao dịch" : "Giao dịch mới"}</p>
                <h2 className="mt-1 text-xl font-black">{formKind === "revenue" ? (editingId ? "Chỉnh sửa khoản thu" : "Thêm khoản thu") : (editingId ? "Chỉnh sửa khoản chi" : "Thêm khoản chi")}</h2>
              </div>
              <button type="button" onClick={() => setShowForm(false)} className="rounded-full px-3 py-1 text-2xl text-slate-400 hover:bg-slate-100">×</button>
            </div>

            <div className="grid gap-4 sm:grid-cols-2">
              {formKind === "revenue" ? (
                <div>
                  <label className="mb-1.5 block text-xs font-bold">Nguồn doanh thu</label>
                  <select value={revenueType} onChange={(event) => setRevenueType(event.target.value)} className={inputClass}>
                    <option value="B2B">B2B</option>
                    <option value="B2C">B2C</option>
                    <option value="RECRUITMENT_FEE">Phí tuyển dụng</option>
                  </select>
                </div>
              ) : (
                <div>
                  <label className="mb-1.5 block text-xs font-bold">Danh mục chi phí</label>
                  <select value={expenseCategory} onChange={(event) => setExpenseCategory(event.target.value)} className={inputClass}>
                    {expenseCategories.map((category) => <option key={category} value={category}>{category}</option>)}
                  </select>
                </div>
              )}
              <div>
                <label className="mb-1.5 block text-xs font-bold">Số tiền (VNĐ)</label>
                <input required min="1" type="number" value={amount} onChange={(event) => setAmount(event.target.value)} className={inputClass} placeholder="Nhập số tiền" />
              </div>
            </div>

            <div>
              <label className="mb-1.5 block text-xs font-bold">Nội dung giao dịch</label>
              <input required value={description} onChange={(event) => setDescription(event.target.value)} className={inputClass} placeholder={formKind === "revenue" ? "Ví dụ: Doanh thu dịch vụ CV" : "Ví dụ: Chi phí quảng cáo Facebook"} />
            </div>

            {formKind === "revenue" ? (
              <div>
                <label className="mb-1.5 block text-xs font-bold">Khách hàng / doanh nghiệp</label>
                <input value={customerName} onChange={(event) => setCustomerName(event.target.value)} className={inputClass} placeholder="Tên khách hàng hoặc doanh nghiệp" />
              </div>
            ) : (
              <div>
                <label className="mb-1.5 block text-xs font-bold">Người / đơn vị nhận tiền</label>
                <input value={paidTo} onChange={(event) => setPaidTo(event.target.value)} className={inputClass} placeholder="Tên nhà cung cấp hoặc người nhận" />
              </div>
            )}

            <div>
              <label className="mb-1.5 block text-xs font-bold">{formKind === "revenue" ? "Ngày thu" : "Ngày chi"}</label>
              <input required type="date" value={transactionDate} onChange={(event) => setTransactionDate(event.target.value)} className={inputClass} />
            </div>

            <div className="flex justify-end gap-2 border-t border-slate-100 pt-4">
              <button type="button" onClick={() => setShowForm(false)} className="rounded-xl border border-slate-200 px-4 py-2.5 text-sm font-bold text-slate-600">Hủy</button>
              <button disabled={saving} className="rounded-xl bg-blue-600 px-5 py-2.5 text-sm font-bold text-white disabled:opacity-50">{saving ? "Đang lưu…" : editingId ? "Cập nhật giao dịch" : "Lưu giao dịch"}</button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}

function MetricCard({ title, value, subtitle, icon, tone }: { title: string; value: string; subtitle: string; icon: string; tone: "green" | "red" | "cyan" | "purple" }) {
  const tones = {
    green: "bg-emerald-50 text-emerald-700 border-emerald-100",
    red: "bg-rose-50 text-rose-600 border-rose-100",
    cyan: "bg-cyan-50 text-cyan-800 border-cyan-100",
    purple: "bg-violet-50 text-violet-700 border-violet-100",
  };
  return (
    <div className={`relative overflow-hidden rounded-3xl border p-5 shadow-sm ${tones[tone]}`}>
      <div className="flex items-center gap-4">
        <div className="flex h-14 w-14 shrink-0 items-center justify-center rounded-2xl bg-white/80 text-3xl shadow-sm">{icon}</div>
        <div className="min-w-0">
          <p className="text-sm font-extrabold text-slate-700">{title}</p>
          <p className="mt-1 break-words text-xl font-black tracking-tight md:text-2xl">{value}</p>
        </div>
      </div>
      <p className="mt-3 text-xs font-semibold text-slate-500">{subtitle}</p>
      <div className="pointer-events-none absolute -bottom-8 -right-5 h-20 w-20 rounded-full bg-white/50" />
    </div>
  );
}

function SectionTitle({ title, subtitle }: { title: string; subtitle?: string }) {
  return <div><h2 className="text-lg font-black tracking-tight text-slate-900">{title}</h2>{subtitle && <p className="mt-1 text-xs text-slate-500">{subtitle}</p>}</div>;
}

function ComparisonBar({ label, current, previous, color }: { label: string; current: number; previous: number; color: string }) {
  const max = Math.max(current, previous, 1);
  const change = previous > 0 ? ((current - previous) / previous) * 100 : null;
  return (
    <div>
      <div className="mb-2 flex items-center justify-between gap-3 text-sm">
        <span className="font-bold text-slate-700">{label}</span>
        <span className="text-right text-xs text-slate-500">{previous > 0 ? `${change! >= 0 ? "+" : ""}${change!.toFixed(1)}% so với tháng trước` : "Chưa có dữ liệu tháng trước"}</span>
      </div>
      <div className="grid grid-cols-[1fr_auto] items-center gap-3">
        <div className="h-3 overflow-hidden rounded-full bg-slate-100"><div className={`h-full rounded-full ${color}`} style={{ width: `${(current / max) * 100}%` }} /></div>
        <strong className="text-xs tabular-nums text-slate-800">{money(current)}</strong>
      </div>
      <div className="mt-1 grid grid-cols-[1fr_auto] items-center gap-3">
        <div className="h-2 overflow-hidden rounded-full bg-slate-100"><div className="h-full rounded-full bg-sky-200" style={{ width: `${(previous / max) * 100}%` }} /></div>
        <span className="text-[11px] text-slate-400">{money(previous)} tháng trước</span>
      </div>
    </div>
  );
}

function GrowthValue({ label, value }: { label: string; value: number | null }) {
  const positive = value !== null && value >= 0;
  return <div><p className="text-[11px] text-slate-400">{label}</p><p className={`mt-1 text-sm font-black ${value === null ? "text-slate-400" : positive ? "text-emerald-600" : "text-rose-600"}`}>{value === null ? "—" : `${positive ? "▲ +" : "▼ "}${value.toFixed(1).replace(".", ",")}%`}</p></div>;
}

function DataPanel({ title, subtitle, action, children }: { title: string; subtitle: string; action: React.ReactNode; children: React.ReactNode }) {
  return <section className="overflow-hidden rounded-3xl border border-blue-100 bg-white shadow-sm"><div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 p-5"><div><h2 className="text-lg font-black">{title}</h2><p className="mt-1 text-xs text-slate-500">{subtitle}</p></div>{action}</div>{children}</section>;
}

function EmptyState({ text }: { text: string }) {
  return <div className="p-10 text-center text-sm text-slate-400">{text}</div>;
}

function RevenueTable({ items, isAdmin, onEdit, onDelete }: { items: Revenue[]; isAdmin: boolean; onEdit: (item: Revenue) => void; onDelete: (item: Revenue) => void }) {
  if (!items.length) return <EmptyState text="Không có khoản thu đã xác nhận trong khoảng thời gian đang chọn." />;
  return (
    <div className="overflow-x-auto"><table className="w-full min-w-[720px] text-left text-sm">
      <thead className="bg-slate-50 text-xs uppercase text-slate-500"><tr><th className="px-5 py-4">Ngày</th><th className="px-5 py-4">Nguồn</th><th className="px-5 py-4">Nội dung</th><th className="px-5 py-4">Khách hàng</th><th className="px-5 py-4 text-right">Số tiền</th>{isAdmin && <th className="px-5 py-4 text-center">Thao tác</th>}</tr></thead>
      <tbody>{items.map((item) => <tr key={item.id} className="border-t border-slate-100 hover:bg-slate-50"><td className="px-5 py-4">{dateText(item.payment_date)}</td><td className="px-5 py-4"><span className="rounded-full bg-blue-50 px-2.5 py-1 text-xs font-bold text-blue-700">{revenueTypeLabel(item.revenue_type)}</span></td><td className="px-5 py-4 font-semibold">{item.description}</td><td className="px-5 py-4 text-slate-500">{item.customer_name || "—"}</td><td className="px-5 py-4 text-right font-black text-emerald-700">{money(Number(item.amount))}</td>{isAdmin && <td className="px-5 py-4"><div className="flex justify-center gap-2"><button onClick={() => onEdit(item)} className="text-xs font-bold text-blue-600">Sửa</button><button onClick={() => onDelete(item)} className="text-xs font-bold text-rose-600">Xóa</button></div></td>}</tr>)}</tbody>
    </table></div>
  );
}

function ExpenseTable({ items, isAdmin, onEdit, onDelete }: { items: Expense[]; isAdmin: boolean; onEdit: (item: Expense) => void; onDelete: (item: Expense) => void }) {
  if (!items.length) return <EmptyState text="Không có khoản chi trong khoảng thời gian đang chọn." />;
  return (
    <div className="overflow-x-auto"><table className="w-full min-w-[680px] text-left text-sm">
      <thead className="bg-slate-50 text-xs uppercase text-slate-500"><tr><th className="px-5 py-4">Ngày</th><th className="px-5 py-4">Danh mục</th><th className="px-5 py-4">Nội dung</th><th className="px-5 py-4">Đơn vị nhận</th><th className="px-5 py-4 text-right">Số tiền</th>{isAdmin && <th className="px-5 py-4 text-center">Thao tác</th>}</tr></thead>
      <tbody>{items.map((item) => <tr key={item.id} className="border-t border-slate-100 hover:bg-slate-50"><td className="px-5 py-4">{dateText(item.expense_date)}</td><td className="px-5 py-4">{item.category}</td><td className="px-5 py-4 font-semibold">{item.description}</td><td className="px-5 py-4 text-slate-500">{item.paid_to || "—"}</td><td className="px-5 py-4 text-right font-black text-rose-600">{money(Number(item.amount))}</td>{isAdmin && <td className="px-5 py-4"><div className="flex justify-center gap-2"><button onClick={() => onEdit(item)} className="text-xs font-bold text-blue-600">Sửa</button><button onClick={() => onDelete(item)} className="text-xs font-bold text-rose-600">Xóa</button></div></td>}</tr>)}</tbody>
    </table></div>
  );
}

type TransactionRow = {
  id: string;
  date: string;
  type: "Thu" | "Chi";
  category: string;
  description: string;
  party: string;
  amount: number;
};

function TransactionTable({ rows, isAdmin, onEditRevenue, onEditExpense, onDelete, revenues, expenses }: {
  rows: TransactionRow[];
  isAdmin: boolean;
  onEditRevenue: (item: Revenue) => void;
  onEditExpense: (item: Expense) => void;
  onDelete: (kind: FormKind, id: string, description: string) => void;
  revenues: Revenue[];
  expenses: Expense[];
}) {
  if (!rows.length) return <EmptyState text="Không có giao dịch trong khoảng thời gian đang chọn." />;

  const totalIncome = rows.filter((row) => row.type === "Thu").reduce((sum, row) => sum + row.amount, 0);
  const totalExpense = rows.filter((row) => row.type === "Chi").reduce((sum, row) => sum + row.amount, 0);

  return (
    <div className="overflow-x-auto">
      <table className="w-full min-w-[900px] text-left text-sm">
        <thead className="bg-slate-50 text-xs uppercase text-slate-500">
          <tr>
            <th className="px-4 py-3">STT</th>
            <th className="px-4 py-3">Ngày giao dịch</th>
            <th className="px-4 py-3">Loại</th>
            <th className="px-4 py-3">Danh mục / nguồn</th>
            <th className="px-4 py-3">Nội dung chi tiết</th>
            <th className="px-4 py-3">Khách hàng / đơn vị nhận</th>
            <th className="px-4 py-3 text-right">Số tiền</th>
            {isAdmin && <th className="px-4 py-3 text-center">Thao tác</th>}
          </tr>
        </thead>
        <tbody>
          {rows.map((row, index) => {
            const revenue = row.type === "Thu" ? revenues.find((item) => item.id === row.id) : undefined;
            const expense = row.type === "Chi" ? expenses.find((item) => item.id === row.id) : undefined;
            return (
              <tr key={`${row.type}-${row.id}`} className="border-t border-slate-100 hover:bg-slate-50">
                <td className="px-4 py-3 text-slate-400">{index + 1}</td>
                <td className="whitespace-nowrap px-4 py-3 text-slate-600">{dateText(row.date)}</td>
                <td className="px-4 py-3">
                  <span className={`rounded-full px-2.5 py-1 text-xs font-bold ${row.type === "Thu" ? "bg-emerald-50 text-emerald-700" : "bg-rose-50 text-rose-600"}`}>
                    {row.type}
                  </span>
                </td>
                <td className="px-4 py-3 font-semibold text-slate-700">{row.category}</td>
                <td className="max-w-xs px-4 py-3 font-semibold text-slate-800">{row.description}</td>
                <td className="px-4 py-3 text-slate-500">{row.party}</td>
                <td className={`whitespace-nowrap px-4 py-3 text-right font-black ${row.type === "Thu" ? "text-emerald-700" : "text-rose-600"}`}>
                  {row.type === "Thu" ? "+" : "−"} {money(row.amount)}
                </td>
                {isAdmin && (
                  <td className="px-4 py-3">
                    <div className="flex justify-center gap-2">
                      {revenue && <button onClick={() => onEditRevenue(revenue)} className="text-xs font-bold text-blue-600">Sửa</button>}
                      {expense && <button onClick={() => onEditExpense(expense)} className="text-xs font-bold text-blue-600">Sửa</button>}
                      <button onClick={() => void onDelete(row.type === "Thu" ? "revenue" : "expense", row.id, row.description)} className="text-xs font-bold text-rose-600">Xóa</button>
                    </div>
                  </td>
                )}
              </tr>
            );
          })}
        </tbody>
        <tfoot className="border-t-2 border-slate-200 bg-slate-50">
          <tr>
            <td colSpan={6} className="px-4 py-3 text-right text-xs font-bold uppercase text-slate-600">Tổng thu / Tổng chi</td>
            <td className="px-4 py-3 text-right text-xs font-black">
              <span className="block text-emerald-700">+ {money(totalIncome)}</span>
              <span className="mt-1 block text-rose-600">− {money(totalExpense)}</span>
            </td>
            {isAdmin && <td />}
          </tr>
          <tr>
            <td colSpan={6} className="px-4 pb-4 text-right text-xs font-bold uppercase text-slate-600">Chênh lệch thu – chi</td>
            <td className={`px-4 pb-4 text-right text-sm font-black ${totalIncome - totalExpense >= 0 ? "text-emerald-700" : "text-rose-600"}`}>
              {money(totalIncome - totalExpense)}
            </td>
            {isAdmin && <td />}
          </tr>
        </tfoot>
      </table>
      <div className="border-t border-slate-100 bg-white px-4 py-3 text-xs text-slate-500">
        Tổng cộng {rows.length} giao dịch trong khoảng thời gian đang chọn · Dữ liệu lấy trực tiếp từ Supabase.
      </div>
    </div>
  );
}

function MonthlyTable({ rows }: { rows: { key: string; income: number; cost: number; profit: number; margin: number }[] }) {
  if (!rows.length) return <EmptyState text="Chưa có dữ liệu để lập báo cáo." />;
  return (
    <div className="overflow-x-auto"><table className="w-full min-w-[720px] text-left text-sm">
      <thead className="bg-slate-50 text-xs uppercase text-slate-500"><tr><th className="px-5 py-4">Tháng</th><th className="px-5 py-4 text-right">Doanh thu</th><th className="px-5 py-4 text-right">Chi phí</th><th className="px-5 py-4 text-right">Lợi nhuận</th><th className="px-5 py-4 text-right">Biên lợi nhuận</th></tr></thead>
      <tbody>{rows.map((item) => <tr key={item.key} className="border-t border-slate-100 hover:bg-slate-50"><td className="px-5 py-4 font-bold">{monthLabel(item.key)}</td><td className="px-5 py-4 text-right font-bold text-emerald-700">{money(item.income)}</td><td className="px-5 py-4 text-right font-bold text-rose-600">{money(item.cost)}</td><td className={`px-5 py-4 text-right font-black ${item.profit >= 0 ? "text-emerald-700" : "text-rose-600"}`}>{money(item.profit)}</td><td className="px-5 py-4 text-right font-bold">{item.margin.toFixed(1).replace(".", ",")} %</td></tr>)}</tbody>
    </table></div>
  );
}

function MiniTotal({ label, value }: { label: string; value: string }) {
  return <div className="rounded-2xl bg-blue-50 p-4"><p className="text-xs font-semibold text-slate-500">{label}</p><p className="mt-2 break-words text-lg font-black text-blue-700">{value}</p></div>;
}
