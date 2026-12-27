"use client";
import { ask } from "@/components/Feedback";
import {Avatar} from "@/components/RecordTools";
import { WorkerPicker } from "./WorkerPicker";
import {EmptyState, Pending} from "@/components/Feedback";
import {useState, useTransition} from "react";
import {useRouter} from "next/navigation";

interface Shift {user:string;label:string;day:string;name:string;site:string;start:string;finish:string;grace:number;absence:string}
const input="block mt-1 w-full rounded-xl border border-slate-300 bg-white px-3 py-3";
export function Shifts({today,month,workers,dates}:{today:string;month:string;workers:{id:string;label:string}[];dates:Shift[]}){
 const router=useRouter();
 const [changing, changeMonth] = useTransition();
 const day=month===today.slice(0,7)?today:month+"-01";
 const [action,setAction]=useState("");
 const [refreshing,refresh]=useTransition();
 const busy=!!action||changing||refreshing;
 const [message,setMessage]=useState("");
 const [filter,setFilter]=useState("");
 const [worker,setWorker]=useState("");
 const [missing,setMissing]=useState(false);
 async function send(body:Record<string,unknown>){
  setAction(body.remove ? JSON.stringify([body.user,body.first]) : "save");setMessage("");
  try{
   const res=await fetch("/api/v1/admin/shifts",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify(body)});
   const data=await res.json();
   setMessage(res.ok?(body.remove?"Shift dihapus.":data.count+" shift disimpan."):data.error);
   if(res.ok)refresh(()=>router.refresh());
  }catch{setMessage("Gagal menyimpan. Periksa koneksi.");}finally{setAction("");}
 }
 const visible=dates.filter(d=>!filter||filter===d.user);
 return <div className="records workflow space-y-5">
 <header><h1>Jadwal &amp; Shift</h1><p>Atur jam kerja, lokasi tugas, dan toleransi keterlambatan.</p></header>
 <form className="work-card" onSubmit={async e=>{
   e.preventDefault();
   if(!worker || !workers.some(w=>w.id===worker)){setMissing(true);e.currentTarget.querySelector<HTMLButtonElement>(".shift-trigger")?.focus();return;}
   const values=Object.fromEntries(new FormData(e.currentTarget));
   if(values.replace&&!await ask("Ganti shift?", "Jadwal pada rentang ini akan diganti dan keterlambatan akan dihitung ulang.","Ganti shift"))return;
   send({...values,user:worker,grace:Number(values.grace),weekdays:!!values.weekdays,replace:!!values.replace});
 }}>
 <h2 className="font-semibold mb-4 text-lg">Buat jadwal</h2>
 <fieldset disabled={busy} className="grid gap-4 text-sm sm:grid-cols-2 lg:grid-cols-3">
 <WorkerPicker workers={workers} value={worker} invalid={missing} select={id=>{setWorker(id);setMissing(false)}} />
 <label>Nama shift<input className={input} name="name" required maxLength={60} placeholder="Pagi"/></label>
 <label>Lokasi tugas<input className={input} name="site" maxLength={160} placeholder="Opsional"/></label>
 <label>Dari tanggal<input type="date" className={input} name="first" required defaultValue={day}/></label>
 <label>Sampai tanggal<input type="date" className={input} name="last" required defaultValue={day}/></label>
 <label>Toleransi terlambat (menit)<input className={input} type="number" name="grace" required min="0" max="180" defaultValue={0}/></label>
 <label>Masuk (WIB)<input className={input} type="time" name="start" required defaultValue="08:00"/></label>
 <label>Pulang (WIB)<input className={input} type="time" name="finish" required defaultValue="17:00"/></label>
 <div className="flex flex-col justify-center gap-3"><label><input type="checkbox" name="weekdays"/> Hanya Senin–Jumat</label><label><input type="checkbox" name="replace"/> Ganti jadwal yang sudah ada</label></div>
 <p className="col-span-full text-slate-600">Satu shift per hari kerja, dari 04.00 hingga 03.59 WIB esok hari. Lokasi tugas hanya keterangan. Batas GPS mengikuti Pengaturan.</p>
 <button className="ui-button ui-primary">{action==="save"?<Pending>Menyimpan…</Pending>:"Simpan jadwal"}</button>
 </fieldset></form>
 <div role="status">{refreshing?<Pending>Memperbarui jadwal…</Pending>:message}</div>
 <div className="flex flex-wrap items-center gap-4"><h2 className="mr-auto text-lg font-bold">Jadwal tersimpan</h2>
 <input aria-label="Bulan jadwal" disabled={busy} className="rounded-lg border border-slate-200 bg-white p-3" type="month" value={month} onChange={e=>{const value=e.target.value;if(value)changeMonth(()=>router.push("/shifts?month="+value));}}/>
 <WorkerPicker filter workers={workers} value={filter} disabled={busy} select={setFilter} /></div>
 {!changing&&<div className="record-stats">
 <div className="work-card">Shift bulan ini<strong>{visible.length}</strong></div>
 <div className="work-card">Pekerja terjadwal<strong>{new Set(visible.map(d=>d.user)).size}</strong></div>
 <div className="work-card">Shift saat izin atau cuti<strong>{visible.filter(d=>d.absence).length}</strong></div>
 </div>}
 <div className="divide-y divide-slate-100 rounded-2xl border border-slate-200 bg-white">
 {changing ? <Pending>Memuat jadwal…</Pending> : !visible.length && <EmptyState>Belum ada jadwal untuk pilihan ini.</EmptyState>}
 {!changing && visible.map(d=><div className="flex flex-wrap items-center gap-4 p-4 text-sm" key={d.user+d.day}>
 <Avatar name={d.label.split(" · ")[0]}/><div className="mr-auto"><strong>{d.label}</strong><p>{d.day} · {d.name} {d.absence&&<span className="record-badge">{d.absence} disetujui</span>}</p></div>
 <div>{d.start} – {d.finish} WIB · Toleransi {d.grace} mnt<p>{d.site}</p></div>
 <button disabled={busy} className="p-3 text-red-700" onClick={async()=>{if(await ask("Hapus shift?",d.label+" pada "+d.day+" akan dihapus dari jadwal.","Hapus",true))send({remove:true,user:d.user,first:d.day,last:d.day});}}>{action===JSON.stringify([d.user,d.day])?<Pending>Menghapus…</Pending>:"Hapus"}</button></div>)}</div>
 </div>;
}
