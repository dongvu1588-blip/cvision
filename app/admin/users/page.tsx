 "use client";

import { FormEvent, useCallback, useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { supabase } from "@/lib/supabase";

type StaffUser = {
  id: string;
  full_name: string | null;
  role: string | null;
};

type Membership = {
  id: string;
  plan: string;
  billing_cycle: string;
  status: string;
  start_at: string;
  end_at: string | null;
};

type Customer = {
  id: string;
  full_name: string | null;
  role: string;
  email: string;
  membership: Membership | null;
};

export default function AdminUsersPage() {
  const router = useRouter();

  const [users, setUsers] = useState<StaffUser[]>([]);
  const [customers, setCustomers] = useState<Customer[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadingCustomers, setLoadingCustomers] = useState(true);
  const [saving, setSaving] = useState(false);
  const [assigning, setAssigning] = useState(false);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");

  const [fullName, setFullName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [role, setRole] = useState("recruiter");

  const [selectedUser, setSelectedUser] = useState<StaffUser | null>(null);
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [changingPassword, setChangingPassword] = useState(false);

  // Tìm kiếm và chọn khách hàng được tách riêng để không làm mất lựa chọn.
  const [searchCustomer, setSearchCustomer] = useState("");
  const [selectedCustomerId, setSelectedCustomerId] = useState("");
  const [selectedPlan, setSelectedPlan] = useState("student");
  const [billingCycle, setBillingCycle] = useState("monthly");

  const selectedCustomer = useMemo(
    () => customers.find((customer) => customer.id === selectedCustomerId) || null,
    [customers, selectedCustomerId]
  );

  const filteredCustomers = useMemo(() => {
    const keyword = searchCustomer.trim().toLowerCase();
    if (!keyword) return customers;
    return customers.filter((customer) =>
      `${customer.full_name || ""} ${customer.email}`.toLowerCase().includes(keyword)
    );
  }, [customers, searchCustomer]);

  const getToken = useCallback(async () => {
    const { data, error: sessionError } = await supabase.auth.getSession();
    if (sessionError || !data.session) {
      router.replace("/admin/login");
      return null;
    }
    return data.session.access_token;
  }, [router]);

  const loadUsers = useCallback(async () => {
    setLoading(true);
    try {
      const token = await getToken();
      if (!token) return;
      const response = await fetch("/api/admin/users", {
        headers: { Authorization: `Bearer ${token}` },
        cache: "no-store",
      });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error || "Không tải được danh sách nhân viên.");
      setUsers(result.users || []);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Không tải được danh sách nhân viên.");
      setUsers([]);
    } finally {
      setLoading(false);
    }
  }, [getToken]);

  const loadCustomers = useCallback(async () => {
    setLoadingCustomers(true);
    try {
      const token = await getToken();
      if (!token) return;
      const response = await fetch("/api/admin/memberships", {
        headers: { Authorization: `Bearer ${token}` },
        cache: "no-store",
      });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error || "Không tải được danh sách khách hàng.");
      const loaded: Customer[] = result.customers || [];
      setCustomers(loaded);
      setSelectedCustomerId((current) => {
        // Nếu chỉ có một khách hàng thì tự chọn để Admin không phải bấm thêm.
        if (current && loaded.some((customer) => customer.id === current)) return current;
        return loaded.length === 1 ? loaded[0].id : "";
      });
    } catch (err) {
      setError(err instanceof Error ? err.message : "Không tải được danh sách khách hàng.");
      setCustomers([]);
      setSelectedCustomerId("");
    } finally {
      setLoadingCustomers(false);
    }
  }, [getToken]);

  useEffect(() => {
    void loadUsers();
    void loadCustomers();
  }, [loadUsers, loadCustomers]);

  async function handleCreate(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError("");
    setSuccess("");
    setSaving(true);
    try {
      const token = await getToken();
      if (!token) return;
      const response = await fetch("/api/admin/users", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({ full_name: fullName, email, password, role }),
      });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error || "Không tạo được tài khoản.");
      const roleText = role === "candidate" ? "khách hàng" : role === "admin" ? "Admin" : "Recruiter";
      setSuccess(`Đã tạo tài khoản ${roleText} ${result.user?.email || email} thành công.`);
      setFullName("");
      setEmail("");
      setPassword("");
      setRole("recruiter");
      if (result.user?.role === "candidate") await loadCustomers();
      else await loadUsers();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Không tạo được tài khoản.");
    } finally {
      setSaving(false);
    }
  }

  function openPasswordDialog(user: StaffUser) {
    setSelectedUser(user);
    setNewPassword("");
    setConfirmPassword("");
    setError("");
    setSuccess("");
  }

  function closePasswordDialog() {
    if (changingPassword) return;
    setSelectedUser(null);
    setNewPassword("");
    setConfirmPassword("");
  }

  async function handleChangePassword(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError("");
    setSuccess("");
    if (!selectedUser) return;
    if (newPassword.length < 8) {
      setError("Mật khẩu mới phải có ít nhất 8 ký tự.");
      return;
    }
    if (newPassword !== confirmPassword) {
      setError("Mật khẩu xác nhận không khớp.");
      return;
    }
    setChangingPassword(true);
    try {
      const token = await getToken();
      if (!token) return;
      const response = await fetch("/api/admin/users", {
        method: "PATCH",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({ user_id: selectedUser.id, new_password: newPassword }),
      });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error || "Không thể đổi mật khẩu nhân viên.");
      setSuccess("Đổi mật khẩu nhân viên thành công.");
      setSelectedUser(null);
      setNewPassword("");
      setConfirmPassword("");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Không thể đổi mật khẩu.");
    } finally {
      setChangingPassword(false);
    }
  }

  async function handleAssignMembership(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError("");
    setSuccess("");
    if (!selectedCustomer) {
      setError("Bạn cần chọn một khách hàng trong danh sách trước khi cấp gói.");
      return;
    }
    setAssigning(true);
    try {
      const token = await getToken();
      if (!token) return;
      const response = await fetch("/api/admin/memberships", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          user_id: selectedCustomer.id,
          plan: selectedPlan,
          billing_cycle: billingCycle,
        }),
      });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error || "Không thể cấp gói thành viên.");
      setSuccess(`Đã cấp gói ${selectedPlan.toUpperCase()} cho ${selectedCustomer.full_name || selectedCustomer.email} thành công.`);
      await loadCustomers();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Không thể cấp gói thành viên.");
    } finally {
      setAssigning(false);
    }
  }

  async function handleLogout() {
    await supabase.auth.signOut();
    router.replace("/admin/login");
  }

  function formatDate(value: string | null) {
    return value ? new Date(value).toLocaleDateString("vi-VN") : "Không giới hạn";
  }

  const roleLabel = role === "candidate" ? "khách hàng" : role === "admin" ? "Admin" : "Recruiter";

  return (
    <div className="min-h-screen bg-gradient-to-br from-sky-50 via-white to-blue-50 px-4 py-8 text-slate-800 md:px-8">
      <div className="mx-auto max-w-7xl">
        <header className="mb-8 flex flex-wrap items-center justify-between gap-4">
          <div>
            <a href="/admin/dashboard" className="text-sm font-semibold text-sky-700">← Quay lại Dashboard</a>
            <h1 className="mt-3 text-2xl font-extrabold md:text-3xl">Quản lý tài khoản</h1>
            <p className="mt-1 text-sm text-slate-500">Quản lý nhân viên, tạo tài khoản khách hàng và cấp gói thành viên D-CAREER.</p>
          </div>
          <button type="button" onClick={handleLogout} className="rounded-lg bg-red-50 px-4 py-2 text-sm font-semibold text-red-600 hover:bg-red-100">Đăng xuất</button>
        </header>

        {error && <div className="mb-5 rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-700">{error}</div>}
        {success && <div className="mb-5 rounded-xl border border-emerald-200 bg-emerald-50 p-4 text-sm text-emerald-800">{success}</div>}

        <section className="mb-8 rounded-2xl border border-slate-100 bg-white p-5 shadow-sm md:p-7">
          <h2 className="text-lg font-bold">Tạo tài khoản mới</h2>
          <p className="mt-1 text-sm text-slate-500">Admin có thể tạo tài khoản nội bộ hoặc tài khoản khách hàng.</p>
          <form onSubmit={handleCreate} className="mt-6 grid grid-cols-1 gap-4 md:grid-cols-2">
            <label className="text-sm font-semibold">Họ và tên
              <input required value={fullName} onChange={(e) => setFullName(e.target.value)} className="mt-2 w-full rounded-xl border border-slate-200 px-4 py-3 font-normal outline-none focus:border-sky-500" placeholder="Nguyễn Văn A" />
            </label>
            <label className="text-sm font-semibold">Email đăng nhập
              <input required type="email" value={email} onChange={(e) => setEmail(e.target.value)} className="mt-2 w-full rounded-xl border border-slate-200 px-4 py-3 font-normal outline-none focus:border-sky-500" placeholder="email@example.com" />
            </label>
            <label className="text-sm font-semibold">Mật khẩu khởi tạo
              <input required type="password" minLength={8} value={password} onChange={(e) => setPassword(e.target.value)} className="mt-2 w-full rounded-xl border border-slate-200 px-4 py-3 font-normal outline-none focus:border-sky-500" placeholder="Ít nhất 8 ký tự" autoComplete="new-password" />
            </label>
            <label className="text-sm font-semibold">Loại tài khoản
              <select value={role} onChange={(e) => setRole(e.target.value)} className="mt-2 w-full rounded-xl border border-slate-200 bg-white px-4 py-3 font-normal outline-none focus:border-sky-500">
                <option value="recruiter">Recruiter – Nhân viên tuyển dụng</option>
                <option value="admin">Admin – Quản trị viên</option>
                <option value="candidate">Candidate – Khách hàng</option>
              </select>
            </label>
            {role === "candidate" && <div className="rounded-xl border border-blue-100 bg-blue-50 p-4 text-sm text-blue-800 md:col-span-2">Tài khoản được tạo với quyền Candidate và có thể đăng nhập khu vực khách hàng tại /candidate/dashboard.</div>}
            <div className="md:col-span-2">
              <button type="submit" disabled={saving} className="rounded-xl bg-sky-600 px-6 py-3 text-sm font-bold text-white hover:bg-sky-700 disabled:opacity-60">{saving ? "Đang tạo..." : `Tạo tài khoản ${roleLabel}`}</button>
            </div>
          </form>
        </section>

        <section className="mb-8 rounded-2xl border border-slate-100 bg-white p-5 shadow-sm md:p-7">
          <div className="mb-5 flex items-center justify-between gap-3">
            <div><h2 className="text-lg font-bold">Danh sách nhân viên</h2><p className="mt-1 text-sm text-slate-500">Tài khoản nội bộ của D-CAREER.</p></div>
            <button type="button" onClick={loadUsers} disabled={loading} className="rounded-lg border border-slate-200 px-4 py-2 text-sm font-semibold hover:bg-slate-50">Làm mới</button>
          </div>
          {loading ? <p className="py-8 text-center text-sm text-slate-400">Đang tải...</p> : (
            <div className="overflow-x-auto">
              <table className="w-full min-w-[650px] text-left text-sm">
                <thead><tr className="border-b border-slate-100 text-slate-500"><th className="px-3 py-3">Họ và tên</th><th className="px-3 py-3">ID tài khoản</th><th className="px-3 py-3">Vai trò</th><th className="px-3 py-3 text-right">Thao tác</th></tr></thead>
                <tbody>
                  {users.map((user) => <tr key={user.id} className="border-b border-slate-50">
                    <td className="px-3 py-4 font-semibold">{user.full_name || "Chưa cập nhật"}</td>
                    <td className="px-3 py-4 font-mono text-xs text-slate-500">{user.id}</td>
                    <td className="px-3 py-4"><span className="rounded-full bg-sky-50 px-3 py-1 text-xs font-semibold text-sky-700">{user.role === "admin" ? "Admin" : "Recruiter"}</span></td>
                    <td className="px-3 py-4 text-right">{user.role === "recruiter" ? <button type="button" onClick={() => openPasswordDialog(user)} className="rounded-lg border border-sky-200 bg-sky-50 px-3 py-2 text-xs font-bold text-sky-700 hover:bg-sky-100">Đổi mật khẩu</button> : <span className="text-xs text-slate-400">Tài khoản quản trị</span>}</td>
                  </tr>)}
                  {users.length === 0 && <tr><td colSpan={4} className="px-3 py-8 text-center text-slate-400">Chưa có tài khoản nhân viên.</td></tr>}
                </tbody>
              </table>
            </div>
          )}
        </section>

        <section className="mb-8 rounded-2xl border border-emerald-100 bg-white p-5 shadow-sm md:p-7">
          <div className="mb-6">
            <p className="text-xs font-bold uppercase tracking-[0.18em] text-emerald-700">Membership Management</p>
            <h2 className="mt-2 text-xl font-black text-slate-900">Cấp gói thành viên cho khách hàng</h2>
            <p className="mt-1 text-sm text-slate-500">Chọn khách hàng trong danh sách, sau đó chọn gói và thời hạn.</p>
          </div>

          <div className="mb-5">
            <label htmlFor="customer-search" className="mb-2 block text-sm font-bold text-slate-700">Tìm khách hàng theo tên hoặc email</label>
            <input id="customer-search" type="search" value={searchCustomer} onChange={(e) => setSearchCustomer(e.target.value)} placeholder="Nhập tên hoặc email khách hàng..." className="w-full rounded-xl border border-slate-200 px-4 py-3 outline-none focus:border-emerald-500" />
            <div className="mt-3 max-h-64 overflow-y-auto rounded-xl border border-slate-100">
              {loadingCustomers ? <p className="p-4 text-sm text-slate-400">Đang tải danh sách khách hàng...</p> :
                filteredCustomers.length === 0 ? <p className="p-4 text-sm text-slate-400">Không tìm thấy khách hàng phù hợp.</p> :
                filteredCustomers.map((customer) => {
                  const isSelected = selectedCustomerId === customer.id;
                  return <button type="button" key={customer.id} aria-pressed={isSelected} onClick={() => setSelectedCustomerId(customer.id)} className={`flex w-full flex-col gap-1 border-b border-slate-100 px-4 py-3 text-left transition last:border-0 hover:bg-emerald-50 ${isSelected ? "bg-emerald-50 ring-1 ring-inset ring-emerald-300" : "bg-white"}`}>
                    <span className="text-sm font-bold text-slate-800">{customer.full_name || "Chưa cập nhật họ tên"} {isSelected ? "✓ Đã chọn" : ""}</span>
                    <span className="text-xs text-slate-500">{customer.email}</span>
                    <span className="text-xs text-slate-400">{customer.membership ? `Gói gần nhất: ${customer.membership.plan.toUpperCase()}` : "Chưa có gói thành viên"}</span>
                    <span className={`mt-1 text-xs font-bold ${isSelected ? "text-emerald-700" : "text-blue-600"}`}>
                      {isSelected ? "✓ Đang được chọn" : "Bấm vào đây để chọn khách hàng"}
                    </span>
                  </button>;
                })}
            </div>
            {selectedCustomer && <div className="mt-3 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-emerald-200 bg-emerald-50 p-4">
              <div><p className="text-xs font-bold uppercase text-emerald-700">Khách hàng được chọn</p><p className="mt-1 font-bold text-slate-900">{selectedCustomer.full_name || "Khách hàng"}</p><p className="text-sm text-slate-600">{selectedCustomer.email}</p></div>
              <button type="button" onClick={() => setSelectedCustomerId("")} className="rounded-lg border border-emerald-300 px-3 py-2 text-xs font-bold text-emerald-800 hover:bg-white">Bỏ chọn</button>
            </div>}
          </div>

          <form onSubmit={handleAssignMembership} className="grid gap-5 lg:grid-cols-2">
            <label className="block text-sm font-bold text-slate-700">Chọn gói thành viên
              <select value={selectedPlan} onChange={(e) => setSelectedPlan(e.target.value)} className="mt-2 w-full cursor-pointer rounded-xl border border-slate-200 bg-white px-4 py-3 font-normal outline-none focus:border-emerald-500">
                <option value="student">STUDENT – 19.000đ/tháng</option>
                <option value="pro">PRO – 39.000đ/tháng</option>
              </select>
            </label>
            <label className="block text-sm font-bold text-slate-700">Thời hạn gói
              <select value={billingCycle} onChange={(e) => setBillingCycle(e.target.value)} className="mt-2 w-full cursor-pointer rounded-xl border border-slate-200 bg-white px-4 py-3 font-normal outline-none focus:border-emerald-500">
                <option value="monthly">1 tháng</option>
                <option value="yearly">1 năm</option>
              </select>
            </label>
            <div className="lg:col-span-2">
              <button type="submit" disabled={assigning || loadingCustomers || !selectedCustomerId} className="rounded-xl bg-emerald-700 px-6 py-3.5 text-sm font-extrabold text-white transition hover:bg-emerald-800 disabled:cursor-not-allowed disabled:opacity-50">
                {assigning ? "Đang cấp gói..." : selectedCustomer ? `Cấp ${selectedPlan.toUpperCase()} cho ${selectedCustomer.full_name || selectedCustomer.email}` : "Chọn khách hàng trước khi cấp gói"}
              </button>
              {!selectedCustomer && <p className="mt-2 text-xs text-slate-500">Hãy bấm vào một khách hàng trong danh sách phía trên để bật nút cấp gói.</p>}
            </div>
          </form>
        </section>

        <section className="rounded-2xl border border-slate-100 bg-white p-5 shadow-sm md:p-7">
          <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
            <div><h2 className="text-lg font-bold">Danh sách khách hàng và gói thành viên</h2><p className="mt-1 text-sm text-slate-500">Theo dõi gói đã cấp và thời hạn sử dụng.</p></div>
            <button type="button" onClick={loadCustomers} disabled={loadingCustomers} className="rounded-lg border border-slate-200 px-4 py-2 text-sm font-semibold hover:bg-slate-50">Làm mới</button>
          </div>
          {loadingCustomers ? <p className="py-8 text-center text-sm text-slate-400">Đang tải...</p> : (
            <div className="overflow-x-auto">
              <table className="w-full min-w-[750px] text-left text-sm">
                <thead><tr className="border-b border-slate-100 text-slate-500"><th className="px-3 py-3">Khách hàng</th><th className="px-3 py-3">Email</th><th className="px-3 py-3">Gói gần nhất</th><th className="px-3 py-3">Ngày hết hạn</th><th className="px-3 py-3">Trạng thái</th></tr></thead>
                <tbody>
                  {customers.map((customer) => {
                    const membership = customer.membership;
                    const expired = Boolean(membership?.end_at && new Date(membership.end_at).getTime() < Date.now());
                    const active = Boolean(membership && membership.status === "active" && !expired);
                    return <tr key={customer.id} className="border-b border-slate-50">
                      <td className="px-3 py-4 font-semibold">{customer.full_name || "Chưa cập nhật"}</td>
                      <td className="px-3 py-4 text-slate-500">{customer.email || "Không có email"}</td>
                      <td className="px-3 py-4">{membership ? <span className="rounded-full bg-emerald-50 px-3 py-1 text-xs font-bold text-emerald-700">{membership.plan.toUpperCase()}</span> : <span className="text-xs text-slate-400">Chưa cấp</span>}</td>
                      <td className="px-3 py-4 text-slate-500">{membership ? formatDate(membership.end_at) : "—"}</td>
                      <td className="px-3 py-4">{membership ? <span className={`rounded-full px-3 py-1 text-xs font-bold ${active ? "bg-emerald-50 text-emerald-700" : "bg-red-50 text-red-600"}`}>{active ? "Đang hoạt động" : "Hết hạn / Ngừng"}</span> : <span className="text-xs text-slate-400">FREE mặc định</span>}</td>
                    </tr>;
                  })}
                  {customers.length === 0 && <tr><td colSpan={5} className="px-3 py-8 text-center text-slate-400">Chưa có tài khoản khách hàng. Bạn có thể tạo Candidate ở phần trên.</td></tr>}
                </tbody>
              </table>
            </div>
          )}
        </section>
      </div>

      {selectedUser && <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4">
        <div className="w-full max-w-md rounded-2xl bg-white p-6 shadow-2xl">
          <div className="mb-5 flex items-start justify-between"><div><h2 className="text-xl font-bold">Đổi mật khẩu nhân viên</h2><p className="mt-1 text-sm text-slate-500">{selectedUser.full_name || "Nhân viên"}</p></div><button type="button" onClick={closePasswordDialog} disabled={changingPassword} className="text-2xl text-slate-400">×</button></div>
          <form onSubmit={handleChangePassword} className="space-y-4">
            <label className="block text-sm font-semibold">Mật khẩu mới<input required type="password" minLength={8} value={newPassword} onChange={(e) => setNewPassword(e.target.value)} className="mt-2 w-full rounded-xl border border-slate-200 px-4 py-3 font-normal" /></label>
            <label className="block text-sm font-semibold">Xác nhận mật khẩu<input required type="password" minLength={8} value={confirmPassword} onChange={(e) => setConfirmPassword(e.target.value)} className="mt-2 w-full rounded-xl border border-slate-200 px-4 py-3 font-normal" /></label>
            <div className="flex justify-end gap-3"><button type="button" onClick={closePasswordDialog} disabled={changingPassword} className="rounded-xl border px-4 py-3 text-sm font-semibold">Hủy</button><button type="submit" disabled={changingPassword} className="rounded-xl bg-sky-600 px-5 py-3 text-sm font-bold text-white disabled:opacity-50">{changingPassword ? "Đang cập nhật..." : "Cập nhật"}</button></div>
          </form>
        </div>
      </div>}
    </div>
  );
}
