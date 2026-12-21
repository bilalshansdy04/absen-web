import { workerScope } from "@/lib/dashboard";
import { getFeatures } from "@/lib/features";
import { NextRequest, NextResponse } from "next/server";
import { ensureDb } from "@/lib/db";
import { requireRole, WEB_ADMIN_ROLES } from "@/lib/auth";
import { getAttendanceDateString } from "@/lib/time";

export interface CalendarEntry {
  id: string;
  user_id: string;
  employee_code: string;
  full_name: string;
  time: string;
}

export async function GET(req: NextRequest) {
  const auth = await requireRole(req, WEB_ADMIN_ROLES);
  if ("error" in auth) return auth.error;

  const today = getAttendanceDateString();
  const [defaultYear, defaultMonth] = today.split("-").map(Number);

  const year = Number(req.nextUrl.searchParams.get("year") || defaultYear);
  const month = Number(req.nextUrl.searchParams.get("month") || defaultMonth);

  if (
    !Number.isInteger(year) ||
    year < 2020 ||
    year > 2100 ||
    !Number.isInteger(month) ||
    month < 1 ||
    month > 12
  ) {
    return NextResponse.json(
      { error: "Parameter tahun atau bulan tidak valid." },
      { status: 400 }
    );
  }

  const monthPrefix = `${year}-${String(month).padStart(2, "0")}`;
  const startDate = `${monthPrefix}-01`;
  const endDate = `${monthPrefix}-31`;

  const team = req.nextUrl.searchParams.get("team") || "";
  if (team && !(await getFeatures()).team) return NextResponse.json({error:"Fitur tim nonaktif."},{status:403});
  const db = await ensureDb();
  const res = await db.execute({
    sql: `SELECT
            a.id, a.user_id, a.attendance_date, a.check_in_at, a.check_out_at,
            u.employee_code, u.full_name
          FROM attendance_logs a
          JOIN users u ON u.id = a.user_id
          WHERE a.attendance_date >= ? AND a.attendance_date <= ?
            AND ${workerScope}
          ORDER BY a.attendance_date ASC, a.check_in_at ASC`,
    args: [startDate, endDate, team, team],
  });

  const days: Record<
    string,
    {
      count: number;
      checkIns: CalendarEntry[];
      checkOuts: CalendarEntry[];
    }
  > = {};

  const extractTime = (iso: string) => {
    const m = iso.match(/T(\d{2}:\d{2}:\d{2})/);
    return m ? `${m[1]} WIB` : iso;
  };

  for (const r of res.rows) {
    const dateKey = String(r.attendance_date);
    if (!days[dateKey]) {
      days[dateKey] = { count: 0, checkIns: [], checkOuts: [] };
    }
    const base = {
      id: String(r.id),
      user_id: String(r.user_id),
      employee_code: String(r.employee_code),
      full_name: String(r.full_name),
    };

    if (r.check_in_at) {
      days[dateKey].count += 1;
      days[dateKey].checkIns.push({
        ...base,
        time: extractTime(String(r.check_in_at)),
      });
    }
    if (r.check_out_at) {
      days[dateKey].checkOuts.push({
        ...base,
        time: extractTime(String(r.check_out_at)),
      });
    }
  }

  return NextResponse.json({
    year,
    month,
    today,
    days,
  });
}
