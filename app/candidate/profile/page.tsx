"use client";

import Link from "next/link";
import { FormEvent, useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { supabase } from "@/lib/supabase";

type Profile = {
  full_name: string;
  email: string;
  phone: string | null;
  address: string | null;
  birth_date: string | null;
};

export default function CandidateProfilePage() {
  const router = useRouter();
  const [profile, setProfile] = useState<Profile | null>(null);
  const [fullName, setFullName] = useState("");
  const [phone, setPhone] = useState("");
  const [address, setAddress] = useState("");
  const [birthDate, setBirthDate] = useState("");
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");

  useEffect(() => {
    let active = true;
    async function load() {
      const { data: { session } } = await supabase.auth.getSession();
      if (!session) {
        router.replace("/candidate/login");
        return;
      }
      const response = await fetch("/api/candidate/profile", {
        headers: { Authorization: `Bearer ${session.access_token}` },
        cache: "no-store",
      });
      const result = await response.json();
      if (!active) return;
      if (!response.ok) {
        setError(result.error || "Không tải được hồ sơ.");
        if (response.status === 401 || response.status === 403) router.replace("/candidate/login");
      } else {
        const p = result.profile as Profile;
        setProfile(p);
        setFullName(p.full_name || "");
        setPhone(p.phone || "");
        setAddress(p.address || "");
        setBirthDate(p.birth_date || "");
      }
      setLoading(false);
    }
    load();
    return () => { active = false; };
  }, [router]);

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setSaving(true);
    setError("");
    setMessage("");
    const { data: { session } } = await supabase.auth.getSession();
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
      body: JSON.stringify({ full_name: fullName, phone, address, birth_date: birthDate || null }),
    });
    const result = await response.json();
    if (!response.ok) setError(result.error || "Không thể lưu hồ sơ.");
    else {
      setProfile(result.profile);
      setMessage("Đã cập nhật hồ sơ thành công.");
    }
    setSaving(false);
  }

  if (loading) return <main className="p-10 text-center text-slate-500">Đang tải hồ sơ...</main>;

  return (
    <main className="min-h-screen bg-slate-50 px-4 py-8">
      <section className="mx-auto max-w-2xl rounded-3xl border border-slate-200 bg-white p-6 shadow-sm sm:p-9">
        <Link href="/candidate/dashboard" className="text-sm font-semibold text-emerald-700">← Quay lại Dashboard</Link>
        <h1 className="mt-6 text-3xl font-black text-slate-900">Hồ sơ cá nhân</h1>
        <p className="mt-2 text-sm text-slate-500">Thông tin này được lưu trong hồ sơ tài khoản D-CAREER.</p>
        {profile?.email && <p className="mt-4 rounded-xl bg-slate-50 p-3 text-sm text-slate-600">Email đăng nhập: <strong>{profile.email}</strong></p>}

        <form onSubmit={save} className="mt-6 space-y-4">
          <label className="block text-sm font-semibold text-slate-700">
            Họ và tên *
            <input required maxLength={200} value={fullName} onChange={(e) => setFullName(e.target.value)}
              className="mt-2 w-full rounded-xl border border-slate-300 px-4 py-3 font-normal outline-none focus:border-emerald-600" />
          </label>
          <label className="block text-sm font-semibold text-slate-700">
            Số điện thoại
            <input value={phone} maxLength={50} onChange={(e) => setPhone(e.target.value)}
              className="mt-2 w-full rounded-xl border border-slate-300 px-4 py-3 font-normal outline-none focus:border-emerald-600" />
          </label>
          <label className="block text-sm font-semibold text-slate-700">
            Ngày sinh
            <input type="date" value={birthDate} onChange={(e) => setBirthDate(e.target.value)}
              className="mt-2 w-full rounded-xl border border-slate-300 px-4 py-3 font-normal outline-none focus:border-emerald-600" />
          </label>
          <label className="block text-sm font-semibold text-slate-700">
            Địa chỉ
            <textarea rows={3} maxLength={500} value={address} onChange={(e) => setAddress(e.target.value)}
              className="mt-2 w-full rounded-xl border border-slate-300 px-4 py-3 font-normal outline-none focus:border-emerald-600" />
          </label>
          {error && <p role="alert" className="rounded-xl bg-red-50 p-3 text-sm text-red-700">{error}</p>}
          {message && <p role="status" className="rounded-xl bg-emerald-50 p-3 text-sm text-emerald-800">{message}</p>}
          <button disabled={saving} className="w-full rounded-xl bg-emerald-700 px-4 py-3 font-bold text-white hover:bg-emerald-800 disabled:opacity-60">
            {saving ? "Đang lưu..." : "Lưu thay đổi"}
          </button>
        </form>
      </section>
    </main>
  );
}
