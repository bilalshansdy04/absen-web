"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import Image from "next/image";
import { ArrowRight, Check, Circle, Eye, EyeOff, KeyRound, Lock, ShieldCheck } from "lucide-react";
import { useBranding } from "@/components/BrandingProvider";
import { Pending, Problem } from "@/components/Feedback";

export default function ChangePasswordPage() {
  const branding = useBranding();
  const router = useRouter();
  const [password,setPassword] = useState("");
  const [repeat,setRepeat] = useState("");
  const [saving,setSaving] = useState(false);
  const [opening,open] = useTransition();
  const [error,setError] = useState("");
  const [submitted,setSubmitted] = useState(false);
  const checks = [
    {label:"8 karakter atau lebih", ok:password.length >= 8},
    {label:"Huruf", ok:/[a-zA-Z]/.test(password)},
    {label:"Angka", ok:/[0-9]/.test(password)},
  ];
  const valid = checks.every(item=>item.ok);
  const match = repeat.length > 0 && password === repeat;
  const busy = saving || opening;

  async function submit(event:React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy) return;
    setSubmitted(true);
    if (!valid || !match) {
      document.getElementById(valid?"repeat":"password")?.focus();
      return;
    }
    setSaving(true);
    setError("");
    try {
      const response = await fetch("/api/v1/auth/change-password", {
        method:"POST", headers:{"Content-Type":"application/json"},
        body:JSON.stringify({new_password:password}),
      });
      if (!response.ok) {
        setError((await response.json()).error || "Kata sandi belum tersimpan.");
        return;
      }
      open(()=>{router.replace("/"); router.refresh();});
    } catch {
      setError("Koneksi terputus. Periksa jaringan dan coba lagi.");
    } finally {
      setSaving(false);
    }
  }

  return <main className="orbit-login">
    <section className="orbit-space">
      <div className="relative z-10 flex items-center gap-3 text-xl font-bold tracking-tight">
        <span className="orbit-logo">{branding.logo_url ?
          <Image unoptimized src={branding.logo_url+"?v="+encodeURIComponent(branding.updated_at || "")} alt="" width={44} height={44} className="size-full rounded-xl object-cover"/> :
          <ShieldCheck/>}</span><span className="wrap-anywhere">{branding.app_name}</span>
      </div>
      <div className="orbit-solar" aria-hidden>
        <div className="orbit-core"><ShieldCheck size={76} strokeWidth={1.7}/></div>
        <span><Lock/></span><span><KeyRound/></span><span><Check/></span>
      </div>
      <p className="relative z-10 hidden text-4xl font-semibold tracking-tight lg:block xl:text-5xl">Lindungi akun Anda.</p>
    </section>
    <section className="grid place-items-center px-6 py-10">
      <form noValidate onSubmit={submit} className="orbit-form w-full max-w-sm">
        <p className="mb-3 flex items-center gap-2 text-xs font-bold uppercase tracking-[.15em] text-[var(--brand-primary)]"><KeyRound size={17}/>Keamanan akun</p>
        <h1 className="text-3xl font-semibold tracking-tight">Buat kata sandi baru</h1>
        <p className="mt-2 mb-7 text-sm leading-relaxed text-slate-600">Pilih kata sandi yang hanya Anda ketahui. Gunakan sandi baru ini saat masuk berikutnya.</p>
        <fieldset disabled={busy}>
          <PasswordField id="password" label="Kata sandi baru" value={password} invalid={submitted&&!valid}
            onChange={value=>{setPassword(value);setError("");}}/>
          <div id="password-info" className="-mt-2 mb-6 flex flex-wrap gap-x-4 gap-y-2 text-xs" aria-live="polite">
            {checks.map(({label,ok})=><span key={label} className={"inline-flex items-center gap-1 font-medium "+(ok?"text-emerald-700":submitted?"text-rose-700":"text-slate-600")}>
              {ok?<Check size={15}/>:<Circle size={12}/>}<span className="sr-only">{ok?"Terpenuhi":"Diperlukan"}</span>{label}
            </span>)}
          </div>
          <PasswordField id="repeat" label="Ulangi kata sandi baru" value={repeat} invalid={submitted&&!match}
            onChange={value=>{setRepeat(value);setError("");}}/>
          <div id="repeat-info" aria-live="polite" className="-mt-2 mb-5 text-sm">
            {match ? <span className="flex items-center gap-1 text-emerald-700"><Check size={16}/>Kata sandi cocok</span> :
              (submitted||repeat.length>=password.length&&repeat) && <span className="text-rose-700">Masukkan kata sandi yang sama di kedua kolom.</span>}
          </div>
          {error && <div className="mb-4"><Problem text={error}/></div>}
          <button type="submit" className="ui-button ui-primary flex min-h-13 w-full items-center justify-center gap-3">
            {busy?<Pending>{opening?"Membuka portal…":"Menyimpan…"}</Pending>:<>Simpan dan lanjutkan <ArrowRight size={17}/></>}
          </button>
        </fieldset>
      </form>
    </section>
  </main>;
}

function PasswordField({id,label,value,invalid,onChange}:{
  id:string; label:string; value:string; invalid:boolean; onChange:(value:string)=>void;
}) {
  const [show,setShow] = useState(false);
  return <>
    <label htmlFor={id} className="text-sm font-semibold">{label}</label>
    <div className="orbit-field">
      <Lock aria-hidden/>
      <input id={id} required autoComplete="new-password" type={show?"text":"password"} value={value}
        onChange={event=>onChange(event.target.value)} aria-invalid={invalid} aria-describedby={id+"-info"}
        className="ui-input aria-invalid:border-rose-600" />
      <button type="button" aria-label={(show?"Sembunyikan":"Tampilkan")+" isi kolom "+label} onClick={()=>setShow(!show)}>
        {show?<EyeOff size={18}/>:<Eye size={18}/>}
      </button>
    </div>
  </>;
}
