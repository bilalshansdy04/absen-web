import {Avatar} from "@/components/RecordTools";
import {EmptyState} from "@/components/Feedback";
import {redirect} from "next/navigation";
import Link from "@/components/ProgressLink";
import {AdminShell} from "@/components/AdminShell";
import {requireAdminPageSession} from "@/lib/session";
import {ensureDb} from "@/lib/db";
import {Decision} from "./decision";

const clock=(value:unknown)=>value?String(value).slice(11,16):"—";
export default async function Page({searchParams}:{searchParams:Promise<{status?:string}>}){
 const user=await requireAdminPageSession();
 if(!user.features.requests)redirect("/dashboard");
 const options=["Menunggu","Disetujui","Ditolak"];
 const selected=(await searchParams).status??"";
 const status=options.includes(selected)?selected:options[0];
 const db=await ensureDb();
 const result=await db.execute({sql:`SELECT r.*,u.full_name,u.employee_code FROM staff_requests r JOIN users u ON u.id=r.user_id
 WHERE r.status=? ORDER BY r.created_at DESC`,args:[status]});
 return <AdminShell user={user}><div className="records workflow space-y-5"><header><h1>Pengajuan pekerja</h1><p>Tinjau izin, cuti, dan koreksi jam presensi.</p></header>
 <nav aria-label="Status pengajuan" className="review-tabs">{options.map(s=><Link key={s} href={"/requests?status="+s} aria-current={status===s?"page":undefined} >{s}{status===s&&<strong>{result.rows.length}</strong>}</Link>)}</nav>
 {!result.rows.length&&<EmptyState>Belum ada pengajuan dalam daftar ini.</EmptyState>}
 {result.rows.map(r=><article key={String(r.id)} className="work-card space-y-4">
 <div className="flex gap-3 items-center flex-wrap"><Avatar name={String(r.full_name)}/>
 <div className="mr-auto"><h2 className="font-semibold">{String(r.full_name)}</h2><small>{String(r.employee_code)}</small></div>
 <span className="work-tag">{String(r.kind)}</span></div>
 <p className="font-medium">{String(r.first_day)}{r.last_day!==r.first_day&&" – "+r.last_day}</p>
 {r.kind==="Koreksi"&&<div className="flex flex-wrap gap-6 rounded-xl bg-slate-50 p-3 text-sm"><span>Semula {clock(r.original_in)} – {clock(r.original_out)}</span><strong>Usulan {clock(r.proposed_in)} – {clock(r.proposed_out)} WIB</strong></div>}
 <p className="whitespace-pre-wrap text-slate-600">{String(r.reason)}</p>
 {status==="Menunggu"?r.user_id===user.id?<p>Menunggu admin lain.</p>:<Decision id={String(r.id)}/>:<p className="border-t border-slate-200 pt-3 text-sm text-slate-600">{status} oleh {String(r.reviewer)} · {String(r.reviewed_at).slice(0,16).replace("T"," ")} WIB · {String(r.note||"Tanpa catatan")}</p>}
 </article>)}</div></AdminShell>;
}
