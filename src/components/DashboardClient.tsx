"use client";
import { useRemote, Problem } from "./Feedback";
import { featureVisible } from "./AdminShell";

import { useCallback, useState, useTransition, useEffect } from "react";
import type { Overview } from "@/lib/dashboard";
import { useRouter } from "next/navigation";
import Link from "@/components/ProgressLink";
import {
  Users,
  RefreshCw, FileCheck2, CloudUpload, TrendingUp,
  Clock,
  LogOut as LogOutIcon,
  ClipboardList,
  Images,
  Send,
  Trash2,
  ArrowRight,
  CalendarDays,
  LogIn,
  UserCheck,
  Bell,
} from "lucide-react";
import type { AdminSessionUser } from "./AdminShell";

interface CalendarEntry {
  id: string;
  user_id: string;
  employee_code: string;
  full_name: string;
  time: string;
}

interface CalendarDayData {
  count: number;
  checkIns: CalendarEntry[];
  checkOuts: CalendarEntry[];
}

const MONTH_NAMES = [
  "Januari",
  "Februari",
  "Maret",
  "April",
  "Mei",
  "Juni",
  "Juli",
  "Agustus",
  "September",
  "Oktober",
  "November",
  "Desember",
];

const WEEKDAYS = ["Sen", "Sel", "Rab", "Kam", "Jum", "Sab", "Min"];

function Counter({value}:{value:number}) {
  const [shown, setShown] = useState(value);
  useEffect(()=>{
    const start = performance.now();
    const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    let frame = requestAnimationFrame(function step(now) {
      const fraction = reduce ? 1 : Math.min(1, Math.max(0,(now-start)/550));
      setShown(Math.round(value*(1-(1-fraction)**3)));
      if(fraction<1) frame=requestAnimationFrame(step);
    });
    return ()=>cancelAnimationFrame(frame);
  },[value]);
  return <span aria-label={String(value)}>{shown}</span>;
}

export function DashboardClient({user,data}:{user:AdminSessionUser;data:Overview}) {
  const todayDate = data.today;
  const [initialYear, initialMonth] = todayDate.split("-").map(Number);
  const router = useRouter();
  const [updating,transition] = useTransition();
  const [period,setPeriod] = useState(7);
  const points = data.trend.slice(-period);
  const peak = Math.max(1,...points.map(p=>p.count));
  const pct = data.active ? Math.round(100*data.present/data.active) : 0;
  const selectedTeam = data.teams.find(t=>t.id===data.team);
  const [calYear, setCalYear] = useState(initialYear);
  const [calMonth, setCalMonth] = useState(initialMonth);
  const calendarKey = [calYear,calMonth,data.team].join("/");
  const calendarWindow = Math.floor(Date.parse(data.updated) / 240000);
  const [monthData, setMonthData] = useState<{key:string;days:Record<string,CalendarDayData>}>({key:"",days:{}});
  const calDays = monthData.key === calendarKey ? monthData.days : {};
  const [pinnedDate, setPinnedDate] = useState<string>(todayDate);

  const {loading: calLoading, error: calError, reload: reloadMonth} = useRemote(useCallback(async (signal: AbortSignal, read: import("@/lib/view-cache").ReadView) => {
    const params = new URLSearchParams({year:String(calYear), month:String(calMonth), team:data.team, period:String(calendarWindow)});
    const res = await read(`/api/v1/admin/calendar?${params}`, 240000);
    if (!res.ok) throw new Error(String(res.status));
    const calendar = await res.json();
    signal.throwIfAborted();
    setMonthData({key:calendarKey,days:calendar.days || {}});
  }, [calendarKey, calYear, calMonth, data.team, calendarWindow]), 0, "calendar");

  useEffect(()=>{
    const timer = window.setInterval(()=>{
      if(document.visibilityState==="visible" && !updating) transition(()=>router.refresh());
    },120000);
    return ()=>window.clearInterval(timer);
  },[router,updating]);

  const reviews = [
    {label:"Pengajuan pekerja",path:"/requests",icon:FileCheck2},
    {label:"Perubahan nama",path:"/name-requests",icon:UserCheck},
    {label:"Presensi offline",path:"/sync",icon:CloudUpload},
  ].filter(r=>featureVisible(r.path,user));

  const prefix = calYear+"-"+String(calMonth).padStart(2,"0")+"-";
  const activeDate = pinnedDate.startsWith(prefix) ? pinnedDate : prefix+"01";
  const activeDayData = calDays[activeDate] || {
    count: 0,
    checkIns: [],
    checkOuts: [],
  };

  // Build calendar grid (Monday-first)
  const daysInMonth = new Date(calYear, calMonth, 0).getDate();
  const firstJsDay = new Date(calYear, calMonth - 1, 1).getDay(); // 0=Sun..6=Sat
  const leadingEmpty = (firstJsDay + 6) % 7; // Mon=0..Sun=6
  const yearOptions = Array.from({ length: 5 }, (_, i) => initialYear - 2 + i);

  const quickLinks = [
    {
      href: "/logs",
      title: "Log Kehadiran",
      desc: "Pantau presensi harian, detail GPS & ekspor Excel",
      icon: ClipboardList,
      color: "bg-emerald-50 text-emerald-700",
    },
    {
      href: "/users",
      title: "Manajemen Akun",
      desc: "Kelola akun, edit profil, reset sandi & histori per akun",
      icon: Users,
      color: "bg-sky-50 text-sky-700",
    },
    {
      href: "/name-requests",
      title: "Pengajuan Nama",
      desc: "Setujui (ACC) atau tolak pengajuan perubahan nama dari mobile",
      icon: UserCheck,
      color: "bg-teal-50 text-teal-700",
    },
    {
      href: "/notifications",
      title: "Pemberitahuan & Broadcast",
      desc: "Kirim pesan ke semua pekerja atau pengguna terpilih",
      icon: Bell,
      color: "bg-violet-50 text-violet-700",
    },
    {
      href: "/gallery",
      title: "Galeri Foto",
      desc: "Lihat foto ber-watermark & unduh massal (.zip)",
      icon: Images,
      color: "bg-indigo-50 text-indigo-700",
    },
    ...(user.role_code === "sys_custodian"
      ? [
          {
            href: "/logs/deleted",
            title: "Histori Terhapus",
            desc: "Arsip log absensi yang dihapus oleh Super Admin",
            icon: Trash2,
            color: "bg-rose-50 text-rose-700",
          },
          {
            href: "/settings",
            title: "Pengaturan aplikasi",
            desc: "Atur tampilan, penyimpanan foto, dan Telegram",
            icon: Send,
            color: "bg-amber-50 text-amber-700",
          },
        ]
      : []),
  ].filter(item => featureVisible(item.href, user));

  return (
    <div className="orbit-home space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight sm:text-3xl">Presensi hari ini</h1>
          <p className="mt-1 text-sm text-slate-600">{new Date(todayDate+"T12:00:00Z").toLocaleDateString("id-ID",{weekday:"long",day:"numeric",month:"long",year:"numeric",timeZone:"Asia/Jakarta"})} · Hari kerja mulai 04.00 WIB</p>
        </div>
        <div className="flex flex-wrap items-center gap-3 text-xs">
          <span role="status" className="text-slate-500">{updating ? "Memperbarui…" : "Diperbarui "+data.updated.slice(11,16)+" WIB"}</span>
          <button className="ui-button" disabled={updating} aria-label="Perbarui dashboard" onClick={()=>{void reloadMonth();transition(()=>router.refresh())}}><RefreshCw className={updating?"motion-safe:animate-spin":""} size={16}/></button>
          {user.features.team && <select className="ui-button max-w-52" aria-label="Filter tim" disabled={updating} value={data.team} onChange={e=>{
            const id=e.target.value;
            transition(()=>router.replace(id?"/dashboard?team="+encodeURIComponent(id):"/dashboard",{scroll:false}));
          }}><option value="">Semua tim</option>{data.teams.map(t=><option key={t.id} value={t.id}>{t.label}</option>)}</select>}
        </div>
      </div>
      <div className="orbit-pair">
        <section className="orbit-hero">
          <div className="relative min-w-0">
            <p className="truncate text-sm font-medium text-white/85">{selectedTeam ? "Tim "+selectedTeam.label : "Kehadiran seluruh tim"}</p>
            <div className="my-3 flex flex-wrap items-baseline gap-2"><strong className="text-5xl font-semibold tracking-tight"><Counter value={data.present}/></strong>
              <span className="text-base text-white/85">dari {data.active} pekerja</span></div>
            <p className="text-sm">{data.active ? "Sudah check-in hari ini" : "Belum ada pekerja aktif"}</p>
            <Link className="mt-6 inline-flex items-center gap-3 rounded-xl bg-white px-4 py-3 text-sm font-semibold text-[var(--brand-primary)]" href="/logs">Semua log <ArrowRight size={16}/></Link>
          </div>
          <div className="orbit-gauge" aria-label="Persentase kehadiran">
            <svg viewBox="0 0 120 120" aria-hidden>
              <circle cx="60" cy="60" r="51" fill="none" stroke="#ffffff26" strokeWidth="8"/>
              <circle key={pct} className="orbit-arc" cx="60" cy="60" r="51" fill="none" stroke="#aaf7dd" strokeWidth="8" strokeLinecap="round" pathLength="100" strokeDasharray="100" strokeDashoffset={100-pct} transform="rotate(-90 60 60)"/>
            </svg><strong>{data.active ? pct+"%" : "—"}</strong>
          </div>
        </section>
        <section className="ui-panel">
          <div className="flex items-center justify-between gap-2"><h2>Perlu ditinjau</h2><small className="text-slate-500">Semua tim</small></div>
          <div className="mt-3 divide-y divide-slate-100">{reviews.map(r=><Link className="flex items-center gap-3 py-3 text-sm hover:underline" key={r.path} href={r.path}>
            <r.icon size={17} className="text-slate-500"/>{r.label}<b className="ml-auto rounded-lg bg-slate-100 px-2 py-1 text-xs">{user.pending[r.path] ?? 0}</b><ArrowRight size={15}/>
          </Link>)}</div>
        </section>
      </div>
      <div className="orbit-metrics">
        {[
          {label:"Total Pekerja Aktif",n:data.active,icon:Users,color:"#365ac0"},
          {label:"Belum masuk",n:data.waiting,icon:Clock,color:"#b45309"},
          {label:"Sudah pulang",n:data.out,icon:LogOutIcon,color:"#08754d"},
          ...(user.features.shifts?[{label:"Terlambat",n:data.late,icon:Clock,color:"#be3455"}]:[]),
          ...(user.features.requests?[{label:"Izin",n:data.permission,icon:FileCheck2,color:"#6655b8"},{label:"Cuti",n:data.leave,icon:CalendarDays,color:"#036b8c"}]:[]),
        ].map(m=><div key={m.label}><m.icon color={m.color} size={19}/><strong><Counter value={m.n}/></strong><span>{m.label}</span></div>)}
      </div>
      <div className="orbit-pair">
        <section className="ui-panel">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="flex items-center gap-2"><TrendingUp size={18}/>Tren kehadiran</h2>
            <div className="flex rounded-xl bg-slate-100 p-1">{[7,30].map(n=><button key={n} aria-pressed={n===period} className="rounded-lg px-3 py-2 text-xs font-semibold aria-pressed:bg-white aria-pressed:shadow-sm" onClick={()=>setPeriod(n)}>{n} hari</button>)}</div>
          </div>
          <p className="mt-2 text-xs text-slate-500">Jumlah pekerja aktif yang check-in per hari</p>
          <div className="orbit-chart" aria-label="Grafik presensi">
            {points.map((p,i)=>{
              const date=p.day.slice(8)+"/"+p.day.slice(5,7);
              return <button key={p.day} title={date+" · "+p.count+" hadir"} aria-label={date+", "+p.count+" hadir, buka di kalender"}
                onClick={()=>{setCalMonth(Number(p.day.slice(5,7)));setCalYear(Number(p.day.slice(0,4)));setPinnedDate(p.day);document.getElementById("calendar-section-title")?.scrollIntoView({block:"start"});}}>
                <span className="orbit-bar" style={{height:(p.count/peak*80)+"%"}}/>
                <b>{p.count}</b>{(period===7 || (i%6===2 && i<28))&&<small>{date}</small>}
              </button>;
            })}
          </div>
        </section>
        <section className="ui-panel">
          <div className="flex justify-between gap-2"><h2>Aktivitas terbaru</h2><Link href="/logs" className="text-sm text-[var(--brand-primary)]">Semua log →</Link></div>
          {!data.activity.length && <div className="grid min-h-44 place-content-center justify-items-center gap-3 text-sm text-slate-500"><Clock size={28}/>Belum ada presensi hari ini.</div>}
          {data.activity.map(a=><Link className="mt-4 flex items-center gap-3 text-sm hover:underline" href={"/users/"+encodeURIComponent(a.id)} key={a.id+a.incoming}>
            <span className="orbit-avatar">{a.name.slice(0,1)}</span><span className="min-w-0 flex-1 truncate font-medium">{a.name}<small className="block text-slate-500">{a.incoming?"Masuk":"Pulang"}</small></span>
            <time className="text-xs tabular-nums text-slate-600">{new Date(a.time).toLocaleTimeString("id-ID",{hour:"2-digit",minute:"2-digit",timeZone:"Asia/Jakarta"})} WIB</time>
          </Link>)}
        </section>
      </div>
      {/* Interactive Attendance Calendar + Side-by-Side Hover/Click Panel */}
      <section
        aria-labelledby="calendar-section-title"
        className="bg-white rounded-2xl border border-slate-200 shadow-xs overflow-hidden"
      >
        <div className="px-5 py-4 border-b border-slate-200 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <div className="p-2 rounded-lg bg-emerald-50 text-emerald-700">
              <CalendarDays className="w-5 h-5" />
            </div>
            <div>
              <h2
                id="calendar-section-title"
                className="font-bold text-base text-slate-900"
              >
                Kalender Presensi Bulanan
              </h2>
              <p className="text-xs text-slate-500">
                Pilih tanggal untuk melihat jam masuk dan pulang.
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <select
              aria-label="Pilih Bulan"
              value={calMonth}
              onChange={(e) => setCalMonth(Number(e.target.value))}
              className="px-3 py-2 border border-slate-300 rounded-lg text-sm font-medium text-slate-900 bg-white"
            >
              {MONTH_NAMES.map((name, idx) => (
                <option key={name} value={idx + 1}>
                  {name}
                </option>
              ))}
            </select>
            <select
              aria-label="Pilih Tahun"
              value={calYear}
              onChange={(e) => setCalYear(Number(e.target.value))}
              className="px-3 py-2 border border-slate-300 rounded-lg text-sm font-medium text-slate-900 bg-white"
            >
              {yearOptions.map((y) => (
                <option key={y} value={y}>
                  {y}
                </option>
              ))}
            </select>
          </div>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-12 divide-y lg:divide-y-0 lg:divide-x divide-slate-200">
          {/* Calendar Grid */}
          <div className="lg:col-span-7 p-2 sm:p-4">
            <div className="grid grid-cols-7 gap-1.5 mb-2 text-center text-[11px] font-bold uppercase text-slate-500">
              {WEEKDAYS.map((d) => (
                <div key={d} className="py-1">
                  {d}
                </div>
              ))}
            </div>

            {calError ? <Problem text={calError} retry={reloadMonth} /> : calLoading && monthData.key !== calendarKey ? (
              <div className="py-16 flex flex-col items-center justify-center gap-2">
                <progress
                  aria-label="Memuat kalender presensi"
                  className="loading-spinner"
                />
                <span className="text-xs text-slate-500">
                  Memuat data bulan {MONTH_NAMES[calMonth - 1]} {calYear}...
                </span>
              </div>
            ) : (
              <div className="grid grid-cols-7 gap-1.5">
                {Array.from({ length: leadingEmpty }).map((_, idx) => (
                  <div key={`empty-${idx}`} className="h-16 rounded-lg bg-slate-50/50" />
                ))}
                {Array.from({ length: daysInMonth }, (_, i) => {
                  const dayNum = i + 1;
                  const dateStr = `${calYear}-${String(calMonth).padStart(
                    2,
                    "0"
                  )}-${String(dayNum).padStart(2, "0")}`;
                  const info = calDays[dateStr];
                  const count = info?.count ?? 0;
                  const isToday = dateStr === todayDate;
                  const isActive = dateStr === activeDate;

                  return (
                    <button
                      key={dateStr}
                      type="button"
                      onClick={() => setPinnedDate(dateStr)}
                      aria-pressed={isActive} aria-label={dateStr+", "+count+" hadir"} className={`h-16 min-w-0 p-1 sm:p-1.5 rounded-xl border text-left flex flex-col justify-between transition cursor-pointer ${
                        isActive
                          ? "border-emerald-600 bg-emerald-50 ring-2 ring-emerald-200"
                          : isToday
                            ? "border-sky-400 bg-sky-50/60 hover:border-emerald-400"
                            : "border-slate-200 bg-white hover:border-emerald-300 hover:bg-slate-50"
                      }`}
                    >
                      <span
                        className={`text-xs font-bold ${
                          isActive
                            ? "text-emerald-800"
                            : isToday
                              ? "text-sky-700"
                              : "text-slate-700"
                        }`}
                      >
                        {dayNum}
                      </span>
                      {count > 0 ? (
                        <span className="inline-flex items-center justify-center px-1.5 py-0.5 rounded-md bg-emerald-600 text-white text-[10px] font-bold leading-none self-end">
                          {count}
                        </span>
                      ) : (
                        <span className="text-[10px] text-slate-300 self-end">
                          -
                        </span>
                      )}
                    </button>
                  );
                })}
              </div>
            )}
          </div>

          {/* Side-by-Side Check-In (Kiri) & Check-Out (Kanan) Preview Panel */}
          <div className="lg:col-span-5 p-4 bg-slate-50/70 flex flex-col">
            <div className="flex items-center justify-between mb-3">
              <div>
                <div className="text-xs font-bold uppercase tracking-wider text-slate-500">
                  Tanggal Dipilih
                </div>
                <div className="text-sm font-bold text-slate-900">
                  {activeDate} • {activeDayData.count} Hadir
                </div>
              </div>
              <Link
                href={`/logs?start_date=${activeDate}&end_date=${activeDate}`}
                className="text-xs font-semibold text-emerald-700 hover:underline"
              >
                Semua log →
              </Link>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 flex-1">
              {/* Kiri: Check-In */}
              <div className="bg-white rounded-xl border border-emerald-200 p-3 flex flex-col">
                <div className="flex items-center justify-between pb-2 mb-2 border-b border-emerald-100">
                  <span className="inline-flex items-center gap-1.5 text-xs font-bold text-emerald-700">
                    <LogIn className="w-3.5 h-3.5" />
                    Check-In
                  </span>
                  <span className="text-[11px] font-bold px-1.5 py-0.5 rounded bg-emerald-50 text-emerald-700">
                    {activeDayData.checkIns.length}
                  </span>
                </div>
                {activeDayData.checkIns.length === 0 ? (
                  <p className="text-xs text-slate-400 py-4 text-center">
                    Belum ada Check-In
                  </p>
                ) : (
                  <ul className="space-y-2 max-h-60 overflow-y-auto pr-1">
                    {activeDayData.checkIns.map((c) => (
                      <li key={`in-${c.id}`} className="text-xs">
                        <Link
                          href={`/users/${c.user_id}`}
                          className="font-semibold text-slate-900 hover:text-emerald-700 hover:underline block truncate"
                        >
                          {c.full_name}
                        </Link>
                        <div className="text-[11px] text-slate-500">
                          {c.employee_code} •{" "}
                          <span className="text-emerald-700 font-medium">
                            {c.time}
                          </span>
                        </div>
                      </li>
                    ))}
                  </ul>
                )}
              </div>

              {/* Kanan: Check-Out */}
              <div className="bg-white rounded-xl border border-orange-200 p-3 flex flex-col">
                <div className="flex items-center justify-between pb-2 mb-2 border-b border-orange-100">
                  <span className="inline-flex items-center gap-1.5 text-xs font-bold text-orange-700">
                    <LogOutIcon className="w-3.5 h-3.5" />
                    Check-Out
                  </span>
                  <span className="text-[11px] font-bold px-1.5 py-0.5 rounded bg-orange-50 text-orange-700">
                    {activeDayData.checkOuts.length}
                  </span>
                </div>
                {activeDayData.checkOuts.length === 0 ? (
                  <p className="text-xs text-slate-400 py-4 text-center">
                    Belum ada Check-Out
                  </p>
                ) : (
                  <ul className="space-y-2 max-h-60 overflow-y-auto pr-1">
                    {activeDayData.checkOuts.map((c) => (
                      <li key={`out-${c.id}`} className="text-xs">
                        <Link
                          href={`/users/${c.user_id}`}
                          className="font-semibold text-slate-900 hover:text-orange-700 hover:underline block truncate"
                        >
                          {c.full_name}
                        </Link>
                        <div className="text-[11px] text-slate-500">
                          {c.employee_code} •{" "}
                          <span className="text-orange-700 font-medium">
                            {c.time}
                          </span>
                        </div>
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Quick Access */}
      <div>
        <h2 className="text-sm font-bold text-slate-800 uppercase tracking-wider mb-3">
          Quick Access
        </h2>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
          {quickLinks.map((q) => {
            const Icon = q.icon;
            return (
              <Link
                key={q.href}
                href={q.href}
                className="group bg-white p-5 rounded-xl border border-slate-200 hover:border-emerald-400 hover:shadow-sm transition flex items-start gap-4"
              >
                <div className={`p-3 rounded-xl shrink-0 ${q.color}`}>
                  <Icon className="w-5 h-5" />
                </div>
                <div className="flex-1 min-w-0">
                  <div className="flex items-center justify-between gap-2">
                    <h3 className="font-bold text-sm text-slate-900 group-hover:text-emerald-700">
                      {q.title}
                    </h3>
                    <ArrowRight className="w-4 h-4 text-slate-400 group-hover:text-emerald-600 transition-transform group-hover:translate-x-0.5" />
                  </div>
                  <p className="text-xs text-slate-500 mt-1">{q.desc}</p>
                </div>
              </Link>
            );
          })}
        </div>
      </div>

    </div>
  );
}
