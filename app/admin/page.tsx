"use client";

import { useEffect } from "react";
import { useRouter } from "next/navigation";
import { supabase } from "@/lib/supabase";

export default function AdminIndexPage() {
  const router = useRouter();

  useEffect(() => {
    let active = true;

    async function redirectBySession() {
      const {
        data: { session },
      } = await supabase.auth.getSession();

      if (!active) return;

      if (!session) {
        router.replace("/admin/login");
        return;
      }

      const { data: profile } = await supabase
        .from("profiles")
        .select("role")
        .eq("id", session.user.id)
        .maybeSingle();

      if (!active) return;

      const role = String(profile?.role || "").trim().toLowerCase();
      if (role === "candidate") {
        router.replace("/candidate/dashboard");
      } else if (role === "admin" || role === "recruiter") {
        router.replace("/admin/dashboard");
      } else {
        router.replace("/admin/login");
      }
    }

    void redirectBySession();

    return () => {
      active = false;
    };
  }, [router]);

  return (
    <main className="flex min-h-screen items-center justify-center bg-slate-50 text-sm font-semibold text-slate-500">
      Đang chuyển hướng đến không gian làm việc D-CAREER...
    </main>
  );
}
