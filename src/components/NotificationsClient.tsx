"use client";
import { useBranding } from "./BrandingProvider";
import { Pending, Skeleton, Problem } from "./Feedback";

import { useEffect, useState, useCallback } from "react";
import {
  Bell,
  Send,
  Users,
  CheckCircle2,
  AlertCircle,
  Search,
  Sparkles,
} from "lucide-react";

interface UserItem {
  id: string;
  employee_code: string;
  full_name: string;
  role_code: string;
  role_label: string;
  is_active: boolean;
}

interface SentNotification {
  id: string;
  title: string;
  message: string;
  category: string;
  target_type: "ALL" | "SELECTED";
  target_count: number;
  created_by: string;
  created_at: string;
}

const notificationTemplates = (appName: string) => [
  {
    label: "Pengingat Check-In",
    category: "REMINDER" as const,
    title: "Pengingat Presensi Masuk",
    message:
      `Jangan lupa melakukan Check-In melalui aplikasi ${appName} sebelum memulai pekerjaan hari ini.`,
  },
  {
    label: "Pengingat Check-Out",
    category: "REMINDER" as const,
    title: "Pengingat Presensi Pulang",
    message:
      "Pastikan Anda sudah melakukan Check-Out beserta foto lokasi sebelum meninggalkan area kerja.",
  },
  {
    label: "Info Penting / Jadwal",
    category: "IMPORTANT" as const,
    title: "Pemberitahuan Penting Operasional",
    message:
      "Mohon perhatian seluruh tim operasional: silakan cek jadwal dan koordinasi bersama koordinator hari ini.",
  },
];

export function NotificationsClient() {
  const { app_name } = useBranding();
  const [title, setTitle] = useState("");
  const [message, setMessage] = useState("");
  const [category, setCategory] = useState<"INFO" | "REMINDER" | "IMPORTANT">(
    "INFO"
  );
  const [targetType, setTargetType] = useState<"ALL" | "SELECTED">("ALL");
  const [selectedIds, setSelectedIds] = useState<Record<string, boolean>>({});
  const [userSearch, setUserSearch] = useState("");

  const [users, setUsers] = useState<UserItem[]>([]);
  const [sentList, setSentList] = useState<SentNotification[]>([]);
  const [sending, setSending] = useState(false);
  const [notice, setNotice] = useState<{
    type: "success" | "error";
    text: string;
  } | null>(null);

  const [initial, setInitial] = useState(true);
  const [loadError, setLoadError] = useState(false);
  const loadData = useCallback(async () => {
    try {
    const [uRes, nRes] = await Promise.all([
      fetch("/api/v1/admin/users"),
      fetch("/api/v1/admin/notifications"),
    ]);
    if (!uRes.ok || !nRes.ok) throw new Error();
    if (uRes.ok) {
      const uData = await uRes.json();
      const activeWorkers = (uData.users || []).filter(
        (u: UserItem) => u.is_active
      );
      setUsers(activeWorkers);
    }
    if (nRes.ok) {
      const nData = await nRes.json();
      setSentList(nData.notifications || []);
    }
    setLoadError(false);
    } catch { setLoadError(true); }
    finally { setInitial(false); }
  }, []);

  useEffect(() => {
    const timer = window.setTimeout(loadData, 0);
    return () => window.clearTimeout(timer);
  }, [loadData]);

  const filteredUsers = users.filter((u) => {
    const q = userSearch.trim().toLowerCase();
    if (!q) return true;
    return (
      u.full_name.toLowerCase().includes(q) ||
      u.employee_code.toLowerCase().includes(q)
    );
  });

  const selectedUserIds = Object.entries(selectedIds)
    .filter(([, checked]) => checked)
    .map(([id]) => id);

  async function handleSend(e: React.FormEvent) {
    e.preventDefault();
    setNotice(null);
    setSending(true);
    try {
      const res = await fetch("/api/v1/admin/notifications", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          title: title.trim(),
          message: message.trim(),
          category,
          target_type: targetType,
          user_ids: targetType === "SELECTED" ? selectedUserIds : [],
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setNotice({
          type: "error",
          text: data.error || "Gagal mengirim pemberitahuan.",
        });
        return;
      }
      setNotice({ type: "success", text: data.message });
      setTitle("");
      setMessage("");
      setSelectedIds({});
      loadData();
    } catch {
      setNotice({ type: "error", text: "Gagal terhubung ke server." });
    } finally {
      setSending(false);
    }
  }

  if (initial) return <Skeleton label="Memuat penerima dan pemberitahuan…" />;
  return (
    <div className="records workflow space-y-6">
      {loadError && <Problem text="Daftar penerima atau riwayat gagal dimuat." retry={() => {setInitial(true); void loadData();}} />}
      <div>
        <h1 className="text-2xl font-bold text-slate-900 flex items-center gap-2">
          <Bell className="w-6 h-6 text-emerald-600" />
          Pemberitahuan &amp; Broadcast
        </h1>
        <p className="text-sm text-slate-500">
          Kirim pengumuman ke semua pekerja (Broadcast) atau ke beberapa akun
          terpilih
        </p>
      </div>

      {notice && (
        <div
          className={`p-3.5 rounded-xl border text-sm flex items-start gap-2.5 ${
            notice.type === "success"
              ? "bg-emerald-50 border-emerald-200 text-emerald-800"
              : "bg-red-50 border-red-200 text-red-700"
          }`}
        >
          {notice.type === "success" ? (
            <CheckCircle2 className="w-4 h-4 mt-0.5 shrink-0" />
          ) : (
            <AlertCircle className="w-4 h-4 mt-0.5 shrink-0" />
          )}
          <span className="font-medium">{notice.text}</span>
        </div>
      )}

      <form
        onSubmit={handleSend}
        className="work-card space-y-5"
      >
        {/* Quick Templates */}
        <div>
          <div className="flex items-center gap-1.5 text-xs font-semibold text-slate-600 mb-2">
            <Sparkles className="w-3.5 h-3.5 text-amber-500" />
            <span>Template Pesan Cepat (Opsional):</span>
          </div>
          <div className="flex flex-wrap gap-2">
            {notificationTemplates(app_name).map((tpl) => (
              <button
                key={tpl.label}
                type="button"
                onClick={() => {
                  setCategory(tpl.category);
                  setTitle(tpl.title);
                  setMessage(tpl.message);
                }}
                className="px-3 py-1.5 rounded-lg border border-slate-300 bg-slate-50 hover:bg-emerald-50 hover:border-emerald-300 text-xs font-medium text-slate-700 cursor-pointer"
              >
                {tpl.label}
              </button>
            ))}
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          <div className="md:col-span-2">
            <label className="block text-xs font-medium text-slate-600 mb-1">
              Judul Pemberitahuan
            </label>
            <input
              type="text"
              required
              aria-label="Judul pemberitahuan" value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="Contoh: Jadwal Briefing Lapangan"
              className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm text-slate-900"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-600 mb-1">
              Kategori
            </label>
            <select
              aria-label="Kategori" value={category}
              onChange={(e) =>
                setCategory(
                  e.target.value as "INFO" | "REMINDER" | "IMPORTANT"
                )
              }
              className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm text-slate-900 bg-white"
            >
              <option value="INFO">Informasi Umum</option>
              <option value="REMINDER">Pengingat</option>
              <option value="IMPORTANT">Penting / Mendesak</option>
            </select>
          </div>
        </div>

        <div>
          <label className="block text-xs font-medium text-slate-600 mb-1">
            Isi Pesan
          </label>
          <textarea
            required
            rows={3}
            aria-label="Isi pesan" value={message}
            onChange={(e) => setMessage(e.target.value)}
            placeholder="Tulis pesan pemberitahuan untuk pekerja..."
            className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm text-slate-900"
          />
        </div>

        {/* Target Audience */}
        <div className="space-y-3">
          <label className="block text-xs font-medium text-slate-600">
            Target Penerima
          </label>
          <div className="flex flex-wrap gap-3">
            <button
              type="button"
              onClick={() => setTargetType("ALL")}
              className={`inline-flex items-center gap-2 px-4 py-2 rounded-lg border text-xs font-semibold cursor-pointer ${
                targetType === "ALL"
                  ? "border-emerald-600 bg-emerald-50 text-emerald-800"
                  : "border-slate-300 bg-white text-slate-700"
              }`}
            >
              <Users className="w-4 h-4" />
              Broadcast Semua Pengguna
            </button>
            <button
              type="button"
              onClick={() => setTargetType("SELECTED")}
              className={`inline-flex items-center gap-2 px-4 py-2 rounded-lg border text-xs font-semibold cursor-pointer ${
                targetType === "SELECTED"
                  ? "border-emerald-600 bg-emerald-50 text-emerald-800"
                  : "border-slate-300 bg-white text-slate-700"
              }`}
            >
              <Bell className="w-4 h-4" />
              Pilih penerima ({selectedUserIds.length})
            </button>
          </div>

          {targetType === "SELECTED" && (
            <div className="border border-slate-200 rounded-xl p-3 bg-slate-50 space-y-2">
              <div className="relative">
                <Search className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" />
                <input
                  type="text"
                  value={userSearch}
                  onChange={(e) => setUserSearch(e.target.value)}
                  placeholder="Cari nama atau ID karyawan..."
                  className="w-full pl-9 pr-3 py-2 border border-slate-300 rounded-lg text-xs text-slate-900 bg-white"
                />
              </div>
              <div className="max-h-48 overflow-y-auto divide-y divide-slate-200 bg-white rounded-lg border border-slate-200">
                {filteredUsers.map((u) => {
                  const checked = !!selectedIds[u.id];
                  return (
                    <label
                      key={u.id}
                      className="flex items-center gap-3 px-3 py-2 text-xs hover:bg-slate-50 cursor-pointer"
                    >
                      <input
                        type="checkbox"
                        checked={checked}
                        onChange={() =>
                          setSelectedIds((prev) => ({
                            ...prev,
                            [u.id]: !prev[u.id],
                          }))
                        }
                        className="rounded border-slate-300 text-emerald-600"
                      />
                      <span className="font-semibold text-slate-900">
                        {u.full_name}
                      </span>
                      <span className="text-slate-500 font-mono">
                        ({u.employee_code})
                      </span>
                      <span className="ml-auto text-slate-400">
                        {u.role_label}
                      </span>
                    </label>
                  );
                })}
              </div>
            </div>
          )}
        </div>

        <aside className="message-preview" aria-label="Pratinjau pemberitahuan">
          <div className="flex items-center flex-wrap gap-2 text-xs font-medium">
            <Bell size={16}/> Pratinjau · {category==="IMPORTANT"?"Penting":category==="REMINDER"?"Pengingat":"Informasi"}
            <span className="ml-auto">{targetType==="ALL"?"Semua penerima":selectedUserIds.length+" penerima dipilih"}</span>
          </div>
          <h3 className="font-semibold mt-3">{title.trim()||"Judul pemberitahuan"}</h3>
          <p className="whitespace-pre-wrap mt-1">{message.trim()||"Isi pesan akan muncul di sini."}</p>
        </aside>
        <div className="flex justify-end">
          <button
            type="submit"
            disabled={sending||!title.trim()||!message.trim()||(targetType==="SELECTED"&&!selectedUserIds.length)}
            className="inline-flex items-center gap-2 px-5 py-2.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-sm font-semibold disabled:opacity-50 cursor-pointer"
          >
            <Send className="w-4 h-4" />
            {sending
              ? <Pending>Mengirim…</Pending>
              : targetType === "ALL"
                ? "Kirim ke semua"
                : `Kirim ke ${selectedUserIds.length} penerima`}
          </button>
        </div>
      </form>

      {/* Sent History */}
      <div className="bg-white rounded-xl border border-slate-200 overflow-hidden shadow-xs">
        <div className="px-5 py-3.5 border-b border-slate-200 font-bold text-sm text-slate-900">
          Riwayat Pemberitahuan Terkirim
        </div>
        {sentList.length === 0 ? (
          <div className="p-6 text-center text-sm text-slate-500">
            Belum ada pemberitahuan dikirim.
          </div>
        ) : (
          <div className="divide-y divide-slate-100">
            {sentList.map((n) => (
              <div key={n.id} className="p-4 flex flex-col gap-1">
                <div className="flex items-center justify-between gap-2">
                  <span className="font-bold text-sm text-slate-900">
                    {n.title}
                  </span>
                  <span
                    className={`px-2 py-0.5 rounded-full text-[11px] font-semibold ${
                      n.target_type === "ALL"
                        ? "bg-violet-100 text-violet-800"
                        : "bg-sky-100 text-sky-800"
                    }`}
                  >
                    {n.target_type === "ALL"
                      ? "Broadcast Semua"
                      : `${n.target_count} Penerima`}
                  </span>
                </div>
                <p className="text-xs text-slate-600">{n.message}</p>
                <div className="text-[11px] text-slate-400">
                  Oleh {n.created_by} • {n.created_at}
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
