"use client";

import { useEffect, useState } from "react";
import Image from "next/image";
import type { Branding } from "@/lib/branding";
import type { StorageProvider } from "@/lib/storage";
import { DEFAULT_PRIMARY_COLOR } from "@/lib/branding-colors";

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

export function ConfigurationClient() {
  const [branding, setBranding] = useState<Branding | null>(null);
  const [name, setName] = useState("");
  const [color, setColor] = useState(DEFAULT_PRIMARY_COLOR);
  const [background, setBackground] = useState("#F8FAFC");
  const [storage, setStorage] = useState<StorageState | null>(null);
  const [selected, setSelected] = useState<StorageProvider>("telegram");
  const [tested, setTested] = useState<StorageProvider | null>(null);
  const [r2Endpoint, setR2Endpoint] = useState("");
  const [r2Bucket, setR2Bucket] = useState("");
  const [r2AccessKey, setR2AccessKey] = useState("");
  const [r2SecretKey, setR2SecretKey] = useState("");
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");

  useEffect(() => {
    Promise.all([
      fetch("/api/v1/admin/settings/branding").then((r) => r.json()),
      fetch("/api/v1/admin/settings/storage").then((r) => r.json()),
    ]).then(([brand, store]: [Branding, StorageState]) => {
      setBranding(brand);
      setName(brand.app_name);
      setColor(brand.primary_color);
      setBackground(brand.background_color);
      setStorage(store);
      setSelected(store.active);
      setR2Endpoint(store.r2?.endpoint || "");
      setR2Bucket(store.r2?.bucket || "");
    }).catch(() => setMessage("Pengaturan belum dapat dimuat."));
  }, []);

  async function send(url: string, method: string, body?: BodyInit, headers?: HeadersInit) {
    setBusy(true);
    setMessage("");
    try {
      const response = await fetch(url, { method, body, headers });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || "Permintaan gagal.");
      return data;
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "Permintaan gagal.");
      return null;
    } finally {
      setBusy(false);
    }
  }

  async function saveBranding(event: React.FormEvent) {
    event.preventDefault();
    const data = await send("/api/v1/admin/settings/branding", "PUT", JSON.stringify({ app_name: name, primary_color: color, background_color: background }), { "Content-Type": "application/json" });
    if (data) {
      setBranding(data);
      setMessage("Tampilan berhasil disimpan.");
      window.dispatchEvent(new Event("branding-updated"));
    }
  }

  async function uploadLogo(file?: File) {
    if (!file) return;
    const form = new FormData();
    form.set("logo", file);
    const data = await send("/api/v1/admin/settings/branding/logo", "POST", form);
    if (data) {
      setBranding(data);
      setMessage("Logo berhasil diperbarui.");
      window.dispatchEvent(new Event("branding-updated"));
    }
  }

  async function resetBranding() {
    const data = await send("/api/v1/admin/settings/branding", "DELETE");
    if (data) {
      setBranding(data);
      setName(data.app_name);
      setColor(data.primary_color);
      setBackground(data.background_color);
      setMessage("Tampilan kembali ke bawaan.");
      window.dispatchEvent(new Event("branding-updated"));
    }
  }

  async function test() {
    const data = await send("/api/v1/admin/settings/storage", "POST", JSON.stringify({ provider: selected }), { "Content-Type": "application/json" });
    if (data) {
      setTested(selected);
      setMessage(data.message);
    }
  }

  async function activate() {
    const data = await send("/api/v1/admin/settings/storage", "PUT", JSON.stringify({ provider: selected }), { "Content-Type": "application/json" });
    if (data) {
      setStorage((old) => old ? { ...old, active: selected } : old);
      setMessage(data.message);
    }
  }

  async function saveR2(event: React.FormEvent) {
    event.preventDefault();
    const data = await send("/api/v1/admin/settings/storage", "PATCH", JSON.stringify({
      endpoint: r2Endpoint, bucket: r2Bucket, accessKeyId: r2AccessKey, secretAccessKey: r2SecretKey,
    }), { "Content-Type": "application/json" });
    if (data) {
      setStorage(data);
      setR2Endpoint(data.r2.endpoint);
      setR2Bucket(data.r2.bucket);
      setR2AccessKey("");
      setR2SecretKey("");
      setTested("r2");
      setMessage(data.message);
    }
  }

  return <div className="max-w-3xl space-y-6 mb-8">
    <div>
      <h1 className="text-2xl font-bold text-slate-900">Pengaturan aplikasi</h1>
      <p className="text-sm text-slate-600 mt-1">Nama, logo, warna, dan penyimpanan berlaku untuk web serta mobile.</p>
    </div>
    {message && <p role="status" className="rounded-lg border border-slate-200 bg-slate-50 px-4 py-3 text-sm text-slate-800">{message}</p>}
    <section className="rounded-xl border border-slate-200 bg-white p-6 space-y-5" aria-labelledby="brand-title">
      <div><h2 id="brand-title" className="text-lg font-semibold text-slate-900">Tampilan aplikasi</h2><p className="text-sm text-slate-600">Perubahan nama dan warna muncul tanpa rilis mobile baru.</p></div>
      <form onSubmit={saveBranding} className="space-y-4">
        <label className="block text-sm font-medium text-slate-700">Nama aplikasi
          <input required name="app_name" autoComplete="off" minLength={2} maxLength={40} value={name} onChange={(event) => setName(event.target.value)} className="mt-1 block w-full rounded-lg border border-slate-300 px-3 py-2.5 text-slate-900 focus:outline-none focus:ring-2 focus:ring-emerald-600" />
        </label>
        <label className="block text-sm font-medium text-slate-700">Warna latar
          <span className="mt-1 flex items-center gap-3"><input type="color" value={background} onChange={(event) => setBackground(event.target.value)} className="h-11 w-16 cursor-pointer rounded border border-slate-300" /><input value={background} onChange={(event) => setBackground(event.target.value)} pattern="#[0-9a-fA-F]{6}" className="w-32 rounded-lg border border-slate-300 px-3 py-2.5 font-mono text-slate-900" /></span>
          <span className="block mt-1 text-xs font-normal text-slate-500">Warna terang menjaga teks dan kartu tetap jelas.</span>
        </label>
        <label className="block text-sm font-medium text-slate-700">Warna utama
          <span className="mt-1 flex items-center gap-3"><input type="color" value={color} onChange={(event) => setColor(event.target.value)} className="h-11 w-16 cursor-pointer rounded border border-slate-300" /><input value={color} onChange={(event) => setColor(event.target.value)} pattern="#[0-9a-fA-F]{6}" className="w-32 rounded-lg border border-slate-300 px-3 py-2.5 font-mono text-slate-900" /></span>
          <span className="block mt-1 text-xs font-normal text-slate-500">Pilih warna gelap agar teks putih terbaca.</span>
        </label>
        <div className="rounded-lg border border-slate-200 p-4 flex items-center gap-3" style={{ backgroundColor: background, borderLeftColor: color, borderLeftWidth: 4 }}>
          {branding?.logo_url ? <Image unoptimized src={`${branding.logo_url}?v=${encodeURIComponent(branding.updated_at || "")}`} alt="Pratinjau logo" width={48} height={48} className="size-12 rounded-lg object-cover" /> : <span className="size-12 rounded-lg flex items-center justify-center text-white font-bold" style={{ backgroundColor: color }}>P</span>}
          <div><div className="font-semibold text-slate-900">{name || "Nama aplikasi"}</div><div className="text-xs text-slate-500">Pratinjau web dan mobile</div></div>
        </div>
        <div className="flex flex-wrap gap-3"><button disabled={busy} className="rounded-lg bg-emerald-600 px-4 py-2.5 text-sm font-semibold text-white disabled:opacity-50">Simpan tampilan</button><button type="button" disabled={busy} onClick={resetBranding} className="rounded-lg border border-slate-300 px-4 py-2.5 text-sm text-slate-700">Kembalikan bawaan</button></div>
      </form>
      <label className="block text-sm font-medium text-slate-700">Logo aplikasi
        <input type="file" accept="image/png,image/jpeg,image/webp" disabled={busy} onChange={(event) => uploadLogo(event.target.files?.[0])} className="mt-1 block w-full text-sm text-slate-700 file:mr-3 file:rounded-lg file:border-0 file:bg-slate-100 file:px-3 file:py-2.5" />
        <span className="block mt-1 text-xs font-normal text-slate-500">PNG, JPEG, atau WebP. Maksimal 1 MB. Ikon launcher HP memerlukan rilis aplikasi baru.</span>
      </label>
    </section>
    <section className="rounded-xl border border-slate-200 bg-white p-6 space-y-4" aria-labelledby="storage-title">
      <div><h2 id="storage-title" className="text-lg font-semibold text-slate-900">Penyimpanan foto</h2><p className="text-sm text-slate-600">Pilihan baru berlaku untuk unggahan berikutnya. Foto lama tetap dibaca dari tempat asalnya.</p></div>
      <fieldset className="space-y-2"><legend className="sr-only">Pilih penyimpanan</legend>
        {(Object.keys(providerLabels) as StorageProvider[]).map((provider) => <label key={provider} className="flex min-h-12 items-center justify-between gap-3 rounded-lg border border-slate-200 px-4 py-3 cursor-pointer">
          <span className="flex items-center gap-3"><input type="radio" name="storage" checked={selected === provider} onChange={() => { setSelected(provider); setTested(null); }} /><span className="text-sm font-medium text-slate-900">{providerLabels[provider]}</span></span>
          <span className="text-xs text-slate-600">{storage?.active === provider ? "Aktif" : storage?.configured[provider] ? "Siap diuji" : "Belum dikonfigurasi"}</span>
        </label>)}
      </fieldset>
      {selected === "r2" && <form onSubmit={saveR2} className="space-y-4 rounded-lg border border-slate-200 bg-slate-50 p-4">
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
        <button type="submit" disabled={busy} className="rounded-lg border border-slate-300 bg-white px-4 py-2.5 text-sm font-medium text-slate-800 disabled:opacity-50">Simpan dan uji R2</button>
      </form>}
      {selected === "s3" && <p className="text-xs text-slate-600">Kredensial S3 kompatibel diatur di environment server.</p>}
      <div className="flex gap-3"><button type="button" disabled={busy || !storage?.configured[selected]} onClick={test} className="rounded-lg border border-slate-300 px-4 py-2.5 text-sm font-medium text-slate-800 disabled:opacity-50">Uji penyimpanan</button><button type="button" disabled={busy || tested !== selected || storage?.active === selected} onClick={activate} className="rounded-lg bg-emerald-600 px-4 py-2.5 text-sm font-semibold text-white disabled:opacity-50">Aktifkan pilihan</button></div>
    </section>
  </div>;
}
