import { NextRequest, NextResponse } from "next/server";
import { monitoringScope, readPrimaryMobileRoleName } from "@/lib/mobile-roles";
import { getFeatures } from "@/lib/features";
import { ensureDb } from "@/lib/db";
import { accountRoleLabel, ALL_ROLE_CODES, requireRole } from "@/lib/auth";
import { getAttendanceDateString, getWibIsoString } from "@/lib/time";

export async function GET(req: NextRequest) {
  const auth = await requireRole(req, ALL_ROLE_CODES);
  if ("error" in auth) return auth.error;

  const limitParam = Number(req.nextUrl.searchParams.get("days") || "30");
  const limit = Number.isInteger(limitParam) ? Math.min(Math.max(limitParam, 1), 30) : 30;

  const now = new Date();
  const todayDate = getAttendanceDateString(now);
  const db = await ensureDb();

  const [res, unreadRes, features, receipts] = await Promise.all([
    db.execute({
      sql: `SELECT id, attendance_date, check_in_at, check_in_lat, check_in_lng, check_in_address, check_in_tg_file_id,
                   check_out_at, check_out_lat, check_out_lng, check_out_address, check_out_tg_file_id
            FROM attendance_logs
            WHERE user_id = ? AND attendance_date BETWEEN ? AND ?
            ORDER BY attendance_date DESC`,
      args: [auth.user.id, getAttendanceDateString(new Date(now.getTime() - (limit - 1) * 86400000)), todayDate],
    }),
    db.execute({
      sql: `SELECT (SELECT COUNT(*)
            FROM notifications n
            WHERE (
              n.target_type = 'ALL'
              OR EXISTS (
                SELECT 1 FROM notification_targets nt
                WHERE nt.notification_id = n.id AND nt.user_id = ?
              )
            )
            AND NOT EXISTS (
              SELECT 1 FROM notification_reads nr
              WHERE nr.notification_id = n.id AND nr.user_id = ?
            )) AS cnt,
            (SELECT value FROM app_settings WHERE key='company_name') AS company,
            CASE WHEN u.kind='branch' THEN u.name WHEN p.kind='branch' THEN p.name ELSE b.name END AS branch,
            CASE WHEN u.kind='division' THEN u.name WHEN p.kind='division' THEN p.name END AS division,
            CASE WHEN u.kind='team' THEN u.name END AS team,
            j.name AS position_name, c.full_name AS coordinator
            FROM (SELECT ? AS uid) who
            LEFT JOIN employee_organization e ON e.user_id=who.uid
            LEFT JOIN organization_units u ON u.id=e.unit_id
            LEFT JOIN organization_units p ON p.id=u.parent_id
            LEFT JOIN organization_units b ON b.id=p.parent_id
            LEFT JOIN organization_units j ON j.id=e.position_id
            LEFT JOIN team_coordinators t ON t.team_id=u.id
            LEFT JOIN team_members m ON m.member_id=who.uid
            LEFT JOIN users c ON c.id=coalesce(t.coordinator_id,m.coordinator_id)
              AND c.is_active=1 AND c.deleted_at IS NULL AND c.role_code='fld_coord'`,
      args: [auth.user.id, auth.user.id,auth.user.id],
    }),
    getFeatures(auth.user.id),
    db.execute({sql:"SELECT id,state,reason FROM attendance_sync WHERE user_id=? AND state IN ('synced','review','rejected') ORDER BY received DESC LIMIT 100",args:[auth.user.id]}),
  ]);

  const history = res.rows.map((r) => ({
    id: String(r.id),
    attendance_date: String(r.attendance_date),
    check_in_at: r.check_in_at ? String(r.check_in_at) : null,
    check_in_lat: r.check_in_lat != null ? Number(r.check_in_lat) : null,
    check_in_lng: r.check_in_lng != null ? Number(r.check_in_lng) : null,
    check_in_address: r.check_in_address ? String(r.check_in_address) : null,
    check_in_tg_file_id: r.check_in_tg_file_id
      ? String(r.check_in_tg_file_id)
      : null,
    check_out_at: r.check_out_at ? String(r.check_out_at) : null,
    check_out_lat: r.check_out_lat != null ? Number(r.check_out_lat) : null,
    check_out_lng: r.check_out_lng != null ? Number(r.check_out_lng) : null,
    check_out_address: r.check_out_address ? String(r.check_out_address) : null,
    check_out_tg_file_id: r.check_out_tg_file_id
      ? String(r.check_out_tg_file_id)
      : null,
  }));

  const agenda = features.shifts ? (await db.execute({
    sql: `SELECT s.day,s.name,s.start,s.finish,s.site,s.grace,
      (SELECT kind FROM staff_requests WHERE user_id=s.user_id AND s.day BETWEEN first_day AND last_day AND status='Disetujui' AND kind!='Koreksi' LIMIT 1) AS absence
      FROM shifts s WHERE s.user_id=? AND s.day>=? ORDER BY s.day LIMIT 31`,
    args: [auth.user.id,todayDate],
  })).rows : [];
  const todayLog = history.find((h) => h.attendance_date === todayDate) || null;
  let status: "NOT_CHECKED_IN" | "CHECKED_IN" | "COMPLETED" = "NOT_CHECKED_IN";
  if (todayLog?.check_in_at && todayLog?.check_out_at) {
    status = "COMPLETED";
  } else if (todayLog?.check_in_at) {
    status = "CHECKED_IN";
  }

  const {cnt, ...organization} = unreadRes.rows[0];
  return NextResponse.json({
    server_time_wib: getWibIsoString(now),
    today_date: todayDate,
    agenda,
    status,
    today_log: todayLog,
    history,
    receipts: receipts.rows,
    features: {...features, teamAccess: features.team && !!(await monitoringScope(auth.user.id,auth.user.role_code==="fld_coord"))},
    unread_notifications_count: features.notifications ? Number(cnt ?? 0) : 0,
    user: {
      organization,
      id: auth.user.id,
      employee_code: auth.user.employee_code,
      full_name: auth.user.full_name,
      role_code: auth.user.role_code,
      role_label: accountRoleLabel(auth.user.role_code, await readPrimaryMobileRoleName(auth.user.id)),
    },
  }, {headers:{"Cache-Control":"private, no-store"}});
}
