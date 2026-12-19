"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import Image from "next/image";
import { usePathname, useRouter } from "next/navigation";
import {
  LayoutDashboard,
  ClipboardList,
  Trash2,
  Users,
  UserCheck,
  Bell,
  Images,
  Send,
  LogOut,
  ShieldCheck,
} from "lucide-react";
import { useBranding } from "./BrandingProvider";

export interface AdminSessionUser {
  id: string;
  employee_code: string;
  full_name: string;
  role_code:
    | "sys_custodian"
    | "web_admin"
    | "fld_office"
    | "fld_coord"
    | "fld_member";
  role_label: string;
}

export function AdminShell({
  user,
  children,
}: {
  user: AdminSessionUser;
  children: React.ReactNode;
}) {
  const pathname = usePathname();
  const branding = useBranding();
  const router = useRouter();
  const [navigatingTo, setNavigatingTo] = useState<string | null>(null);

  useEffect(() => {
    setNavigatingTo(null);
  }, [pathname]);

  const navItems = [
    { href: "/dashboard", label: "Beranda", icon: LayoutDashboard },
    { href: "/logs", label: "Log Kehadiran", icon: ClipboardList },
    { href: "/users", label: "Manajemen Akun", icon: Users },
    { href: "/name-requests", label: "Pengajuan Nama", icon: UserCheck },
    { href: "/notifications", label: "Pemberitahuan", icon: Bell },
    { href: "/gallery", label: "Galeri Foto", icon: Images },
    ...(user.role_code === "sys_custodian"
      ? [
          { href: "/logs/deleted", label: "Histori Terhapus", icon: Trash2 },
          { href: "/settings", label: "Pengaturan", icon: Send },
        ]
      : []),
  ];

  async function handleLogout() {
    await fetch("/api/v1/auth/logout", { method: "POST" });
    router.push("/login");
    router.refresh();
  }

  return (
    <div className="min-h-screen md:h-screen md:overflow-hidden w-full bg-slate-50 flex flex-col md:flex-row">
      <a href="#main-content" className="sr-only focus:not-sr-only focus:fixed focus:left-4 focus:top-4 focus:z-50 focus:rounded-lg focus:bg-white focus:px-4 focus:py-2 focus:text-slate-900">Lewati navigasi</a>
      <aside className="w-full md:w-64 md:h-screen md:overflow-y-auto bg-slate-900 text-slate-100 flex flex-col shrink-0">
        <div className="p-5 border-b border-slate-800 flex items-center gap-3">
          <div className="w-9 h-9 rounded-lg bg-emerald-500 text-slate-950 flex items-center justify-center shrink-0">
            {branding.logo_url ? <Image unoptimized src={`${branding.logo_url}?v=${encodeURIComponent(branding.updated_at || "")}`} alt="" width={32} height={32} className="w-8 h-8 rounded-md object-cover" /> : <ShieldCheck className="w-5 h-5" aria-hidden="true" />}
          </div>
          <div className="min-w-0">
            <div className="font-bold text-sm truncate">{branding.app_name}</div>
            <div className="text-xs text-slate-400 truncate">Admin Portal</div>
          </div>
        </div>

        <nav className="flex-1 p-3 space-y-1">
          {navItems.map((item) => {
            const Icon = item.icon;
            const active = pathname === item.href;
            const isLoadingTarget = navigatingTo === item.href;
            return (
              <Link
                key={item.href}
                href={item.href}
                onClick={() => {
                  if (pathname !== item.href) {
                    setNavigatingTo(item.href);
                  }
                }}
                className={`flex items-center justify-between gap-3 px-3 py-2.5 rounded-lg text-sm font-medium transition ${
                  active
                    ? "bg-emerald-600 text-white"
                    : "text-slate-300 hover:bg-slate-800 hover:text-white"
                }`}
              >
                <span className="flex items-center gap-3 min-w-0">
                  <Icon className="w-4 h-4 shrink-0" />
                  <span className="truncate">{item.label}</span>
                </span>
                {isLoadingTarget && (
                  <progress
                    aria-label={`Memuat ${item.label}`}
                    className="loading-spinner loading-spinner-sm shrink-0"
                  />
                )}
              </Link>
            );
          })}
        </nav>

        <div className="p-4 border-t border-slate-800">
          <div className="mb-3">
            <div className="text-sm font-semibold text-white truncate">
              {user.full_name}
            </div>
            <div className="text-xs text-slate-400">
              {user.employee_code} • {user.role_label}
            </div>
          </div>
          <button
            onClick={handleLogout}
            className="w-full flex items-center justify-center gap-2 px-3 py-2 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-200 text-xs font-medium transition cursor-pointer"
          >
            <LogOut className="w-3.5 h-3.5" />
            Keluar
          </button>
        </div>
      </aside>

      <div className="flex-1 min-w-0 relative flex flex-col md:h-screen md:overflow-hidden bg-slate-50">
        <main id="main-content" className="flex-1 min-w-0 overflow-y-auto p-4 md:p-8">
          <div className="max-w-7xl mx-auto w-full">{children}</div>
        </main>
      </div>

      {navigatingTo && (
        <div
          role="dialog"
          aria-modal="true"
          aria-live="polite"
          aria-label="Memuat halaman"
          className="fixed inset-0 z-50 bg-slate-900/40 backdrop-blur-[2px] flex items-center justify-center p-4"
        >
          <div className="bg-white rounded-2xl shadow-2xl border border-slate-200 px-8 py-6 flex flex-col items-center gap-3 min-w-[220px]">
            <progress
              aria-label="Memuat halaman"
              className="loading-spinner"
            />
            <div className="text-sm font-bold text-slate-900">
              Memuat Halaman...
            </div>
            <div className="text-xs text-slate-500">
              Mohon tunggu sebentar
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
