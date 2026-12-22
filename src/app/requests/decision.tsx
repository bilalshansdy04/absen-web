"use client";
import { ask } from "@/components/Feedback";
import {Pending, notify} from "@/components/Feedback";
import {useState,useTransition} from "react";
import {useRouter} from "next/navigation";

export function Decision({id}:{id:string}){
 const [action,setAction]=useState<boolean|null>(null);
 const [refreshing,refresh]=useTransition();
 const busy=action!==null||refreshing;
 const [error,setError]=useState("");
 const [note,setNote]=useState("");
 const router=useRouter();
 async function decide(accept:boolean){
   if(!accept&&!note.trim()){setError("Isi alasan penolakan.");return;}
   if(!await ask(accept?"Setujui pengajuan?":"Tolak pengajuan?",accept?"Jika ini pengajuan koreksi, log kehadiran akan langsung diperbarui.":"Alasan penolakan · "+note,accept?"Setujui":"Tolak",!accept))return;
   setAction(accept); setError("");
   try{
     const response=await fetch("/api/v1/admin/requests",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({id,accept,note})});
     if(!response.ok)setError((await response.json()).error);
     else notify(accept?"Pengajuan disetujui.":"Keputusan tersimpan.");
   refresh(()=>router.refresh());
   }catch{setError("Keputusan belum dikonfirmasi. Muat ulang daftar.");}finally{setAction(null);}
 }
 return <fieldset className="space-y-3" disabled={busy}>
 <textarea className="ui-input w-full" aria-label="Catatan admin" placeholder="Catatan admin, wajib untuk penolakan" maxLength={500} value={note} onChange={e=>setNote(e.target.value)}/>
 <div className="flex gap-3"><button className="ui-button ui-primary" onClick={()=>decide(true)}>{action===true?<Pending>Menyetujui…</Pending>:"Setujui"}</button>
 <button className="ui-button text-red-700" onClick={()=>decide(false)}>{action===false?<Pending>Menolak…</Pending>:"Tolak"}</button></div>
 <p role="alert" className="text-red-700">{error}</p>{refreshing&&<Pending>Memperbarui daftar…</Pending>}</fieldset>;
}
