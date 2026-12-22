import {NextRequest,NextResponse} from "next/server";
import {requireRole,MOBILE_WORKER_ROLES} from "@/lib/auth";
import {ensureDb} from "@/lib/db";
import {getFeatures,locationError} from "@/lib/features";
import {getAttendanceDateString,getWibIsoString,getWibDisplayDateTime} from "@/lib/time";
import {settle} from "@/lib/offline";
import {burnAttendanceWatermark} from "@/lib/watermark";
import {storeFile} from "@/lib/storage";

const failure=(error:string,status=400)=>NextResponse.json({error},{status});

export async function POST(req:NextRequest){
  const auth=await requireRole(req,MOBILE_WORKER_ROLES);
  if ("error" in auth) return auth.error;
  const {user}=auth;
  const body=await req.formData();
  const id=String(body.get("id"));
  const action=body.get("action");
  const captured=new Date(String(body.get("captured")));
  const now=new Date();
  if(body.get("user")!==user.id) return failure("Masuk dengan akun pembuat presensi.",403);
  if(!/^[a-f0-9-]{36}$/i.test(id) || !["check-in","check-out"].includes(String(action)) ||
    !Number.isFinite(+captured)) return failure("Data presensi tidak valid.");
  const db=await ensureDb();
  const lookup=async()=> (await db.execute({sql:"SELECT * FROM attendance_sync WHERE id=? AND user_id=?",args:[id,user.id]})).rows[0];
  const stamp=getWibIsoString(captured);
  const receipt=async()=>{
    await settle(id);
    const row=await lookup();
    if(!row || row.state==="uploading" || row.state==="ready")return failure("Unggahan masih diproses.",503);
    return NextResponse.json({ok:true,id,state:row.state,reason:row.reason,captured:row.captured,received:row.received});
  };
  const previous=await lookup();
  if(previous){
    if(previous.action!==action || previous.captured!==stamp)return failure("ID presensi sudah digunakan.",409);
    if(previous.state!=="uploading")return receipt();
  }
  const {offline,checkIn,checkOut}=await getFeatures(auth.user.id);
  if (action==="check-in" ? !checkIn : !checkOut) return failure("Akun ini tidak diizinkan melakukan presensi tersebut.",403);
  if(!offline)return failure("Presensi offline dinonaktifkan. Hubungi admin.",403);
  const photo=body.get("photo");
  if(!(photo instanceof File)||!photo.size||photo.size>4194304)return failure("Foto wajib diisi, maksimal 4 MB.");
  const lat=Number(String(body.get("lat")??"").trim()||NaN);
  const lng=Number(String(body.get("lng")??"").trim()||NaN);
  const address=String(body.get("address")||"").trim();
  if (address.length > 2000) return failure("Alamat terlalu panjang (maksimal 2.000 karakter).");
  const error=await locationError(lat, lng, auth.user.id);
  if(error)return failure(error);
  const age=+now - +captured;
  const reason=age < -60000 ? "Jam perangkat mendahului server"
    : age > offline.hours*3600000 ? "Melewati batas unggah"
    : offline.review && (body.get("offline")==="true" || age>90000) ? "Perlu persetujuan admin" : null;
  const day=getAttendanceDateString(captured);
  const lease=crypto.randomUUID();
  const claim=await db.execute({
    sql:`INSERT INTO attendance_sync(id,user_id,action,day,captured,received,lat,lng,address,state,reason,lease,expires)
    VALUES(?,?,?,?,?,?,?,?,?,'uploading',?,?,?)
    ON CONFLICT(id) DO UPDATE SET lease=excluded.lease,expires=excluded.expires,lat=excluded.lat,lng=excluded.lng,address=excluded.address
    WHERE user_id=excluded.user_id AND action=excluded.action AND captured=excluded.captured AND state='uploading' AND expires<?`,
    args:[id,user.id,String(action),day,stamp,getWibIsoString(now),lat,lng,address,reason,lease,+now+120000,+now],
  });
  if(!claim.rowsAffected)return failure("Sedang diproses, coba lagi nanti.",503);
  try {
    const display=getWibDisplayDateTime(captured);
    const image=await burnAttendanceWatermark({imageBuffer:Buffer.from(await photo.arrayBuffer()),
      action:action==="check-in"?"CHECK-IN":"CHECK-OUT",fullName:user.full_name,employeeCode:user.employee_code,
      displayTimeWib:display,address:address||`${lat}, ${lng}`,lat,lng});
    const ref=await storeFile(image,`${action}_${id}.jpg`,`[${action}] ${user.full_name} • ${display} • ${address}`);
    await db.execute({sql:"UPDATE attendance_sync SET photo=?,state='ready' WHERE id=? AND lease=?",args:[ref,id,lease]});
  }catch{
    await db.execute({sql:"UPDATE attendance_sync SET expires=0 WHERE id=? AND lease=?",args:[id,lease]});
    return failure("Penyimpanan foto belum tersedia.",503);
  }
  return receipt();
}
