import {Photo,EmptyState} from "@/components/Feedback";
import {MapPin, Maximize2} from "lucide-react";
import {AdminShell} from "@/components/AdminShell";
import {requireAdminPageSession} from "@/lib/session";
import {ensureDb} from "@/lib/db";
import {Review} from "./review";
export default async function Page(){
 const user=await requireAdminPageSession();
 const db=await ensureDb();
 const {rows}=await db.execute(`SELECT s.*,u.full_name,u.employee_code FROM attendance_sync s JOIN users u ON u.id=s.user_id WHERE s.state='review' ORDER BY s.captured`);
 return <AdminShell user={user}><div className="records workflow space-y-5">
 <header><h1>Tinjauan presensi offline</h1>
 <p>{rows.length} menunggu keputusan. Periksa foto dan waktu dalam WIB. Tolak catatan ganda agar log lama tetap berlaku.</p></header>
 {!rows.length && <EmptyState>Semua presensi offline sudah ditinjau.</EmptyState>}
 {rows.map(r=>{
   const photo="/api/v1/admin/photos/"+encodeURIComponent(String(r.photo));
   const coords=Number(r.lat)+","+Number(r.lng);
   return <article key={String(r.id)} className="work-card sync-entry">
    <div>
     <div className="relative h-56 overflow-hidden rounded-xl bg-slate-100">
       <Photo loading="lazy" src={photo} alt={"Foto presensi "+r.full_name} className="size-full object-contain"/>
     </div>
     <a className="work-link" href={photo} target="_blank" rel="noreferrer"><Maximize2 size={15}/>Perbesar foto</a>
    </div>
    <div className="min-w-0 space-y-3">
     <div className="flex gap-3 flex-wrap items-center"><h2 className="mr-auto font-semibold text-lg">{String(r.full_name)} · {String(r.employee_code)}</h2>
      <span className="work-tag">{r.action==="check-in"?"Masuk":"Pulang"}</span></div>
     <p className="rounded-xl bg-amber-50 text-amber-900 p-3">{String(r.reason)}</p>
     <dl className="flex flex-wrap gap-x-8 gap-y-2">
      {[["Foto diambil",r.captured],["Diterima server",r.received]].map(([label,time])=><div key={String(label)}>
       <dt className="text-xs text-slate-500">{String(label)}</dt>
       <dd className="font-medium tabular-nums">{String(time).slice(0,19).replace("T"," ")}</dd></div>)}
     </dl>
     <p>{String(r.address||"Alamat tidak tersedia")}</p>
     {r.lat!=null&&r.lng!=null&&<a className="work-link" href={"https://www.google.com/maps?q="+coords} target="_blank" rel="noreferrer"><MapPin size={16}/>{coords}</a>}
     <Review id={String(r.id)}/>
    </div>
   </article>;
 })}
 </div></AdminShell>;
}
