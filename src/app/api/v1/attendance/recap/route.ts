import { NextRequest, NextResponse } from "next/server";
import { ALL_ROLE_CODES, requireRole } from "@/lib/auth";
import { ensureDb } from "@/lib/db";
import { lateMinutes } from "@/lib/work";
import { getFeatures } from "@/lib/features";
import { getAttendanceDateString } from "@/lib/time";

export async function GET(req: NextRequest) {
  const auth = await requireRole(req, ALL_ROLE_CODES);
  if ("error" in auth) return auth.error;
  const features = await getFeatures(auth.user.id);
  if (!features.recap) {
    return NextResponse.json({ error: "Rekap Saya dinonaktifkan oleh admin." }, { status: 403 });
  }
  const today = getAttendanceDateString(new Date());
  const month = req.nextUrl.searchParams.get("month") ?? today.slice(0, 7);
  if (!/^\d{4}-(0[1-9]|1[0-2])$/.test(month) || month < "0001-01" || month > today.slice(0, 7)) {
    return NextResponse.json({ error: "Pilih bulan yang valid hingga bulan ini." }, { status: 400 });
  }
  const db = await ensureDb();
  const result = await db.execute({
    sql: `SELECT attendance_date, check_in_at, check_out_at,
                 check_in_address, check_out_address, check_in_lat, check_in_lng,
                 check_out_lat, check_out_lng, check_in_tg_file_id, check_out_tg_file_id
          FROM attendance_logs
          WHERE user_id = ? AND attendance_date BETWEEN ? AND ?
            AND check_in_at IS NOT NULL
          ORDER BY attendance_date DESC`,
    args: [auth.user.id, month + "-01", month === today.slice(0, 7) ? today : month + "-31"],
  });
  const shifts = features.shifts ? (await db.execute({
    sql: `SELECT s.day, s.start, s.grace FROM shifts s WHERE s.user_id=? AND s.day BETWEEN ? AND ?
      AND NOT EXISTS(SELECT 1 FROM staff_requests WHERE user_id=s.user_id AND status='Disetujui' AND kind!='Koreksi' AND s.day BETWEEN first_day AND last_day)`,
    args: [auth.user.id,month+"-01",month+"-31"],
  })).rows : [];
  const schedule = new Map(shifts.map(s=>[s.day,s]));
  const history=result.rows.map(row=>{
    const shift=schedule.get(row.attendance_date);
    return {...row,late_minutes:shift?lateMinutes(String(shift.day),String(shift.start),Number(shift.grace),String(row.check_in_at)):null};
  });
  const attended = new Set(result.rows.map(row => row.attendance_date));
  const missing = shifts.map(s => String(s.day))
    .filter(day => day < today && !attended.has(day)).sort();
  return NextResponse.json({ month, today, history, missing }, {
    headers: { "Cache-Control": "private, no-store" },
  });
}
