"use client";
import { Pending, notify } from "@/components/Feedback";

import { useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import type { Policy } from "@/lib/features";

const items = [
  ["shifts", "Jadwal dan shift", "Atur jam kerja, lokasi tugas, dan toleransi keterlambatan. Jadwal muncul di beranda pekerja."],
  ["reminders", "Pengingat shift", "Notifikasi lokal Android untuk masuk dan pulang. Memerlukan jadwal aktif dan izin notifikasi di HP."],
  ["team", "Tim Hari Ini", "Admin Operasional dapat memantau presensi anggota yang ditugaskan di Kelola Tim."],
  ["requests", "Pengajuan pekerja", "Izin, cuti, koreksi jam presensi, dan persetujuan admin."],
  ["recap", "Rekap Saya", "Kalender, statistik mingguan, dan detail presensi bulanan di Riwayat pekerja."],
  ["notifications", "Pemberitahuan", "Admin dapat mengirim pesan dan pekerja dapat membuka kotak masuk."],
  ["nameRequests", "Pengajuan nama", "Pekerja dapat mengajukan perubahan nama. Menonaktifkan fitur juga menjeda peninjauan."],
  ["geofence", "Batas lokasi presensi", "Check-in dan check-out hanya diizinkan dalam radius yang sama dari satu titik."],
  ["offline", "Presensi offline", "Simpan foto dan GPS di perangkat saat jaringan buruk. Entri terlambat atau bentrok masuk ke tinjauan admin."],
] as const;

export function FeatureSettings({ initial, version, owner, section, onSaved }: {
  section:"features"|"attendance"|"reminders";
  onSaved:(next:{initial:Policy;version:string})=>void;
  initial: Policy; version: string | null; owner: boolean;
}) {
  const router = useRouter();
  const [policy, setPolicy] = useState(initial);
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState("");
  const [saved, setSaved] = useState(initial);
  const [revision, setRevision] = useState(version);

  const dirty = JSON.stringify(policy) !== JSON.stringify(saved);
  const title = {features:"Fitur web dan mobile",attendance:"Presensi dan lokasi",reminders:"Pengingat shift"}[section];
  const visible = items.filter(([key]) => {
    if (key==="reminders") return section==="reminders";
    if (key==="offline" || key==="geofence") return section==="attendance";
    return section==="features";
  });
  function change(key:typeof items[number][0], value:"on"|"off"|"locked") {
    setMessage("");
    setPolicy({...policy, [key]:value, ...(value==="on"?{}:
      key==="geofence"?{lat:saved.lat,lng:saved.lng,radius:saved.radius}:
      key==="offline"?{offlineReview:saved.offlineReview,offlineHours:saved.offlineHours}:
      key==="reminders"?{beforeIn:saved.beforeIn,beforeOut:saved.beforeOut}:{})});
  }

  async function save(event: FormEvent) {
    event.preventDefault();
    if (saving || !dirty) return;
    setSaving(true);
    try {
      const response = await fetch("/api/v1/admin/settings/features", {
        method: "PUT", signal: AbortSignal.timeout(30000), headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ policy, version: revision }),
      });
      const data = await response.json();
      if (!response.ok) return setMessage(data.error || "Gagal menyimpan fitur.");
      setSaved(policy);
      onSaved({initial:policy,version:data.version});
      notify("Perubahan fitur tersimpan.");
      setRevision(data.version);
      setMessage("Fitur disimpan. Muat ulang beranda mobile untuk melihat perubahan.");
      router.refresh();
    } catch {
      setMessage("Gagal menyimpan. Periksa koneksi dan coba lagi.");
    } finally {
      setSaving(false);
    }
  }

  return <form onSubmit={save} onChange={() => setMessage("")} data-settings-dirty={dirty} data-settings-busy={saving} className="ui-panel max-w-4xl">
    <h2 className="text-lg font-semibold text-slate-900">{title}</h2>
    <p className="mt-1 text-sm text-slate-600">{owner ? "Kunci fitur untuk menonaktifkannya dan membatasi perubahan oleh Admin Web. " : ""}Data lama tetap tersimpan saat fitur dimatikan.</p>
    <fieldset disabled={saving} className="mt-3 divide-y divide-slate-200">
      {visible.map(([key, label, note]) => <div key={key} className="flex flex-wrap items-center justify-between gap-4 py-5">
        <div className="min-w-44 flex-1"><strong className="block font-semibold">{label}</strong>
          <p id={"note-"+key} className="mt-1 text-sm text-slate-600">{note}</p></div>
        <div className="flex items-center gap-3">
          {owner && <button type="button" className="p-2 text-xs font-medium text-slate-600 underline underline-offset-4"
            aria-label={(policy[key]==="locked"?"Buka kunci ":"Kunci ")+label}
            onClick={()=>change(key,policy[key]==="locked"?"off":"locked")}>{policy[key]==="locked"?"Buka kunci":"Kunci"}</button>}
          <small>{policy[key]==="locked"?"Terkunci":policy[key]==="on"?"Aktif":"Nonaktif"}</small>
          <button role="switch" type="button" aria-label={label} aria-describedby={"note-"+key}
            aria-checked={policy[key]==="on"} disabled={policy[key]==="locked"} className="prefs-switch"
            onClick={()=>change(key,policy[key]==="on"?"off":"on")}/>
        </div>
      </div>)}
      {section==="reminders" && policy.reminders === "on" && <div className="space-y-3 py-4 text-sm">
        <h3 className="font-semibold">Waktu pengingat shift</h3>
        <div className="grid gap-3 sm:grid-cols-2">
          {([["beforeIn", "Sebelum masuk"], ["beforeOut", "Sebelum pulang"]] as const).map(([key, label]) =>
            <label key={key} className="flex flex-wrap items-center gap-2">{label}
              <input type="number" required min={0} max={120} step={1}
                className="min-h-11 w-20 rounded-lg border px-3"
                value={Number.isNaN(policy[key]) ? "" : policy[key]}
                onChange={e => setPolicy({...policy, [key]: e.target.valueAsNumber})} /> menit
            </label>)}
        </div>
        <p className="text-slate-600">{policy.shifts === "on"
          ? "Isi 0 untuk mengingatkan saat shift dimulai atau berakhir. Batas maksimal 120 menit."
          : "Aktifkan Jadwal dan shift agar pengingat berjalan."}</p>
      </div>}
      {section==="attendance" && policy.offline === "on" && <div className="space-y-3 py-4 text-sm">
        <label className="flex flex-wrap items-center gap-3">Batas unggah otomatis (1–168 jam)
          <input className="min-h-11 w-24 rounded-lg border px-3" type="number" min={1} max={168} required value={policy.offlineHours || ""}
            onChange={e => setPolicy({...policy, offlineHours: Number(e.target.value)})} />
        </label>
        <label className="flex items-center gap-3"><input type="checkbox" checked={policy.offlineReview}
          onChange={e => setPolicy({...policy, offlineReview: e.target.checked})} /> Tinjau presensi offline sebelum dicatat</label>
        <p>Foto dan GPS tetap wajib. Hari kerja berganti pukul 04.00 WIB.</p>
      </div>}
      {section==="attendance" && policy.geofence === "on" && <div className="grid gap-3 py-4 sm:grid-cols-3">
        {([["lat", "Lintang", 90], ["lng", "Bujur", 180], ["radius", "Radius (meter)", 50000]] as const).map(([key, label, max]) =>
          <label className="text-sm font-medium" key={key}>{label}
            <input type="number" required min={key === "radius" ? 25 : -max} max={max} step={key === "radius" ? 1 : "any"}
              defaultValue={policy[key] ?? ""} onChange={e => setPolicy({ ...policy, [key]: e.target.value === "" ? null : e.target.valueAsNumber })}
              className="mt-1 min-h-11 w-full rounded-lg border border-slate-300 px-3" />
          </label>)}
        <p className="text-sm text-slate-600 sm:col-span-3">Gunakan koordinat desimal dari peta dan radius 25 hingga 50.000 meter.</p>
      </div>}
      <div className="prefs-actions">
        {dirty && <small>Belum disimpan</small>}
        <button disabled={!dirty} className="min-h-11 rounded-lg bg-emerald-700 px-4 font-medium text-white disabled:opacity-60">{saving ? <Pending>Menyimpan…</Pending> : "Simpan fitur"}</button>
        <span role="status" className="text-sm text-slate-700">{message}</span>
      </div>
    </fieldset>
  </form>;
}
