import {ensureDb} from "./db";
import {lateMinutes} from "./work";
import {getAttendanceDateString, getWibIsoString} from "./time";
import type {AdminSessionUser} from "@/components/AdminShell";

export const workerScope = `u.is_active=1 AND u.deleted_at IS NULL
  AND u.role_code IN ('fld_coord','fld_member','fld_office')
  AND (?='' OR (u.role_code='fld_member' AND EXISTS (
    SELECT 1 FROM (SELECT member_id,coordinator_id FROM team_members UNION ALL SELECT e.user_id,t.coordinator_id FROM employee_organization e JOIN team_coordinators t ON t.team_id=e.unit_id) t JOIN users c ON c.id=t.coordinator_id
    WHERE t.member_id=u.id AND c.role_code='fld_coord' AND c.is_active=1 AND c.deleted_at IS NULL
      AND t.coordinator_id=?)))`;

export async function overview(features: AdminSessionUser["features"], requested: string, now = new Date()) {
  const today = getAttendanceDateString(now);
  const db = await ensureDb();
  const teams = features.team ? (await db.execute(
    "SELECT id, full_name, employee_code FROM users WHERE role_code='fld_coord' AND is_active=1 AND deleted_at IS NULL ORDER BY full_name"
  )).rows.map(r => ({id:String(r.id), label:r.full_name+" · "+r.employee_code})) : [];
  const team = teams.some(t => t.id === requested) ? requested : "";
  const days = Array.from({length:30}, (_,i) =>
    new Date(Date.parse(today) - (29-i)*86400000).toISOString().slice(0,10));
  const [people, totals] = await db.batch([
    {sql:`SELECT u.id, u.full_name, a.check_in_at, a.check_out_at, s.start, s.grace,
      (SELECT kind FROM staff_requests WHERE user_id=u.id AND status='Disetujui'
        AND kind IN ('Cuti','Izin') AND ? BETWEEN first_day AND last_day LIMIT 1) absence
      FROM users u
      LEFT JOIN attendance_logs a ON a.user_id=u.id AND a.attendance_date=?
      LEFT JOIN shifts s ON s.user_id=u.id AND s.day=?
      WHERE ${workerScope}`,args:[today,today,today,team,team]},
    {sql:`SELECT a.attendance_date, COUNT(*) total FROM attendance_logs a JOIN users u ON a.user_id=u.id
      WHERE a.attendance_date BETWEEN ? AND ? AND a.check_in_at IS NOT NULL AND ${workerScope}
      GROUP BY a.attendance_date`,args:[days[0],today,team,team]},
  ],"read");
  const trend = new Map(totals.rows.map(r=>[r.attendance_date,Number(r.total)]));
  const activity: {id:string; name:string; time:string; incoming:boolean}[] = [];
  let present=0, out=0, leave=0, permission=0, late=0;
  for(const r of people.rows) {
    const person={id:String(r.id),name:String(r.full_name)};
    if (r.check_in_at) {
      present++;
      activity.push({...person,time:String(r.check_in_at),incoming:true});
      if(features.shifts && r.start && !r.absence && (lateMinutes(today,String(r.start),Number(r.grace),String(r.check_in_at)) ?? 0)>0) late++;
      if(r.check_out_at) {
        out++;
        activity.push({...person,time:String(r.check_out_at),incoming:false});
      }
    } else if (features.requests) {
      if(r.absence==="Cuti") leave++;
      if(r.absence==="Izin") permission++;
    }
  }
  activity.sort((a,b)=>Date.parse(b.time)-Date.parse(a.time));
  return {today, updated:getWibIsoString(now), teams, team, active:people.rows.length, present, out,
    late, leave, permission, waiting:people.rows.length-present-leave-permission,
    activity:activity.slice(0,5), trend:days.map(day=>({day,count:trend.get(day)??0}))};
}

export type Overview = Awaited<ReturnType<typeof overview>>;
