import {NextRequest,NextResponse} from "next/server";
import {requireRole,WEB_ADMIN_ROLES} from "@/lib/auth";
import {getFeatures} from "@/lib/features";
import {ensureDb} from "@/lib/db";
import {getWibIsoString} from "@/lib/time";
import {disabled,problem} from "@/lib/work";

export async function GET(req:NextRequest) {
 const auth=await requireRole(req,WEB_ADMIN_ROLES);
 if("error" in auth)return auth.error;
 if(!(await getFeatures()).requests)return NextResponse.json({enabled:false,requests:[]});
 const db=await ensureDb();
 const requestedStatus=(req.nextUrl.searchParams.get('status')||'Menunggu').trim();
 const status=['Menunggu','Disetujui','Ditolak'].includes(requestedStatus)?requestedStatus:'Menunggu';
 const {rows}=await db.execute({
   sql:`SELECT r.id,r.kind,r.reason,r.first_day,r.last_day,r.original_in,r.original_out,r.proposed_in,r.proposed_out,r.status,r.note,r.reviewer,r.reviewed_at,
     u.full_name,u.employee_code FROM staff_requests r JOIN users u ON u.id=r.user_id
     WHERE r.status=? AND r.user_id<>? ORDER BY r.created_at DESC,r.id LIMIT 100`,
   args:[status,auth.user.id],
 });
 return NextResponse.json({enabled:true,requests:rows},{headers:{"Cache-Control":"private, no-store"}});
}

export async function POST(req:NextRequest){
 const auth=await requireRole(req,WEB_ADMIN_ROLES);
 if("error" in auth)return auth.error;
 const features=await getFeatures();
 if(!features.requests)return disabled();
 const b=await req.json().catch(()=>null);
 if(typeof b?.id!=="string"||typeof b.accept!=="boolean")return problem("Keputusan tidak valid.");
 const note=String(b.note??"").trim();
 if(note.length>500||(!b.accept&&!note))return problem("Isi alasan penolakan. Maksimal 500 karakter.");
 const db=await ensureDb();
 const tx=await db.transaction("write");
 try{
  const row=(await tx.execute({sql:"SELECT * FROM staff_requests WHERE id=? AND status='Menunggu'",args:[b.id]})).rows[0];
  if(!row)return problem("Pengajuan tidak ditemukan atau sudah diproses.",409);
  if(row.user_id===auth.user.id)return problem("Pengajuan sendiri harus ditinjau admin lain.",403);
  if(b.accept){
    const log=(await tx.execute({sql:"SELECT id,check_in_at,check_out_at FROM attendance_logs WHERE user_id=? AND attendance_date BETWEEN ? AND ? LIMIT 1",args:[row.user_id,row.first_day,row.last_day]})).rows[0];
    if((log?.id??null)!==row.original_id||(log?.check_in_at??null)!==row.original_in||(log?.check_out_at??null)!==row.original_out)return problem("Log telah berubah. Tolak pengajuan dan minta pengajuan baru.",409);
    if(row.kind==="Koreksi"){
      if(log){
        await tx.execute({sql:"UPDATE attendance_logs SET check_in_at=?,check_out_at=? WHERE id=?",args:[row.proposed_in,row.proposed_out,log.id]});
      }else{
        await tx.execute({sql:"INSERT INTO attendance_logs(id,user_id,attendance_date,check_in_at,check_out_at) VALUES(?,?,?,?,?)",args:[crypto.randomUUID(),row.user_id,row.first_day,row.proposed_in,row.proposed_out]});
      }
    }
  }
  const reviewer=auth.user.employee_code,status=b.accept?"Disetujui":"Ditolak";
  await tx.execute({sql:"UPDATE staff_requests SET status=?,note=?,reviewer=?,reviewed_at=? WHERE id=?",args:[status,note,reviewer,getWibIsoString(new Date()),row.id]});
  if(features.notifications){
    const id=crypto.randomUUID();
    await tx.execute({sql:"INSERT INTO notifications(id,title,message,category,target_type,created_by) VALUES(?,?,?,'INFO','SELECTED',?)",args:[id,`${row.kind} ${status.toLowerCase()}`,`${row.first_day} – ${row.last_day}. ${note}`,reviewer]});
    await tx.execute({sql:"INSERT INTO notification_targets(notification_id,user_id) VALUES(?,?)",args:[id,row.user_id]});
  }
  await tx.commit();
  return NextResponse.json({ok:true});
 }finally{tx.close();}
}
