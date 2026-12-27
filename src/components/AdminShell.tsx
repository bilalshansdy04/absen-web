"use client";

import { useTransition, useState, useRef, useEffect } from "react";
import { canLeave } from "./SettingsGuard";
import {activateSession,resetSession} from "@/lib/session-cache";
import { Pending,CacheScope } from "./Feedback";
import Link from "./ProgressLink";
import Image from "next/image";
import { usePathname, useRouter } from "next/navigation";
import {
  Network, CloudUpload,
  CalendarDays, FileCheck2,
  LayoutDashboard,
  ClipboardList,
  Trash2,
  UsersRound,
  Users,
  UserCheck,
  Bell,
  Images,
  Settings, Menu, Search, X, PanelLeft, ChevronRight, ChevronDown,
  LogOut,
  ShieldCheck,
} from "lucide-react";
import { useBranding } from "./BrandingProvider";

export interface AdminSessionUser {
  cacheScope?:string;
  directoryRevision?:string;
  pending: Record<string,number>;
  features: { team: boolean; shifts: boolean; requests: boolean; notifications: boolean; nameRequests: boolean };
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

export function featureVisible(href: string, user: AdminSessionUser) {
  if (href === "/shifts") return user.features.shifts;
  if (href === "/requests") return user.features.requests;
  if (href === "/notifications") return user.features.notifications;
  if (href === "/name-requests") return user.features.nameRequests;
  return true;
}

export function AdminShell({
  user,
  children,
}: {
  user: AdminSessionUser;
  children: React.ReactNode;
}) {
  const [small, setSmall] = useState(false);
  const [query, setQuery] = useState("");
  const finder = useRef<HTMLDialogElement>(null);
  const drawer = useRef<HTMLDialogElement>(null);
  const profile = useRef<HTMLDetailsElement>(null);
  function search() {
    setQuery("");
    finder.current?.showModal();
    finder.current?.querySelector("input")?.focus();
  }
  useEffect(()=>{
    const timer = requestAnimationFrame(()=>setSmall(localStorage.getItem("orbit-sidebar")==="compact"));
    function key(e: KeyboardEvent) {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase()==="k" && !document.querySelector("dialog[open]")) {
        e.preventDefault();
        search();
      }
      if (e.key==="Escape" && profile.current) profile.current.open=false;
    }
    function dismiss(e: MouseEvent) {
      if (profile.current && !profile.current.contains(e.target as Node)) profile.current.open=false;
    }
    document.addEventListener("click",dismiss);
    window.addEventListener("keydown",key);
    return ()=>{cancelAnimationFrame(timer); window.removeEventListener("keydown",key); document.removeEventListener("click",dismiss);};
  },[]);
  const pathname = usePathname();
  const branding = useBranding();
  const router = useRouter();
  const [opening,openPage] = useTransition();
  const [leaving, setLeaving] = useState(false);
  const [logoutError, setLogoutError] = useState(false);

  const monitor = user.role_code !== "web_admin" && user.role_code !== "sys_custodian";
  const navItems = monitor ? [{href:"/monitor", label:"Pantau kehadiran",icon:LayoutDashboard}] : [
    { href: "/dashboard", label: "Beranda", icon: LayoutDashboard },
    { href: "/logs", label: "Log Kehadiran", icon: ClipboardList },
    { href: "/users", label: "Manajemen Akun", icon: Users },
    { href: "/roles", label: "Role & Akses", icon: ShieldCheck },
    { href: "/organization", label: "Organisasi", icon: Network },
    { href: "/team", label: "Kelola Tim", icon: UsersRound },
    { href: "/shifts", label: "Jadwal & Shift", icon: CalendarDays },
    { href: "/requests", label: "Pengajuan Pekerja", icon: FileCheck2 },
    { href: "/name-requests", label: "Pengajuan Nama", icon: UserCheck },
    { href: "/notifications", label: "Pemberitahuan", icon: Bell },
    { href: "/sync", label: "Tinjauan offline", icon: CloudUpload },
    { href: "/gallery", label: "Galeri Foto", icon: Images },
    ...(user.role_code === "sys_custodian"
      ? [
          { href: "/logs/deleted", label: "Histori Terhapus", icon: Trash2 },
          { href: "/settings", label: "Pengaturan", icon: Settings },
        ]
      : [{ href: "/settings", label: "Pengaturan fitur", icon: Settings }]),
  ].filter(item => featureVisible(item.href, user));

  useEffect(()=>{if(user.cacheScope)activateSession(user.cacheScope)},[user.cacheScope]);
  async function handleLogout() {
    if (leaving || !await canLeave()) return;
    setLeaving(true);
    setLogoutError(false);
    try {
      const response = await fetch("/api/v1/auth/logout", {method: "POST", signal: AbortSignal.timeout(15000)});
      if (!response.ok) throw new Error();
      resetSession();
      router.replace("/login");
      router.refresh();
    } catch {
      setLogoutError(true);
      setLeaving(false);
    }
  }

  const groups = monitor ? [["Ruang kerja", "/monitor"]] : [
    ["Ruang kerja", "/dashboard","/logs","/shifts","/gallery"],
    ["Organisasi","/users","/roles","/organization","/team","/notifications"],
    ["Tinjauan","/requests","/name-requests","/sync"],
    ["Sistem","/logs/deleted","/settings"],
  ];
  const active = navItems.find(i=>i.href===pathname) ?? navItems.find(i=>pathname.startsWith(i.href+"/"));
  const matches = navItems.filter(i=>i.label.toLowerCase().includes(query.trim().toLowerCase()));
  const nav = <>
    <div className="orbit-mark">
      <span className="orbit-logo">{branding.logo_url ? <Image unoptimized src={branding.logo_url+"?v="+encodeURIComponent(branding.updated_at||"")} alt="" width={40} height={40} className="size-full rounded-xl object-cover"/>:<ShieldCheck/>}</span>
      <strong className="truncate">{branding.app_name}</strong>
    </div>
    <nav className="grow overflow-y-auto px-3 pb-5" aria-label="Menu utama">
      {groups.map(([label,...paths])=><section key={label}>
        <h2>{label}</h2>
        {paths.map(path=>{
          const item=navItems.find(i=>i.href===path);
          if (!item) return null;
          const count=user.pending[path];
          return <Link key={path} href={path} title={item.label} aria-label={item.label}
            aria-current={active===item?"page":undefined} onNavigate={()=>drawer.current?.close()}>
            <item.icon size={18}/><span className="truncate">{item.label}</span>
            {!!count && <b>{count}</b>}
          </Link>;
        })}
      </section>)}
    </nav>
    <button type="button" className="orbit-exit" disabled={leaving} onClick={handleLogout} aria-label="Keluar" title="Keluar">
      <LogOut size={18}/><span>{leaving?<Pending>Keluar…</Pending>:"Keluar"}</span>
    </button>
    {logoutError && <p role="alert" className="p-3 text-sm text-red-200">Gagal keluar. Coba lagi.</p>}
  </>;
  return <div className="orbit-frame">
    {opening && <span className="ui-progress" role="progressbar" aria-label="Memuat halaman"/>}
    <a href="#main-content" className="sr-only focus:not-sr-only focus:fixed focus:z-50 focus:bg-white">Lewati navigasi</a>
    <aside className={"orbit-nav hidden lg:flex"+(small?" compact":"")}>{nav}</aside>
    <dialog ref={drawer} className="orbit-drawer">
      <button className="absolute top-5 right-3 p-2 text-white" onClick={()=>drawer.current?.close()} aria-label="Tutup menu"><X size={18}/></button>
      <div className="orbit-nav flex">{nav}</div>
    </dialog>
    <div className="flex min-w-0 flex-1 flex-col">
      <header className="orbit-top">
        <button className="p-2 lg:hidden" aria-label="Buka menu" onClick={()=>drawer.current?.showModal()}><Menu size={20}/></button>
        <button className="hidden p-2 lg:block" aria-label="Ubah lebar menu" aria-expanded={!small} onClick={()=>{
          setSmall(!small);localStorage.setItem("orbit-sidebar",small?"full":"compact");
        }}><PanelLeft size={18}/></button>
        <div className="flex min-w-0 items-center gap-2 text-sm">
          <span className="hidden text-slate-500 md:block">{groups.find(g=>g.includes(active?.href||""))?.[0]}</span>
          <ChevronRight size={14} className="hidden text-slate-400 md:block"/>
          <strong className="truncate">{active?.label}{pathname.startsWith("/users/")?" / Histori":""}</strong>
        </div>
        <button onClick={search} aria-label="Cari menu" className="orbit-search"><Search size={17}/><span className="hidden sm:inline">Cari menu</span><kbd className="hidden sm:block">Ctrl K</kbd></button>
        <details ref={profile} className="relative shrink-0">
          <summary className="flex cursor-pointer list-none items-center gap-2 rounded-xl">
            <span className="orbit-avatar">{user.full_name.slice(0,1)}</span>
            <span className="hidden max-w-40 truncate text-sm font-semibold xl:block">{user.full_name}<small className="block font-normal text-slate-500">{user.role_label}</small></span>
            <ChevronDown size={14}/>
          </summary>
          <div className="absolute right-0 top-full mt-3 w-60 rounded-2xl border border-slate-200 bg-white p-4 text-sm shadow-xl">
            <strong className="break-words">{user.full_name}</strong>
            <p className="mb-3 text-xs text-slate-500">{user.employee_code} · {user.role_label}</p>
            <Link className="block border-y border-slate-100 py-3" href={monitor?"/change-password":"/settings"}>{monitor?"Ganti kata sandi":"Pengaturan"}</Link>
            <button className="pt-3 text-red-700" onClick={handleLogout} disabled={leaving}>{leaving?"Keluar…":"Keluar"}</button>
            {logoutError && <p role="alert">Gagal keluar. Coba lagi.</p>}
          </div>
        </details>
      </header>
      <main id="main-content" className="min-w-0 flex-1 overflow-auto p-4 md:p-7 2xl:p-10"><div className="ui-arrive mx-auto max-w-[1440px]"><CacheScope.Provider key={user.cacheScope} value={user.cacheScope||""}>{children}</CacheScope.Provider></div></main>
    </div>
    <dialog ref={finder} aria-label="Pencarian menu" className="orbit-finder">
      <div className="flex items-center gap-3 border-b border-slate-200 p-4"><Search size={18}/>
        <input aria-label="Cari halaman" placeholder="Cari halaman admin…" className="min-w-0 flex-1 p-1" value={query} onChange={e=>setQuery(e.target.value)}
          onKeyDown={async e=>{if(e.key==="Enter" && matches.length && await canLeave()){finder.current?.close();openPage(()=>router.push(matches[0].href));}}}/>
        <button aria-label="Tutup pencarian" onClick={()=>finder.current?.close()}><X size={18}/></button>
      </div>
      <div className="max-h-[55dvh] overflow-y-auto p-2">
        {!matches.length && <p className="p-4 text-sm">Menu tidak ditemukan.</p>}
        {matches.map(i=><Link key={i.href} href={i.href} onNavigate={()=>finder.current?.close()} className="flex items-center gap-3 rounded-xl p-3 text-sm hover:bg-slate-100 focus:bg-slate-100"><i.icon size={17}/>{i.label}<ChevronRight size={16} className="ml-auto"/></Link>)}
      </div>
    </dialog>
  </div>;
}
