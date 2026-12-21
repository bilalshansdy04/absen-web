import { NextRequest, NextResponse } from "next/server";
import { monitoringScope } from "@/lib/mobile-roles";
import { requireRole, MOBILE_WORKER_ROLES } from "@/lib/auth";
import { ensureDb } from "@/lib/db";
import { getFeatures } from "@/lib/features";
import { getAttendanceDateString, getWibIsoString } from "@/lib/time";

export async function GET(req: NextRequest) {
  const auth = await requireRole(req, MOBILE_WORKER_ROLES);
  if ("error" in auth) return auth.error;
  const features = await getFeatures(auth.user.id);
  const scope = await monitoringScope(auth.user.id,auth.user.role_code==="fld_coord");
  if (!features.team || !scope) {
    return NextResponse.json({ error: "Fitur tim nonaktif." }, { status: 403 });
  }
  const now = new Date();
  const day = getAttendanceDateString(now);
  const db = await ensureDb();
  const { rows } = await db.execute({
    sql: `WITH RECURSIVE ancestors AS (
        SELECT id,parent_id,kind FROM organization_units WHERE id=(SELECT unit_id FROM employee_organization WHERE user_id=?)
        UNION ALL SELECT o.id,o.parent_id,o.kind FROM organization_units o JOIN ancestors a ON o.id=a.parent_id
      ), visible_units AS (
        SELECT id FROM ancestors WHERE kind=?
        UNION ALL SELECT o.id FROM organization_units o JOIN visible_units v ON o.parent_id=v.id
      )
      SELECT u.full_name, u.employee_code, a.check_in_at, a.check_out_at,
      CASE WHEN ? THEN s.name END AS shift,
      CASE WHEN ? THEN s.start END AS start,
      CASE WHEN ? THEN s.finish END AS finish,
      CASE WHEN ? AND a.check_in_at IS NULL THEN (
        SELECT kind FROM staff_requests WHERE user_id=u.id AND status='Disetujui'
        AND kind IN ('Izin','Cuti') AND ? BETWEEN first_day AND last_day LIMIT 1
      ) END AS absence
      FROM users u LEFT JOIN employee_organization o ON o.user_id=u.id
      LEFT JOIN attendance_logs a ON a.user_id=u.id AND a.attendance_date=?
      LEFT JOIN shifts s ON s.user_id=u.id AND s.day=?
      WHERE u.id<>? AND u.is_active=1 AND u.deleted_at IS NULL AND u.role_code IN ('fld_member','fld_coord','fld_office')
        AND (?='company' OR o.unit_id IN (SELECT id FROM visible_units)
          OR (? IN ('team','legacy') AND EXISTS(SELECT 1 FROM team_members t WHERE t.coordinator_id=? AND t.member_id=u.id)))
      ORDER BY u.full_name COLLATE NOCASE, u.employee_code`,
    args: [auth.user.id, scope, features.shifts, features.shifts, features.shifts, features.requests, day, day, day, auth.user.id, scope, scope, auth.user.id],
  });
  return NextResponse.json({ day, updated: getWibIsoString(now), members: rows }, {
    headers: { "Cache-Control": "private, no-store" },
  });
}
