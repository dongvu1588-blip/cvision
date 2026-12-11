"use client";

import Link from "next/link";
import { FormEvent, useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { supabase } from "@/lib/supabase";
import {
  CandidateCareerExtras,
  getCandidateCareerExtras,
  saveCandidateCareerExtras,
} from "@/lib/career-storage";

type Profile = {
  id: string;
  full_name: string;
  email: string;
  phone: string | null;
  address: string | null;
  birth_date: string | null;
};

export default function CandidateProfilePage() {
  const router = useRouter();
  const [profile, setProfile] = useState<Profile | null>(null);
  const [plan, setPlan] = useState("free");

  const [fullName, setFullName] = useState("");
  const [phone, setPhone] = useState("");
  const [address, setAddress] = useState("");
  const [birthDate, setBirthDate] = useState("");

  const [extras, setExtras] = useState<CandidateCareerExtras>({
    education: "",
    skills: "",
    targetRole: "",
    preferredLocation: "",
    careerGoal: "",
    openToWork: true,
  });

  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");

  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [changingPassword, setChangingPassword] = useState(false);
  const [passwordMessage, setPasswordMessage] = useState("");
  const [passwordError, setPasswordError] = useState("");

  useEffect(() => {
    let active = true;
    async function load() {
      const {
        data: { session },
      } = await supabase.auth.getSession();
      if (!session) {
        router.replace("/candidate/login");
        return;
      }

      const headers = { Authorization: `Bearer ${session.access_token}` };

      const [response, membershipRes] = await Promise.all([
        fetch("/api/candidate/profile", { headers, cache: "no-store" }),
        fetch("/api/candidate/membership", { headers, cache: "no-store" }),
      ]);

      const result = await response.json();
      const membershipJson = await membershipRes.json().catch(() => null);

      if (!active) return;

      if (!response.ok) {
        setError(result.error || "Không tải được hồ sơ.");
        if (response.status === 401 || response.status === 403) {
          router.replace("/candidate/login");
        }
      } else {
        const p = result.profile as Profile;
        setProfile(p);
        setFullName(p.full_name || "");
        setPhone(p.phone || "");
        setAddress(p.address || "");
        setBirthDate(p.birth_date || "");
        setExtras(getCandidateCareerExtras(p.id || session.user.id));
      }

      if (membershipRes.ok && membershipJson?.membership?.plan) {
        setPlan(membershipJson.membership.plan);
      }

      setLoading(false);
    }
    void load();
    return () => {
      active = false;
    };
  }, [router]);

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setSaving(true);
    setError("");
    setMessage("");

    const {
      data: { session },
    } = await supabase.auth.getSession();
    if (!session) {
      router.replace("/candidate/login");
      return;
    }

    const response = await fetch("/api/candidate/profile", {
      method: "PATCH",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${session.access_token}`,
      },
      body: JSON.stringify({
        full_name: fullName,
        phone,
        address,
        birth_date: birthDate || null,
      }),
    });

    const result = await response.json();
    if (!response.ok) {
      setError(result.error || "Không thể lưu hồ sơ.");
    } else {
      setProfile(result.profile);
      saveCandidateCareerExtras(extras, profile?.id || session.user.id);
      setMessage(
        "Đã cập nhật hồ sơ cá nhân và định hướng nghề nghiệp thành công."
      );
    }
    setSaving(false);
  }

  async function handleChangePassword(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setPasswordError("");
    setPasswordMessage("");

    if (newPassword.length < 8) {
      setPasswordError("Mật khẩu mới cần có ít nhất 8 ký tự.");
      return;
    }

    if (newPassword !== confirmPassword) {
      setPasswordError("Mật khẩu xác nhận không khớp.");
      return;
    }

    setChangingPassword(true);
    try {
      const { error: updateErr } = await supabase.auth.updateUser({
        password: newPassword,
      });

      if (updateErr) {
        throw new Error(updateErr.message);
      }

      setNewPassword("");
      setConfirmPassword("");
      setPasswordMessage("Đã đổi mật khẩu tài khoản thành công.");
    } catch (err) {
      setPasswordError(
        err instanceof Error
          ? "Không thể đổi mật khẩu: " + err.message
          : "Đã xảy ra lỗi khi đổi mật khẩu."
      );
    } finally {
      setChangingPassword(false);
    }
  }

  if (loading) {
    return (
      <main className="flex min-h-screen items-center justify-center bg-slate-50 p-10 text-center text-sm font-semibold text-slate-500">
        Đang tải hồ sơ tài khoản...
      </main>
    );
  }

  const inputClass =
    "mt-2 w-full rounded-xl border border-slate-300 bg-white px-4 py-3 font-normal text-slate-800 outline-none transition focus:border-emerald-600 focus:ring-4 focus:ring-emerald-50";

  return (
    <main className="min-h-screen bg-slate-50 px-4 py-8 text-slate-900">
      <div className="mx-auto max-w-3xl space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <Link
            href="/candidate/dashboard"
            className="text-sm font-bold text-emerald-700 hover:underline"
          >
            ← Quay lại Dashboard
          </Link>
          <Link
            href="/membership"
            className="rounded-full bg-emerald-100 px-3.5 py-1.5 text-xs font-extrabold text-emerald-800 hover:bg-emerald-200"
          >
            Gói hiện tại: {plan.toUpperCase()} ↗
          </Link>
        </div>

        {/* FORM HỒ SƠ CÁ NHÂN & ĐỊNH HƯỚNG */}
        <section className="rounded-3xl border border-slate-200 bg-white p-6 shadow-sm sm:p-9">
          <h1 className="text-2xl font-black text-slate-900 sm:text-3xl">
            Hồ sơ cá nhân & Định hướng
          </h1>
          <p className="mt-2 text-sm text-slate-500">
            Thông tin này được tự động điền sẵn khi bạn ứng tuyển việc làm hoặc
            sử dụng cố vấn AI Career Mentor.
          </p>

          {profile?.email && (
            <div className="mt-4 flex flex-wrap items-center justify-between gap-2 rounded-xl bg-slate-50 p-3.5 text-sm text-slate-600">
              <span>
                Email đăng nhập: <strong>{profile.email}</strong>
              </span>
              <label className="inline-flex cursor-pointer items-center gap-2 text-xs font-bold text-emerald-700">
                <input
                  type="checkbox"
                  checked={extras.openToWork}
                  onChange={(e) =>
                    setExtras((cur) => ({
                      ...cur,
                      openToWork: e.target.checked,
                    }))
                  }
                  className="h-4 w-4 accent-emerald-600"
                />
                Đang mở tìm cơ hội việc làm
              </label>
            </div>
          )}

          <form onSubmit={save} className="mt-6 space-y-5">
            <div className="grid gap-4 sm:grid-cols-2">
              <label className="block text-sm font-semibold text-slate-700">
                Họ và tên *
                <input
                  required
                  maxLength={200}
                  value={fullName}
                  onChange={(e) => setFullName(e.target.value)}
                  className={inputClass}
                />
              </label>

              <label className="block text-sm font-semibold text-slate-700">
                Số điện thoại
                <input
                  value={phone}
                  maxLength={50}
                  onChange={(e) => setPhone(e.target.value)}
                  placeholder="09xx..."
                  className={inputClass}
                />
              </label>

              <label className="block text-sm font-semibold text-slate-700">
                Ngày sinh
                <input
                  type="date"
                  value={birthDate}
                  onChange={(e) => setBirthDate(e.target.value)}
                  className={inputClass}
                />
              </label>

              <label className="block text-sm font-semibold text-slate-700">
                Địa điểm làm việc mong muốn
                <input
                  value={extras.preferredLocation}
                  maxLength={150}
                  onChange={(e) =>
                    setExtras((cur) => ({
                      ...cur,
                      preferredLocation: e.target.value,
                    }))
                  }
                  placeholder="VD: Hà Nội, Bắc Ninh, Quảng Ninh..."
                  className={inputClass}
                />
              </label>
            </div>

            <label className="block text-sm font-semibold text-slate-700">
              Địa chỉ liên hệ
              <textarea
                rows={2}
                maxLength={500}
                value={address}
                onChange={(e) => setAddress(e.target.value)}
                className={inputClass}
              />
            </label>

            <div className="border-t border-slate-100 pt-5">
              <h2 className="text-base font-extrabold text-slate-900">
                Thông tin chuyên môn (Đồng bộ với Career Mentor AI)
              </h2>
              <div className="mt-4 grid gap-4 sm:grid-cols-2">
                <label className="block text-sm font-semibold text-slate-700">
                  Học vấn / Chuyên ngành
                  <input
                    value={extras.education}
                    maxLength={250}
                    onChange={(e) =>
                      setExtras((cur) => ({
                        ...cur,
                        education: e.target.value,
                      }))
                    }
                    placeholder="VD: Đại học Công nghiệp - Cơ điện tử"
                    className={inputClass}
                  />
                </label>

                <label className="block text-sm font-semibold text-slate-700">
                  Vị trí mục tiêu
                  <input
                    value={extras.targetRole}
                    maxLength={200}
                    onChange={(e) =>
                      setExtras((cur) => ({
                        ...cur,
                        targetRole: e.target.value,
                      }))
                    }
                    placeholder="VD: Kỹ sư PE/PQE, Chuyên viên nhân sự..."
                    className={inputClass}
                  />
                </label>
              </div>

              <label className="mt-4 block text-sm font-semibold text-slate-700">
                Kỹ năng & Ngoại ngữ hiện có
                <textarea
                  rows={2}
                  maxLength={1000}
                  value={extras.skills}
                  onChange={(e) =>
                    setExtras((cur) => ({ ...cur, skills: e.target.value }))
                  }
                  placeholder="VD: AutoCAD, Excel, Tiếng Trung HSK4, Giao tiếp..."
                  className={inputClass}
                />
              </label>

              <label className="mt-4 block text-sm font-semibold text-slate-700">
                Mục tiêu nghề nghiệp (1–3 năm tới)
                <textarea
                  rows={2}
                  maxLength={1000}
                  value={extras.careerGoal}
                  onChange={(e) =>
                    setExtras((cur) => ({ ...cur, careerGoal: e.target.value }))
                  }
                  placeholder="Bạn mong muốn phát triển lên vị trí hoặc kỹ năng nào?"
                  className={inputClass}
                />
              </label>
            </div>

            {error && (
              <p
                role="alert"
                className="rounded-xl bg-red-50 p-3 text-sm text-red-700"
              >
                {error}
              </p>
            )}
            {message && (
              <p
                role="status"
                className="rounded-xl bg-emerald-50 p-3 text-sm font-semibold text-emerald-800"
              >
                ✓ {message}
              </p>
            )}

            <button
              disabled={saving}
              className="w-full rounded-xl bg-emerald-700 px-4 py-3.5 font-bold text-white shadow-sm transition hover:bg-emerald-800 disabled:opacity-60"
            >
              {saving ? "Đang lưu thông tin..." : "Lưu thay đổi hồ sơ"}
            </button>
          </form>
        </section>

        {/* BẢO MẬT TÀI KHOẢN - ĐỔI MẬT KHẨU */}
        <section className="rounded-3xl border border-slate-200 bg-white p-6 shadow-sm sm:p-9">
          <h2 className="text-xl font-black text-slate-900">
            🔒 Đổi mật khẩu đăng nhập
          </h2>
          <p className="mt-1 text-sm text-slate-500">
            Sử dụng mật khẩu tối thiểu 8 ký tự để bảo vệ an toàn cho tài khoản
            D-CAREER của bạn.
          </p>

          <form onSubmit={handleChangePassword} className="mt-5 space-y-4">
            <div className="grid gap-4 sm:grid-cols-2">
              <label className="block text-sm font-semibold text-slate-700">
                Mật khẩu mới *
                <input
                  type="password"
                  required
                  minLength={8}
                  autoComplete="new-password"
                  value={newPassword}
                  onChange={(e) => setNewPassword(e.target.value)}
                  placeholder="Ít nhất 8 ký tự"
                  className={inputClass}
                />
              </label>

              <label className="block text-sm font-semibold text-slate-700">
                Xác nhận mật khẩu mới *
                <input
                  type="password"
                  required
                  minLength={8}
                  autoComplete="new-password"
                  value={confirmPassword}
                  onChange={(e) => setConfirmPassword(e.target.value)}
                  placeholder="Nhập lại mật khẩu mới"
                  className={inputClass}
                />
              </label>
            </div>

            {passwordError && (
              <p
                role="alert"
                className="rounded-xl bg-red-50 p-3 text-sm text-red-700"
              >
                {passwordError}
              </p>
            )}
            {passwordMessage && (
              <p
                role="status"
                className="rounded-xl bg-emerald-50 p-3 text-sm font-semibold text-emerald-800"
              >
                ✓ {passwordMessage}
              </p>
            )}

            <button
              type="submit"
              disabled={changingPassword}
              className="rounded-xl border border-slate-300 bg-slate-900 px-6 py-3 text-sm font-bold text-white transition hover:bg-slate-800 disabled:opacity-60"
            >
              {changingPassword ? "Đang cập nhật..." : "Cập nhật mật khẩu mới"}
            </button>
          </form>
        </section>
      </div>
    </main>
  );
}
