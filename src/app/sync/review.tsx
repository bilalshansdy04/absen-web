"use client";
import { ask } from "@/components/Feedback";
import {Pending, notify} from "@/components/Feedback";
import {useState,useTransition} from "react";
import {useRouter} from "next/navigation";
export function Review({id}:{id:string}){
 const router=useRouter();
 const [action,setAction]=useState<boolean|null>(null);
 const [refreshing,refresh]=useTransition();
 const busy=action!==null||refreshing;
 const [message,setMessage]=useState("");
 async function decide(accept:boolean){
  if(!await ask(accept?"Catat presensi?":"Tolak presensi?",accept?"Presensi offline ini akan masuk ke log kehadiran.":"Presensi ini tidak akan masuk ke log kehadiran.",accept?"Catat":"Tolak",!accept))return;
  setAction(accept); setMessage("");
  try{
   const res=await fetch("/api/v1/admin/sync",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({id,accept})});
   if(!res.ok)setMessage((await res.json()).error);
   else notify(accept?"Presensi disetujui.":"Keputusan tersimpan.");
   refresh(()=>router.refresh());
  }catch{setMessage("Gagal menyimpan keputusan.");}finally{setAction(null);}
 }
 return <fieldset disabled={busy} className="flex flex-wrap items-center gap-3 pt-2">
 <button className="ui-button ui-primary" onClick={()=>decide(true)}>{action===true?<Pending>Menyetujui…</Pending>:"Setujui"}</button>
 <button className="ui-button text-red-700" onClick={()=>decide(false)}>{action===false?<Pending>Menolak…</Pending>:"Tolak"}</button>
 <span role="status">{message}</span>{refreshing&&<Pending>Memperbarui daftar…</Pending>}</fieldset>;
}
