import { ensureDb } from "./db";
import { getFeatures } from "./features";
import { monitoringScope } from "./mobile-roles";
import { getAttendanceDateString } from "./time";
import type { TeamScope } from "./mobile-role-options";

export async function monitorReport(userId: string, requested?: string) {
  const features = await getFeatures(userId);
  if (!features.webView) return null;
  const scope = await monitoringScope(userId, false, "webView");
  if (!scope || scope === "legacy") return null;
  const today = getAttendanceDateString();
  const day = features.webHistory && requested && /^\d{4}-\d{2}-\d{2}$/.test(requested)
    && requested <= today && Number.isFinite(Date.parse(requested))
    && new Date(requested).toISOString().slice(0,10) === requested ? requested : today;
  const members = await teamMembers(userId, scope, day, features.webShifts, features.webAbsences);
  return { members, today, day, scope, features };
}

export async function teamMembers(userId: string, scope: TeamScope | "legacy", day: string, shifts: boolean, requests: boolean) {
  const db = await ensureDb();
  const { rows } = await db.execute({
    sql: `WITH RECURSIVE ancestors AS (
        SELECT id,parent_id,kind FROM organization_units WHERE id=(SELECT unit_id FROM employee_organization WHERE user_id=?)
        UNION ALL SELECT o.id,o.parent_id,o.kind FROM organization_units o JOIN ancestors a ON o.id=a.parent_id
      ), visible_units AS (
        SELECT id FROM ancestors WHERE kind=?
        UNION ALL SELECT o.id FROM organization_units o JOIN visible_units v ON o.parent_id=v.id
      )
      SELECT u.full_name, u.employee_code, j.name AS position_name, a.check_in_at, a.check_out_at,
      CASE WHEN ?::boolean THEN s.name END AS shift,
      CASE WHEN ?::boolean THEN s.start END AS start,
      CASE WHEN ?::boolean THEN s.finish END AS finish,
      CASE WHEN ?::boolean AND a.check_in_at IS NULL THEN (
        SELECT kind FROM staff_requests WHERE user_id=u.id AND status='Disetujui'
        AND kind IN ('Izin','Cuti') AND ? BETWEEN first_day AND last_day LIMIT 1
      ) END AS absence
      FROM users u LEFT JOIN employee_organization o ON o.user_id=u.id
      LEFT JOIN organization_units j ON j.id=o.position_id
      LEFT JOIN attendance_logs a ON a.user_id=u.id AND a.attendance_date=?
      LEFT JOIN shifts s ON s.user_id=u.id AND s.day=?
      WHERE u.id<>? AND u.is_active=1 AND u.deleted_at IS NULL AND u.role_code IN ('fld_member','fld_coord','fld_office')
        AND (?='company' OR o.unit_id IN (SELECT id FROM visible_units)
          OR (? IN ('team','legacy') AND EXISTS(SELECT 1 FROM (SELECT member_id, coordinator_id FROM team_members UNION ALL SELECT e.user_id, t.coordinator_id FROM employee_organization e JOIN team_coordinators t ON t.team_id=e.unit_id JOIN users c ON c.id=t.coordinator_id WHERE c.role_code='fld_coord' AND c.is_active=1 AND c.deleted_at IS NULL) t WHERE t.coordinator_id=? AND t.member_id=u.id)))
      ORDER BY u.full_name COLLATE NOCASE, u.employee_code`,
    args: [userId, scope, shifts, shifts, shifts, requests, day, day, day, userId, scope, scope, userId],
  });
  return rows;
}
