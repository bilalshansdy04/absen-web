import {NextRequest,NextResponse} from "next/server";
import {ALL_ROLE_CODES,requireRole} from "@/lib/auth";
import {getFeatures} from "@/lib/features";
import {ensureDb} from "@/lib/db";
import {getWibIsoString} from "@/lib/time";
import {at,range,problem,disabled} from "@/lib/work";

export async function GET(req:NextRequest){
 const auth=await requireRole(req,ALL_ROLE_CODES);
 if("error" in auth)return auth.error;
 if(!(await getFeatures(auth.user.id)).requests)return disabled();
 const db=await ensureDb();
 const status=req.nextUrl.searchParams.get('status')?.trim();
 const args:string[]=[auth.user.id];
 const where=status && ['Menunggu','Disetujui','Ditolak'].includes(status) ? ' AND status=?' : '';
 if(where) args.push(status!);
 const result=await db.execute({sql:`SELECT id,kind,first_day,last_day,status,reason,note,proposed_in,proposed_out,reviewed_at,created_at
 FROM staff_requests WHERE user_id=?${where} ORDER BY created_at DESC,rowid DESC LIMIT 100`,args});
 return NextResponse.json({requests:result.rows});
}

export async function POST(req:NextRequest){
 const auth=await requireRole(req,ALL_ROLE_CODES);
 if("error" in auth)return auth.error;
 if(!(await getFeatures(auth.user.id)).requests)return disabled();
 const b=await req.json().catch(()=>null);
 const kind=b?.kind;
 if(!["Izin","Cuti","Koreksi"].includes(kind))return problem("Jenis pengajuan tidak valid.");
 const reason=String(b.reason??"").trim();
 if(reason.length<3||reason.length>500)return problem("Tulis alasan 3–500 karakter.");
 if(!range(b.first,b.last).length)return problem("Rentang tanggal tidak valid atau melebihi 366 hari.");
 const fix=kind==="Koreksi";
 const start=fix?at(b.first,b.start):null,finish=fix&&b.finish?at(b.first,b.finish):null;
 const now=getWibIsoString(new Date());
 if(fix&&(b.first!==b.last||!start||start>now||(b.finish&&(!finish||finish<=start||finish>now))))return problem("Periksa jam koreksi. Gunakan satu hari kerja mulai 04.00 WIB dan waktu yang sudah berlalu.");
 const db=await ensureDb();
 const tx=await db.transaction("write");
 try{
  const uid=auth.user.id;
  const conflict=await tx.execute({sql:`SELECT id FROM staff_requests WHERE user_id=? AND first_day<=? AND last_day>=?
    AND (status='Menunggu' OR (status='Disetujui' AND kind!='Koreksi')) LIMIT 1`,args:[uid,b.last,b.first]});
  if(conflict.rows.length)return problem("Ada pengajuan aktif untuk tanggal ini.",409);
  const log=(await tx.execute({sql:"SELECT id,check_in_at,check_out_at FROM attendance_logs WHERE user_id=? AND attendance_date BETWEEN ? AND ? LIMIT 1",args:[uid,b.first,b.last]})).rows[0];
  if(!fix&&log)return problem("Sudah ada presensi pada rentang ini.",409);
  if(fix&&log?.check_out_at&&!finish)return problem("Isi jam pulang yang sudah tercatat.");
  const id=crypto.randomUUID();
  await tx.execute({sql:`INSERT INTO staff_requests(id,user_id,kind,first_day,last_day,reason,proposed_in,proposed_out,original_id,original_in,original_out,created_at)
   VALUES(?,?,?,?,?,?,?,?,?,?,?,?)`,args:[id,uid,kind,b.first,b.last,reason,start,finish,log?.id??null,log?.check_in_at??null,log?.check_out_at??null,now]});
  await tx.commit();
  return NextResponse.json({ok:true,id});
 }finally{tx.close();}
}
