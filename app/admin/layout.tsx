"use client";

import { useEffect, useState, type ReactNode } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { supabase } from "@/lib/supabase";

const ADMIN_ONLY_PATHS = ["/admin/users", "/admin/brand-settings"];

export default function AdminLayout({ children }: { children: ReactNode }) {
  const pathname = usePathname();
  const router = useRouter();

  const isPublicAdminAuthPage =
    pathname === "/admin/login" || pathname === "/admin/reset-password";
  const hideBackButton = pathname === "/admin/dashboard";

  const [authorized, setAuthorized] = useState(isPublicAdminAuthPage);
  const [checking, setChecking] = useState(!isPublicAdminAuthPage);

  useEffect(() => {
    if (isPublicAdminAuthPage) {
      setAuthorized(true);
      setChecking(false);
      return;
    }

    let active = true;
    setChecking(true);

    async function verifyAccess() {
      try {
        const {
          data: { user },
          error: authError,
        } = await supabase.auth.getUser();

        if (!active) return;

        if (authError || !user) {
          setAuthorized(false);
          router.replace("/admin/login");
          return;
        }

        const { data: profile, error: profileError } = await supabase
          .from("profiles")
          .select("role")
          .eq("id", user.id)
          .maybeSingle();

        if (!active) return;

        if (profileError || !profile) {
          setAuthorized(false);
          await supabase.auth.signOut();
          router.replace("/admin/login");
          return;
        }

        const role = String(profile.role || "").trim().toLowerCase();

        if (role === "candidate") {
          setAuthorized(false);
          router.replace("/candidate/dashboard");
          return;
        }

        if (role !== "admin" && role !== "recruiter") {
          setAuthorized(false);
          await supabase.auth.signOut();
          router.replace("/admin/login");
          return;
        }

        if (ADMIN_ONLY_PATHS.includes(pathname) && role !== "admin") {
          setAuthorized(false);
          router.replace("/admin/dashboard");
          return;
        }

        setAuthorized(true);
      } catch {
        if (active) {
          setAuthorized(false);
          router.replace("/admin/login");
        }
      } finally {
        if (active) {
          setChecking(false);
        }
      }
    }

    void verifyAccess();

    return () => {
      active = false;
    };
  }, [isPublicAdminAuthPage, pathname, router]);

  if (isPublicAdminAuthPage) {
    return <div className="min-h-screen">{children}</div>;
  }

  if (checking || !authorized) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-slate-50 px-4">
        <div className="text-center">
          <div className="mx-auto h-9 w-9 animate-spin rounded-full border-4 border-sky-200 border-t-sky-600" />
          <p className="mt-3 text-sm font-semibold text-slate-600">
            Đang xác minh quyền truy cập khu vực quản trị...
          </p>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-slate-50">
      <div className="border-b border-slate-200 bg-white px-4 py-3 md:px-8">
        <div className="mx-auto flex max-w-7xl items-center justify-between gap-3">
          <div>
            {!hideBackButton && (
              <Link
                href="/admin/dashboard"
                className="inline-flex items-center gap-2 rounded-lg border border-slate-200 px-4 py-2 text-sm font-semibold text-slate-700 transition hover:border-sky-500 hover:bg-sky-50 hover:text-sky-700"
              >
                <span>←</span>
                Quay lại Dashboard
              </Link>
            )}
          </div>

          <div className="flex items-center gap-2">
            <Link
              href="/"
              className="inline-flex shrink-0 items-center gap-1.5 rounded-lg border border-slate-200 px-3 py-2 text-xs font-semibold text-slate-600 transition hover:bg-slate-50"
            >
              Trang chủ
            </Link>
            <Link
              href="/admin/account"
              className="inline-flex shrink-0 items-center gap-2 rounded-lg bg-blue-50 px-4 py-2 text-sm font-semibold text-blue-700 transition hover:bg-blue-100"
            >
              <span>👤</span>
              Tài khoản của tôi
            </Link>
          </div>
        </div>
      </div>

      {children}
    </div>
  );
}
