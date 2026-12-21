import {NextRequest,NextResponse} from "next/server";
import {requireRole,WEB_ADMIN_ROLES} from "@/lib/auth";
import {getFeatures} from "@/lib/features";
import {ensureDb} from "@/lib/db";
import {at,range,problem,disabled} from "@/lib/work";

export async function POST(req:NextRequest){
 const auth=await requireRole(req,WEB_ADMIN_ROLES);
 if("error" in auth)return auth.error;
 if(!(await getFeatures()).shifts)return disabled();
 const b=await req.json().catch(()=>null);
 if(typeof b?.user!=="string")return problem("Pilih pekerja.");
 const days=range(b.first,b.last).filter(d=>!b.weekdays || ![0,6].includes(new Date(d).getUTCDay()));
 if(!days.length)return problem("Pilih rentang berisi hari kerja, maksimal 366 hari.");
 const db=await ensureDb();
 if(b.remove===true){
  if(days.length!==1)return problem("Hapus satu shift tiap kali.");
  await db.execute({sql:"DELETE FROM shifts WHERE day=? AND user_id=?",args:[days[0],b.user]});
  return NextResponse.json({ok:true});
 }
 const name=String(b.name??"").trim(),site=String(b.site??"").trim();
 const start=at(days[0],b.start),end=at(days[0],b.finish);
 if(!start||!end||start>=end)return problem("Shift harus berakhir setelah jam masuk dan sebelum pergantian hari presensi pukul 04.00 WIB.");
 if(!name||name.length>60||site.length>160||!Number.isInteger(b.grace)||b.grace<0||b.grace>180)return problem("Isi nama shift dan toleransi 0–180 menit.");
 const worker=await db.execute({sql:"SELECT id FROM users WHERE id=? AND is_active=1 AND deleted_at IS NULL",args:[b.user]});
 if(!worker.rows.length)return problem("Pekerja tidak aktif.");
 const tx=await db.transaction("write");
 try{
  if(b.replace!==true){
   const existing=await tx.execute({sql:"SELECT day FROM shifts WHERE user_id=? AND day BETWEEN ? AND ?",args:[b.user,b.first,b.last]});
   if(existing.rows.some(r=>days.includes(String(r.day))))return problem("Jadwal sudah ada. Pilih Ganti jadwal jika ingin memperbaruinya.",409);
  }
  await tx.batch(days.map(day=>({sql:`INSERT INTO shifts(user_id,day,name,start,finish,site,grace,author) VALUES(?,?,?,?,?,?,?,?)
  ON CONFLICT(user_id,day) DO UPDATE SET name=excluded.name,start=excluded.start,finish=excluded.finish,site=excluded.site,grace=excluded.grace,author=excluded.author`,
   args:[b.user,day,name,b.start,b.finish,site,b.grace,auth.user.employee_code]})));
  await tx.commit();
  return NextResponse.json({ok:true,count:days.length});
 }finally{tx.close();}
}
