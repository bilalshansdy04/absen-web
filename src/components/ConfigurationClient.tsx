"use client";

import { useEffect, useState } from "react";
import { SettingsClient } from "./SettingsClient";
import { FeatureSettings } from "./FeatureSettings";
import type { Policy } from "@/lib/features";
import { canLeave, needsGuard } from "./SettingsGuard";
import { Preview, PalettePicker, LogoDrop } from "./AppearanceTools";
import { Palette, SlidersHorizontal, MapPin, BellRing, Cloud, Send, Database, ShieldCheck } from "lucide-react";
import type { Branding } from "@/lib/branding";
import type { StorageProvider } from "@/lib/storage";
import { ActionButton, Confirm, Hint, notify, Pending, Problem, Skeleton } from "./Feedback";
import { DEFAULT_PRIMARY_COLOR, brandErrors } from "@/lib/branding-colors";

const providerLabels: Record<StorageProvider, string> = {
  telegram: "Telegram",
  r2: "Cloudflare R2",
  s3: "Cloud S3 kompatibel",
};

interface StorageState {
  active: StorageProvider;
  configured: Record<StorageProvider, boolean>;
  r2: { endpoint: string; bucket: string; region: string; source: "saved" | "env" } | null;
}

async function request<T>(url: string, init?: RequestInit): Promise<T> {
  const response = await fetch(url, { cache: "no-store", signal: AbortSignal.timeout(45000), ...init });
  if (response.status === 401) throw new Error("Sesi berakhir. Masuk kembali untuk melanjutkan.");
  if (response.status === 403) throw new Error("Pengaturan ini memerlukan akses Super Admin.");
  const data = await response.json().catch(() => null);
  if (!response.ok || !data) throw new Error(data?.error || "Server belum mengonfirmasi perubahan. Periksa koneksi lalu coba lagi.");
  return data;
}

function failure(error: unknown) {
  return error instanceof Error && error.name === "Error" ? error.message :
    "Koneksi terputus atau terlalu lama. Periksa hasil sebelum mencoba lagi.";
}

function ColorField({ label, value, change, error }: {
  label: string; value: string; change: (v: string) => void; error: string;
}) {
  const valid = /^#[a-f0-9]{6}$/i.test(value);
  const id = label.replaceAll(" ", "-");
  return <div>
    <label htmlFor={id} className="block text-sm font-medium">{label}</label>
    <div className="mt-2 flex gap-2">
      <input type="color" aria-label={"Pilih " + label} value={valid ? value : "#ffffff"}
        className="size-11 shrink-0 cursor-pointer rounded-xl border border-slate-200 p-1"
        onChange={e => change(e.target.value.toUpperCase())} />
      <input id={id} value={value} aria-invalid={!!error} aria-describedby={error ? id+"-error" : undefined}
        autoComplete="off" spellCheck={false} className="ui-input min-w-0 font-mono"
        onChange={e => {
          const hex = e.target.value.trim().toUpperCase();
          change(/^[A-F0-9]{6}$/.test(hex) ? "#"+hex : hex);
        }} />
    </div>
    {error && <p id={id+"-error"} className="mt-1 text-sm text-red-700" role="alert">{error}</p>}
  </div>;
}

function Appearance() {
  const [saved, setSaved] = useState<Branding | null>(null);
  const [name, setName] = useState("");
  const [color, setColor] = useState(DEFAULT_PRIMARY_COLOR);
  const [background, setBackground] = useState("#F8FAFC");
  const [pending, setPending] = useState("");
  const [error, setError] = useState("");
  const [confirm, setConfirm] = useState(false);
  const [attempt, retry] = useState(0);
  const url = "/api/v1/admin/settings/branding";
  function apply(data: Branding) {
    setSaved(data);
    setName(data.app_name);
    setColor(data.primary_color);
    setBackground(data.background_color);
  }
  useEffect(() => {
    let active = true;
    request<Branding>(url).then(data => { if (active) apply(data); })
      .catch(e => { if (active) setError(failure(e)); });
    return () => { active = false; };
  }, [attempt]);

  async function update(method: "PUT" | "DELETE" | "POST", file?: File) {
    if (pending) return;
    setPending(method);
    setError("");
    try {
      const form = new FormData();
      if (file) form.set("logo", file);
      const data = await request<Branding>(file ? url + "/logo" : url, {
        method,
        headers: method === "PUT" ? { "Content-Type": "application/json" } : undefined,
        body: file ? form : method === "PUT" ? JSON.stringify({
          app_name: name.trim(), primary_color: color, background_color: background,
        }) : undefined,
      });
      if (file) setSaved(data);
      else apply(data);
      window.dispatchEvent(new CustomEvent("branding-updated", {detail: data}));
      notify(file ? "Logo diperbarui." : method === "PUT" ? "Tampilan tersimpan." : "Tampilan dikembalikan ke bawaan.");
    } catch (e) {
      setError(failure(e));
    } finally { setPending(""); }
  }

  if (!saved) return error ? <Problem text={error} retry={() => {setError(""); retry(n => n+1);}} /> :
    <Skeleton label="Memuat tampilan…" />;
  const errors = brandErrors(name, color, background);
  const invalid = Object.values(errors).some(Boolean);
  const dirty = name !== saved.app_name || color !== saved.primary_color || background !== saved.background_color;
  const accent = errors.primary ? saved.primary_color : color;
  return <div className="appearance-grid">
    <section className="ui-panel" data-settings-dirty={dirty} data-settings-busy={!!pending} aria-labelledby="brand-title">
    <div className="flex items-center justify-between"><h2 id="brand-title" className="text-lg font-semibold">Tampilan aplikasi</h2>
      <Hint text="Gunakan warna utama yang kontras dengan teks putih dan latar terang untuk teks gelap." /></div>
    <p className="mt-1 text-sm text-slate-600">Nama dan warna berlaku di web dan di dalam aplikasi mobile.</p>
    <form onChange={() => setError("")} onSubmit={e => {
      e.preventDefault();
      if (dirty && !invalid) void update("PUT");
    }}>
      <fieldset disabled={!!pending} className="mt-5 space-y-5">
        <div>
          <label htmlFor="app-name" className="flex justify-between text-sm font-medium">Nama aplikasi
            <span className="text-xs text-slate-500">{name.length}/40</span>
          </label>
          <input id="app-name" name="app_name" className="ui-input mt-2" maxLength={40} value={name}
            autoComplete="off" aria-invalid={!!errors.name} aria-describedby={errors.name ? "name-error" : undefined}
            onChange={e => setName(e.target.value)} />
          {errors.name && <p role="alert" id="name-error" className="mt-1 text-sm text-red-700">{errors.name}</p>}
        </div>
        <LogoDrop busy={!!pending} upload={file=>void update("POST", file)} />
        <PalettePicker color={color} background={background} select={(c,b)=>{setColor(c);setBackground(b);setError("");}} />
        <div className="grid gap-4 sm:grid-cols-2">
          <ColorField label="Warna utama" value={color} change={setColor} error={errors.primary} />
          <ColorField label="Warna latar" value={background} change={setBackground} error={errors.background} />
        </div>
        {error && <Problem text={error} />}
        <div className="prefs-actions">
          <ActionButton type="submit" className="ui-button ui-primary" pending={pending==="PUT"} label="Menyimpan…" disabled={invalid || !dirty}>Simpan tampilan</ActionButton>
          <button type="button" className="ui-button" onClick={() => setConfirm(true)}>Kembalikan bawaan</button>
          <span role="status" className="text-xs text-slate-600">{pending==="DELETE" ? <Pending>Memulihkan…</Pending> : !pending && dirty ? "Belum disimpan" : ""}</span>
        </div>

      </fieldset>
    </form>
    {confirm && <Confirm title="Kembalikan tampilan bawaan?" action="Kembalikan" onClose={() => setConfirm(false)}
      onConfirm={() => {setConfirm(false); void update("DELETE");}}>Nama, warna dan logo web serta mobile akan kembali ke pengaturan awal.</Confirm>}
  </section>
  <Preview name={name.trim()} primary={accent} background={errors.background ? saved.background_color : background}
    logo={saved.logo_url ? saved.logo_url+"?v="+encodeURIComponent(saved.updated_at || "") : null} invalid={invalid} />
  </div>;
}

const sections = [
  ["brand","Tampilan",Palette,true],
  ["features","Fitur",SlidersHorizontal,false],
  ["attendance","Presensi & lokasi",MapPin,false],
  ["reminders","Pengingat",BellRing,false],
  ["storage","Penyimpanan",Cloud,true],
  ["telegram","Telegram",Send,true],
  ["access","Keamanan",ShieldCheck,false],
] as const;

export function ConfigurationClient({owner,initial,version}:{owner:boolean;initial:Policy;version:string|null}) {
  const [tab, setTab] = useState(owner ? "brand" : "features");
  const [snapshot, setSnapshot] = useState({initial,version});
  useEffect(()=>{
    function unload(e:BeforeUnloadEvent) {
      if(document.querySelector("[data-settings-dirty=true],[data-settings-busy=true]")) {
        e.preventDefault();
        e.returnValue = true;
      }
    }
    let allowed:Element|null=null;
    async function navigate(e:MouseEvent) {
      if(e.button || e.ctrlKey || e.metaKey || e.shiftKey || e.altKey || !(e.target instanceof Element)) return;
      const link = e.target.closest("a[href]");
      if(link && !link.getAttribute("href")?.startsWith("#") && link!==allowed && needsGuard() && link instanceof HTMLAnchorElement) {
        e.preventDefault();
        e.stopPropagation();
        if(await canLeave() && link.isConnected){
          allowed=link;
          try { link.click(); } finally { allowed=null; }
        }
      }
    }
    window.addEventListener("beforeunload",unload);
    document.addEventListener("click",navigate,true);
    return ()=>{window.removeEventListener("beforeunload",unload);document.removeEventListener("click",navigate,true);};
  },[]);
  return <div className="prefs">
    <h1 className="text-3xl font-semibold tracking-tight">Pengaturan aplikasi</h1>
    <p className="mt-2 text-sm text-slate-600">Atur pengalaman tim di portal admin dan aplikasi mobile.</p>
    <nav className="prefs-nav" aria-label="Bagian pengaturan">
      {sections.filter(item=>owner || !item[3]).map(([key,label,Icon])=>
        <button key={key} type="button" aria-current={tab===key?"page":undefined}
          onClick={async()=>{if(key!==tab && await canLeave()) setTab(key);}}><Icon size={16}/>{label}</button>)}
    </nav>
    <div className="ui-arrive" key={tab}>
      {owner && tab==="brand" && <Appearance/>}
      {owner && tab==="storage" && <Storage/>}
      {owner && tab==="telegram" && <SettingsClient/>}
      {(tab==="features" || tab==="attendance" || tab==="reminders") &&
        <FeatureSettings {...snapshot} owner={owner} section={tab} onSaved={setSnapshot}/>}
      {tab==="access" && <section className="ui-panel max-w-3xl space-y-4">
        <h2 className="text-lg font-semibold">Keamanan dan hak akses</h2>
        <p>Akses saat ini · <strong>{owner?"Super Admin":"Admin Web"}</strong></p>
        <p className="text-sm text-slate-600">Super Admin mengelola tampilan, penyimpanan, Telegram, dan penguncian fitur. Admin Web dapat mengatur fitur yang tidak terkunci.</p>
        <h3 className="font-semibold">Fitur terkunci</h3>
        <p className="text-sm">{Object.values(snapshot.initial).filter(v=>v==="locked").length} fitur terkunci. Penguncian menonaktifkan fitur dan membatasi perubahan oleh Admin Web.</p>
      </section>}
    </div>
  </div>;
}

function Storage() {
  const [storage, setStorage] = useState<StorageState | null>(null);
  const [selected, setSelected] = useState<StorageProvider>("telegram");
  const [tested, setTested] = useState<StorageProvider | null>(null);
  const [r2Endpoint, setR2Endpoint] = useState("");
  const [r2Bucket, setR2Bucket] = useState("");
  const [r2AccessKey, setR2AccessKey] = useState("");
  const [r2SecretKey, setR2SecretKey] = useState("");
  const [action, setAction] = useState("");
  const busy = !!action;
  const [message, setMessage] = useState("");
  const [attempt, retry] = useState(0);
  useEffect(() => {
    let active = true;
    request<StorageState>("/api/v1/admin/settings/storage").then(store => {
      if (!active) return;
      setStorage(store);
      setSelected(store.active);
      setR2Endpoint(store.r2?.endpoint || "");
      setR2Bucket(store.r2?.bucket || "");
    }).catch(e => { if (active) setMessage(failure(e)); });
    return () => { active = false; };
  }, [attempt]);

  async function send(url: string, method: string, body: BodyInit, headers: HeadersInit) {
    if (busy) return;
    setAction(method);
    setMessage("");
    try {
      return await request<StorageState & { message: string }>(url, {method, body, headers});
    } catch (e) { setMessage(failure(e)); }
    finally { setAction(""); }
  }
  async function test() {
    setTested(null);
    const data = await send("/api/v1/admin/settings/storage", "POST", JSON.stringify({ provider: selected }), { "Content-Type": "application/json" });
    if (data) {
      setTested(selected);
      notify(data.message);
    }
  }

  async function activate() {
    setTested(null);
    const data = await send("/api/v1/admin/settings/storage", "PUT", JSON.stringify({ provider: selected }), { "Content-Type": "application/json" });
    if (data) {
      setTested(selected);
      setStorage((old) => old ? { ...old, active: selected } : old);
      notify(data.message);
    }
  }

  async function saveR2(event: React.FormEvent) {
    event.preventDefault();
    setTested(null);
    const data = await send("/api/v1/admin/settings/storage", "PATCH", JSON.stringify({
      endpoint: r2Endpoint, bucket: r2Bucket, accessKeyId: r2AccessKey, secretAccessKey: r2SecretKey,
    }), { "Content-Type": "application/json" });
    if (data) {
      setStorage(data);
      setR2Endpoint(data.r2!.endpoint);
      setR2Bucket(data.r2!.bucket);
      setR2AccessKey("");
      setR2SecretKey("");
      setTested("r2");
      notify(data.message);
    }
  }

  const changed = !!storage && (r2Endpoint !== (storage.r2?.endpoint || "") || r2Bucket !== (storage.r2?.bucket || "") || !!r2AccessKey || !!r2SecretKey);
  if (!storage) return message ? <Problem text={"Penyimpanan foto · " + message} retry={() => {setMessage("");retry(n=>n+1);}} /> : <Skeleton label="Memuat penyimpanan…" />;
  return <fieldset data-settings-dirty={changed} data-settings-busy={busy} disabled={busy} className="min-w-0 max-w-4xl">
    <section className="ui-panel space-y-5" aria-labelledby="storage-title">
      <div><h2 id="storage-title" className="text-lg font-semibold text-slate-900">Penyimpanan foto</h2><p className="text-sm text-slate-600">Pilihan baru berlaku untuk unggahan berikutnya. Foto lama tetap dibaca dari tempat asalnya.</p></div>
      <fieldset className="provider-list"><legend className="sr-only">Pilih penyimpanan</legend>
        {(Object.keys(providerLabels) as StorageProvider[]).map((provider) => <label key={provider} className="provider-card">
          <span className="flex items-center justify-between gap-3">{provider==="telegram"?<Send size={20}/>:provider==="r2"?<Cloud size={22}/>:<Database size={20}/>}<input type="radio" name="storage" checked={selected === provider} onChange={() => { setSelected(provider); setTested(null); setMessage(""); }} /></span><strong className="text-sm">{providerLabels[provider]}</strong>
          <span className="text-xs text-slate-600">{storage?.active === provider ? "Penyedia aktif" : storage?.configured[provider] ? "Siap diuji" : "Belum dikonfigurasi"}</span>
        </label>)}
      </fieldset>
      {selected === "r2" && <form onSubmit={saveR2} className="r2-edit" onChange={()=>setMessage("")}>
        <div><h3 className="text-sm font-semibold text-slate-900">Konfigurasi Cloudflare R2</h3><p className="mt-1 text-xs text-slate-600">Koneksi diuji sebelum disimpan. Kunci yang sudah disimpan tidak ditampilkan kembali.</p></div>
        <label className="block text-sm font-medium text-slate-700">Endpoint R2
          <input type="url" required value={r2Endpoint} onChange={(event) => { setR2Endpoint(event.target.value); setTested(null); }} placeholder="https://<account-id>.r2.cloudflarestorage.com" className="mt-1 block w-full rounded-lg border border-slate-300 bg-white px-3 py-2.5 text-slate-900 focus:outline-none focus:ring-2 focus:ring-emerald-600" />
        </label>
        <label className="block text-sm font-medium text-slate-700">Nama bucket
          <input required value={r2Bucket} onChange={(event) => { setR2Bucket(event.target.value); setTested(null); }} autoComplete="off" className="mt-1 block w-full rounded-lg border border-slate-300 bg-white px-3 py-2.5 text-slate-900 focus:outline-none focus:ring-2 focus:ring-emerald-600" />
        </label>
        <label className="block text-sm font-medium text-slate-700">Access Key ID
          <input value={r2AccessKey} onChange={(event) => { setR2AccessKey(event.target.value); setTested(null); }} required={!storage?.configured.r2} autoComplete="off" placeholder={storage?.configured.r2 ? "Kosongkan untuk memakai kunci tersimpan" : "Masukkan Access Key ID"} className="mt-1 block w-full rounded-lg border border-slate-300 bg-white px-3 py-2.5 text-slate-900 focus:outline-none focus:ring-2 focus:ring-emerald-600" />
        </label>
        <label className="block text-sm font-medium text-slate-700">Secret Access Key
          <input type="password" value={r2SecretKey} onChange={(event) => { setR2SecretKey(event.target.value); setTested(null); }} required={!storage?.configured.r2} autoComplete="new-password" placeholder={storage?.configured.r2 ? "Kosongkan untuk memakai kunci tersimpan" : "Masukkan Secret Access Key"} className="mt-1 block w-full rounded-lg border border-slate-300 bg-white px-3 py-2.5 text-slate-900 focus:outline-none focus:ring-2 focus:ring-emerald-600" />
        </label>
        <p className="text-xs text-slate-600">{storage?.r2 ? `Tersimpan dari ${storage.r2.source === "saved" ? "pengaturan admin" : "environment server"}. Region: auto.` : "Belum ada kredensial R2."}</p>
        <button type="submit" disabled={busy} className="rounded-lg border border-slate-300 bg-white px-4 py-2.5 text-sm font-medium text-slate-800 disabled:opacity-50">{action==="PATCH" ? <Pending>Menyimpan dan menguji…</Pending> : "Simpan dan uji R2"}</button>
      </form>}
      {selected === "s3" && <p className="text-xs text-slate-600">Kredensial S3 kompatibel diatur di environment server.</p>}
      {selected==="telegram" && <p className="text-sm">Kelola bot dan channel di bagian Telegram.</p>}
      {message && <Problem text={message} />}
      <p role="status" className="text-sm text-slate-600">{selected==="r2" && changed ? "Kredensial berubah. Simpan dan uji R2 sebelum aktivasi." : tested===selected ? "Koneksi berhasil diuji." : "Uji koneksi untuk memastikan penyimpanan siap."}</p>
      <div className="prefs-actions"><button type="button" disabled={busy || (selected==="r2" && changed) || !storage?.configured[selected]} onClick={test} className="rounded-lg border border-slate-300 px-4 py-2.5 text-sm font-medium text-slate-800 disabled:opacity-50">{action==="POST" ? <Pending>Menguji…</Pending> : "Uji penyimpanan"}</button><button type="button" disabled={busy || tested !== selected || storage?.active === selected} onClick={activate} className="rounded-lg bg-emerald-600 px-4 py-2.5 text-sm font-semibold text-white disabled:opacity-50">{action==="PUT" ? <Pending>Mengaktifkan…</Pending> : "Aktifkan pilihan"}</button></div>
    </section>
  </fieldset>;
}
