import {redirect} from "next/navigation";
import {AdminShell} from "@/components/AdminShell";
import {requireAdminPageSession} from "@/lib/session";
import {getAttendanceDateString} from "@/lib/time";
import {ensureDb} from "@/lib/db";
import {Shifts} from "./shifts";

export default async function Page({searchParams}:{searchParams:Promise<{month?:string}>}){
 const user=await requireAdminPageSession();
 if(!user.features.shifts)redirect("/dashboard");
 const today=getAttendanceDateString(new Date());
 const selected=(await searchParams).month;
 const month=selected&&/^\d{4}-(0[1-9]|1[0-2])$/.test(selected)?selected:today.slice(0,7);
 const db=await ensureDb();
 const [workers,dates]=await Promise.all([
 db.execute("SELECT id,full_name,employee_code FROM users WHERE is_active=1 AND deleted_at IS NULL ORDER BY full_name"),
 db.execute({sql:`SELECT s.*,u.full_name,u.employee_code,(SELECT kind FROM staff_requests WHERE user_id=s.user_id AND status='Disetujui' AND kind!='Koreksi' AND s.day BETWEEN first_day AND last_day LIMIT 1) absence
 FROM shifts s JOIN users u ON u.id=s.user_id WHERE s.day BETWEEN ? AND ? ORDER BY day,start,full_name`,args:[month+"-01",month+"-31"]})]);
 return <AdminShell user={user}><Shifts key={month} today={today} month={month}
 workers={workers.rows.map(w=>({id:String(w.id),label:w.full_name+" · "+w.employee_code}))}
 dates={dates.rows.map(r=>({user:String(r.user_id),label:r.full_name+" · "+r.employee_code,day:String(r.day),start:String(r.start),finish:String(r.finish),name:String(r.name),site:String(r.site),grace:Number(r.grace),absence:String(r.absence??"")}))}/></AdminShell>;
}
