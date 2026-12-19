"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import {
  Users,
  CheckCircle2,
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

interface Metrics {
  total_active_members: number;
  checked_in_today: number;
  not_checked_in_today: number;
  checked_out_today: number;
}

interface RecentLog {
  id: string;
  user_id: string;
  employee_code: string;
  full_name: string;
  check_in_at: string | null;
  check_out_at: string | null;
}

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

function formatWibTime(iso: string | null): string {
  if (!iso) return "-";
  const match = iso.match(/T(\d{2}:\d{2}:\d{2})/);
  return match ? `${match[1]} WIB` : iso;
}

export function DashboardClient({
  user,
  todayDate,
}: {
  user: AdminSessionUser;
  todayDate: string;
}) {
  const [initialYear, initialMonth] = todayDate.split("-").map(Number);

  const [metrics, setMetrics] = useState<Metrics>({
    total_active_members: 0,
    checked_in_today: 0,
    not_checked_in_today: 0,
    checked_out_today: 0,
  });
  const [recentLogs, setRecentLogs] = useState<RecentLog[]>([]);
  const [loading, setLoading] = useState(true);

  const [calYear, setCalYear] = useState(initialYear);
  const [calMonth, setCalMonth] = useState(initialMonth);
  const [calDays, setCalDays] = useState<Record<string, CalendarDayData>>({});
  const [calLoading, setCalLoading] = useState(true);
  const [pinnedDate, setPinnedDate] = useState<string>(todayDate);

  useEffect(() => {
    async function load() {
      try {
        const res = await fetch(
          `/api/v1/admin/logs?start_date=${todayDate}&end_date=${todayDate}&limit=10`
        );
        if (res.ok) {
          const data = await res.json();
          if (data.metrics) setMetrics(data.metrics);
          setRecentLogs(data.logs || []);
        }
      } finally {
        setLoading(false);
      }
    }
    load();
  }, [todayDate]);

  useEffect(() => {
    async function loadCalendar() {
      setCalLoading(true);
      try {
        const res = await fetch(
          `/api/v1/admin/calendar?year=${calYear}&month=${calMonth}`
        );
        if (res.ok) {
          const data = await res.json();
          setCalDays(data.days || {});
        }
      } finally {
        setCalLoading(false);
      }
    }
    loadCalendar();
  }, [calYear, calMonth]);

  const activeDate = pinnedDate;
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
  ];

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-slate-900">
          Presensi hari ini
        </h1>
        <p className="text-sm text-slate-500">
          {todayDate} · {user.role_label} · Data diperbarui setiap hari pukul 04.00 WIB
        </p>
      </div>

      {/* Summary Metrics */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-white p-4 rounded-xl border border-slate-200 shadow-xs">
          <div className="flex items-center justify-between text-slate-500 text-xs font-medium mb-2">
            <span>Total Pekerja Aktif</span>
            <Users className="w-4 h-4 text-slate-400" />
          </div>
          <div className="text-2xl font-bold text-slate-900">
            {metrics.total_active_members}
          </div>
        </div>
        <div className="bg-white p-4 rounded-xl border border-slate-200 shadow-xs">
          <div className="flex items-center justify-between text-emerald-600 text-xs font-medium mb-2">
            <span>Sudah Check-In</span>
            <CheckCircle2 className="w-4 h-4" />
          </div>
          <div className="text-2xl font-bold text-emerald-700">
            {metrics.checked_in_today}
          </div>
        </div>
        <div className="bg-white p-4 rounded-xl border border-slate-200 shadow-xs">
          <div className="flex items-center justify-between text-amber-600 text-xs font-medium mb-2">
            <span>Belum Check-In</span>
            <Clock className="w-4 h-4" />
          </div>
          <div className="text-2xl font-bold text-amber-700">
            {metrics.not_checked_in_today}
          </div>
        </div>
        <div className="bg-white p-4 rounded-xl border border-slate-200 shadow-xs">
          <div className="flex items-center justify-between text-sky-600 text-xs font-medium mb-2">
            <span>Sudah Check-Out</span>
            <LogOutIcon className="w-4 h-4" />
          </div>
          <div className="text-2xl font-bold text-sky-700">
            {metrics.checked_out_today}
          </div>
        </div>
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
                Klik tanggal untuk melihat daftar Check-In (kiri) dan Check-Out
                (kanan)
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
          <div className="lg:col-span-7 p-4">
            <div className="grid grid-cols-7 gap-1.5 mb-2 text-center text-[11px] font-bold uppercase text-slate-500">
              {WEEKDAYS.map((d) => (
                <div key={d} className="py-1">
                  {d}
                </div>
              ))}
            </div>

            {calLoading ? (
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
                      className={`h-16 p-1.5 rounded-xl border text-left flex flex-col justify-between transition cursor-pointer ${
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
                Buka Log →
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

      {/* Recent Today Logs */}
      <div className="bg-white rounded-xl border border-slate-200 overflow-hidden shadow-xs">
        <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between">
          <h2 className="font-bold text-sm text-slate-900">
            Aktivitas Presensi Terbaru Hari Ini
          </h2>
          <Link
            href="/logs"
            className="text-xs font-semibold text-emerald-700 hover:underline"
          >
            Lihat Semua →
          </Link>
        </div>
        {loading ? (
          <div className="p-6 text-center text-sm text-slate-500">
            Memuat aktivitas...
          </div>
        ) : recentLogs.length === 0 ? (
          <div className="p-6 text-center text-sm text-slate-500">
            Belum ada presensi hari ini.
          </div>
        ) : (
          <div className="divide-y divide-slate-100">
            {recentLogs.map((l) => (
              <div
                key={l.id}
                className="px-5 py-3 flex items-center justify-between gap-4 hover:bg-slate-50"
              >
                <div>
                  <Link
                    href={`/users/${l.user_id}`}
                    className="font-semibold text-sm text-slate-900 hover:text-emerald-700 hover:underline"
                  >
                    {l.full_name}
                  </Link>
                  <div className="text-xs text-slate-500">{l.employee_code}</div>
                </div>
                <div className="text-right text-xs">
                  <div className="font-medium text-emerald-700">
                    In: {formatWibTime(l.check_in_at)}
                  </div>
                  <div className="font-medium text-orange-700">
                    Out: {formatWibTime(l.check_out_at)}
                  </div>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
