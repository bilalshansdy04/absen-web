import { ensureDb } from "./db";
import { getAttendanceDateString } from "./time";
import type { Unit, Worker } from "./organization";
export async function directory(includeTeam = true, skipStructure = false) {
  const db = await ensureDb();
  const today = getAttendanceDateString();
  const [company, units, workers] = await Promise.all([
    skipStructure
      ? { rows: [] }
      : db.execute(
          "SELECT key,value FROM app_settings WHERE key IN ('company_name','directory_revision')",
        ),
    skipStructure
      ? { rows: [] }
      : db.execute(
          `SELECT o.id,o.name,o.kind,o.description,o.code,coalesce(o.parent_id,'') AS parent FROM organization_units o ORDER BY lower(o.name)`,
        ),
    db.execute(
      `SELECT u.id,u.full_name AS name,u.employee_code AS code,u.role_code AS role,
coalesce(l.teams,'') AS led_teams,
coalesce(e.unit_id,'') AS unit,coalesce(e.position_id,'') AS position,coalesce(m.coordinator_id,'') AS direct,
${
  includeTeam
    ? `coalesce(r.name,'') AS access, CASE WHEN a.check_in_at IS NOT NULL THEN 'Hadir'
WHEN EXISTS(SELECT 1 FROM staff_requests r WHERE r.user_id=u.id AND r.status='Disetujui' AND r.kind IN ('Izin','Cuti') AND ? BETWEEN r.first_day AND r.last_day) THEN 'Izin / Cuti' ELSE 'Belum absen' END`
    : "''"
} AS attendance
FROM users u LEFT JOIN (SELECT coordinator_id,string_agg(team_id,',') AS teams FROM team_coordinators GROUP BY coordinator_id) l ON l.coordinator_id=u.id LEFT JOIN employee_organization e ON e.user_id=u.id LEFT JOIN team_members m ON m.member_id=u.id
${
  includeTeam
    ? `LEFT JOIN attendance_logs a ON a.user_id=u.id AND a.attendance_date=?
LEFT JOIN employee_mobile_roles er ON er.user_id=u.id LEFT JOIN mobile_roles r ON r.id=er.primary_role_id AND r.archived=0`
    : ""
}
WHERE u.role_code IN ('fld_member','fld_coord','fld_office') AND u.deleted_at IS NULL AND u.is_active=1 ORDER BY lower(u.full_name)`,
      includeTeam ? [today, today] : [],
    ),
  ]);
  return {
    company: String(
      company.rows.find((r) => r.key === "company_name")?.value ?? "",
    ),
    version: String(
      company.rows.find((r) => r.key === "directory_revision")?.value ?? "0",
    ),
    units: units.rows as Omit<Unit, "lead">[],
    workers: workers.rows as (Worker & { led_teams: string })[],
  };
}
