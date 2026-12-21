"use client";

import Image from "next/image";
import { useState } from "react";
import { Check, CloudUpload, Monitor, Smartphone, ShieldCheck } from "lucide-react";
import { relativeLuminance, whiteTextContrast } from "@/lib/branding-colors";
import { Pending } from "./Feedback";

const presets = [
  ["Zamrud","#047857","#F2F8F5"],["Samudra","#075985","#F0F8FF"],
  ["Kobalt","#2449AC","#F2F5FF"],["Anggur","#71379B","#FAF5FF"],
  ["Delima","#A61E49","#FFF5F7"],["Grafit","#27354C","#F8FAFC"],
];

function matchColor(hex:string, light:boolean) {
  const rgb = [1,3,5].map(i=>parseInt(hex.slice(i,i+2),16));
  for(let step=1;step<=100;step++) {
    const next = "#"+rgb.map(v=>Math.round(v+((light?255:0)-v)*step/100).toString(16).padStart(2,"0")).join("").toUpperCase();
    if(light ? relativeLuminance(next)>=0.75 : whiteTextContrast(next)>=4.5) return next;
  }
  return light ? "#FFFFFF":"#000000";
}

export function PalettePicker({color,background,select}:{color:string;background:string;select:(c:string,b:string)=>void}) {
  const valid = /^#[0-9A-F]{6}$/i;
  const ratio = valid.test(color) ? whiteTextContrast(color) : null;
  const dark = valid.test(background) && relativeLuminance(background)<0.75;
  const pale = ratio!==null && ratio<4.5;
  return <div className="space-y-3 border-t border-slate-200 pt-5">
    <div className="text-sm font-semibold">Palet warna</div>
    <div className="flex flex-wrap gap-2">
      {presets.map(([name,c,b])=><button key={name} type="button" title={name} aria-label={name}
        className="swatch" style={{backgroundColor:c}} aria-pressed={color===c && background===b}
        onClick={()=>select(c,b)}>{color===c && background===b && <Check size={18}/>}</button>)}
    </div>
    <div className="flex flex-wrap items-center gap-2 text-xs">
      <span className={pale?"text-red-700":"text-slate-600"}>Kontras teks putih · {ratio===null?"—":ratio.toFixed(2)+" : 1"} (minimal 4,5)</span>
      {(pale || dark) && <button type="button" className="font-semibold underline underline-offset-4"
        onClick={()=>select(pale?matchColor(color,false):color,dark?matchColor(background,true):background)}>Sesuaikan otomatis</button>}
    </div>
  </div>;
}

export function LogoDrop({busy,upload}:{busy:boolean;upload:(file:File)=>void}) {
  const [over,setOver]=useState(false);
  const [error,setError]=useState("");
  function pick(file?:File){
    if (!file || busy) return;
    if (!["image/png","image/jpeg","image/webp"].includes(file.type) || !file.size || file.size>1048576) {
      setError("Pilih PNG, JPEG atau WebP maksimal 1 MB.");
      return;
    }
    setError("");
    upload(file);
  }
  return <div>
    <label className="logo-drop" data-over={over}
      onDragOver={e=>{e.preventDefault();setOver(true);}} onDragLeave={()=>setOver(false)}
      onDrop={e=>{e.preventDefault();setOver(false);pick(e.dataTransfer.files[0]);}}>
      <input className="sr-only" aria-label="Logo aplikasi" type="file" accept="image/png,image/jpeg,image/webp"
        onChange={e=>{pick(e.target.files?.[0]);e.target.value="";}}/>
      <CloudUpload size={24}/>
      <span>{busy?<Pending>Mengunggah…</Pending>:<strong>Tarik logo atau pilih berkas</strong>}
        <small className="block text-xs text-slate-600">PNG, JPEG, WebP · Maks. 1 MB · Langsung tersimpan</small></span>
    </label>
    {error && <p role="alert" className="text-sm text-red-700">{error}</p>}
  </div>;
}

export function Preview({name,primary,background,logo,invalid}:{
  name:string;primary:string;background:string;logo:string|null;invalid:boolean;
}) {
  const mark=logo?<Image unoptimized src={logo} alt="" width={30} height={30} className="rounded-lg object-cover"/>:<ShieldCheck size={22}/>;
  return <aside className="prefs-preview ui-panel">
    <div className="flex items-center justify-between"><h2 className="font-semibold">Pratinjau langsung</h2>
      <span className="flex gap-2 text-slate-500"><Monitor size={18}/><Smartphone size={18}/></span></div>
    <div className="sample-stage" aria-label="Contoh dashboard dan login mobile">
      <div className="sample-browser" style={{backgroundColor:background}}>
        <div className="sample-bar"><i/><i/><i/></div>
        <div className="sample-title">{mark}<b className="truncate">{name||"Nama aplikasi"}</b></div>
        <div className="sample-hero" style={{backgroundColor:primary}}><span>Presensi hari ini</span><b>86%</b></div>
        <div className="sample-chart">{[26,55,38,84,56,70,91,53,69].map((h,i)=><i key={i} style={{height:h+"%",background:primary}}/>)}</div>
      </div>
      <div className="sample-phone" style={{backgroundColor:background}}>
        <div style={{backgroundColor:primary}}>{mark}</div>
        <strong>{name||"Nama aplikasi"}</strong>
        <span>ID Karyawan</span><span>Kata sandi</span>
        <b style={{backgroundColor:primary}}>Masuk</b>
      </div>
    </div>
    <p className="text-xs leading-relaxed text-slate-600">{invalid?"Periksa kolom yang ditandai. Warna yang belum valid memakai nilai tersimpan.":"Contoh tampilan web dan mobile. Nama dan ikon di layar utama HP mengikuti versi APK."}</p>
  </aside>;
}
