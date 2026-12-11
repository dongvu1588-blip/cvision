"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { supabase } from "@/lib/supabase";

type Variant = "header" | "emerald" | "mobile";

export default function PublicAuthActions({
  variant = "header",
  onNavigate,
}: {
  variant?: Variant;
  onNavigate?: () => void;
}) {
  const [dashboardHref, setDashboardHref] = useState<string | null>(null);
  const [label, setLabel] = useState<string>("Không gian của tôi");
  const [ready, setReady] = useState(false);

  useEffect(() => {
    let active = true;

    async function syncSession() {
      try {
        const {
          data: { session },
        } = await supabase.auth.getSession();

        if (!active) return;

        if (!session?.user) {
          setDashboardHref(null);
          setReady(true);
          return;
        }

        const { data: profile } = await supabase
          .from("profiles")
          .select("role, full_name")
          .eq("id", session.user.id)
          .maybeSingle();

        if (!active) return;

        const role = String(profile?.role || "").trim().toLowerCase();
        const shortName = profile?.full_name?.trim()
          ? profile.full_name.trim().split(/\s+/).slice(-2).join(" ")
          : null;

        if (role === "admin" || role === "recruiter") {
          setDashboardHref("/admin/dashboard");
          setLabel(shortName ? `Quản trị · ${shortName}` : "Dashboard Quản trị");
        } else {
          setDashboardHref("/candidate/dashboard");
          setLabel(shortName ? `Tài khoản · ${shortName}` : "Không gian của tôi");
        }
      } catch {
        if (active) setDashboardHref(null);
      } finally {
        if (active) setReady(true);
      }
    }

    void syncSession();

    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange(() => {
      void syncSession();
    });

    return () => {
      active = false;
      subscription.unsubscribe();
    };
  }, []);

  if (variant === "mobile") {
    return (
      <Link
        href={dashboardHref || "/candidate/login"}
        onClick={onNavigate}
        className="rounded-xl bg-sky-50 px-4 py-3 text-sm font-bold text-sky-700 transition hover:bg-sky-100"
      >
        {ready && dashboardHref ? `${label} →` : "Đăng nhập / Đăng ký"}
      </Link>
    );
  }

  if (variant === "emerald") {
    if (ready && dashboardHref) {
      return (
        <Link
          href={dashboardHref}
          onClick={onNavigate}
          className="rounded-xl bg-emerald-700 px-4 py-2.5 text-sm font-bold text-white shadow-sm transition hover:bg-emerald-800"
        >
          {label} →
        </Link>
      );
    }

    return (
      <Link
        href="/candidate/login"
        onClick={onNavigate}
        className="rounded-xl border border-slate-200 px-4 py-2.5 text-sm font-semibold text-slate-700 transition hover:border-emerald-300 hover:text-emerald-700"
      >
        Đăng nhập
      </Link>
    );
  }

  if (ready && dashboardHref) {
    return (
      <Link
        href={dashboardHref}
        onClick={onNavigate}
        className="hidden items-center gap-2 rounded-xl bg-gradient-to-r from-sky-500 to-blue-700 px-5 py-2.5 text-sm font-bold text-white shadow-md shadow-sky-200/70 transition hover:brightness-105 sm:inline-flex"
      >
        <span>👤</span>
        <span>{label}</span>
      </Link>
    );
  }

  return (
    <Link
      href="/candidate/login"
      onClick={onNavigate}
      className="hidden rounded-xl border border-slate-300 bg-white px-6 py-2.5 text-sm font-bold text-slate-800 transition hover:border-sky-400 hover:bg-sky-50 hover:text-sky-700 sm:inline-flex"
    >
      Đăng nhập
    </Link>
  );
}
