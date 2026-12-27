"use client";
import { Pending } from "@/components/Feedback";

import {resetSession} from "@/lib/session-cache";
import { useState,useEffect } from "react";
import { useRouter } from "next/navigation";
import Image from "next/image";
import { ShieldCheck, Lock, User, Eye, EyeOff, ArrowRight, Check, CalendarDays, Users } from "lucide-react";
import { useBranding } from "@/components/BrandingProvider";

export default function LoginPage() {
  useEffect(()=>resetSession(),[]);
  const [show, setShow] = useState(false);
  const [enter, setEnter] = useState(false);
  const router = useRouter();
  const branding = useBranding();
  const [employeeCode, setEmployeeCode] = useState("");
  const [password, setPassword] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (loading || enter) return;
    setError("");
    setLoading(true);
    try {
      const res = await fetch("/api/v1/auth/login", {
        method: "POST", signal: AbortSignal.timeout(20000),
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          identifier: employeeCode.trim(),
          password,
          client: "web",
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || "Gagal masuk.");
        return;
      }

      resetSession();
      setEnter(true);
      if (data.user?.is_first_login) {
        router.push("/change-password");
      } else {
        router.push("/");
      }
      router.refresh();
    } catch {
      setError("Tidak dapat terhubung ke server.");
    } finally {
      setLoading(false);
    }
  }

  const logo = <span className="orbit-logo">{branding.logo_url ?
    <Image unoptimized src={branding.logo_url+"?v="+encodeURIComponent(branding.updated_at || "")} alt="" width={44} height={44} className="size-full rounded-xl object-cover" /> : <ShieldCheck />}</span>;
  return <main className={"orbit-login"+(enter?" orbit-enter":"")}>
    <section className="orbit-space">
      <h1 className="relative z-10 flex items-center gap-3 text-xl font-bold tracking-tight">{logo}<span className="break-all">{branding.app_name}</span></h1>
      <div className="orbit-solar" aria-hidden>
        <div className="orbit-core"><Check size={68} strokeWidth={3}/></div>
        <span><CalendarDays /></span><span><Users /></span><span><ShieldCheck /></span>
      </div>
      <div className="relative z-10 hidden lg:block">
        <p className="text-4xl font-semibold leading-tight tracking-tight xl:text-5xl">Satu pandangan.<br/>Seluruh tim.</p>
        <p className="mt-3 text-sm text-white/80">Pantau kehadiran, jadwal, dan pengajuan hari ini.</p>
      </div>
    </section>
    <section className="grid place-items-center px-6 py-12">
      <form onSubmit={handleSubmit} className="orbit-form w-full max-w-sm">
        <p className="mb-3 text-xs font-bold uppercase tracking-[.18em] text-[var(--brand-primary)]">Portal admin</p>
        <h2 className="text-3xl font-semibold tracking-tight">Selamat datang</h2>
        <p className="mt-2 mb-8 text-sm text-slate-600">Gunakan akun admin atau pemantau yang memiliki akses web.</p>
        <div><label htmlFor="employee" className="text-sm font-semibold">Username atau ID Karyawan</label>
        <div className="orbit-field"><User/><input id="employee" name="employee_code" required autoComplete="username" spellCheck={false} placeholder="Contoh: bilal332"
          value={employeeCode} onChange={e=>setEmployeeCode(e.target.value)} className="ui-input uppercase" /></div>
        </div>
        <div><label htmlFor="password" className="text-sm font-semibold">Kata Sandi</label>
        <div className="orbit-field"><Lock/><input id="password" type={show?"text":"password"} name="password" required autoComplete="current-password"
          placeholder="Masukkan kata sandi" value={password} onChange={e=>setPassword(e.target.value)} className="ui-input"/>
          <button type="button" aria-label={show?"Sembunyikan sandi":"Tampilkan sandi"} onClick={()=>setShow(!show)}>{show?<EyeOff size={18}/>:<Eye size={18}/>}</button>
        </div>
        </div>
        {error && <p role="alert" className="mb-4 rounded-xl bg-red-50 p-3 text-sm text-red-800">{error}</p>}
        <button disabled={loading || enter} type="submit" className="ui-button ui-primary flex min-h-13 w-full items-center justify-center gap-3">
          {loading || enter ? <Pending>{enter?"Membuka portal…":"Memeriksa akun…"}</Pending> : <>Masuk ke Dashboard <ArrowRight size={17}/></>}
        </button>
      </form>
    </section>
  </main>;
}
