import { ensureDb } from "./db";
import { getAttendanceDateString } from "./time";
import type { Unit, Worker } from "./organization";
export async function directory(includeTeam = true) {
  const db = await ensureDb();
  const today = getAttendanceDateString();
  const [company, units, workers] = await Promise.all([
    includeTeam
      ? { rows: [] }
      : db.execute("SELECT value FROM app_settings WHERE key='company_name'"),
    db.execute(
      `SELECT o.id,o.name,o.kind,o.description,o.code,coalesce(o.parent_id,'') AS parent, coalesce(t.coordinator_id,'') AS lead FROM organization_units o LEFT JOIN team_coordinators t ON t.team_id=o.id ORDER BY lower(o.name)`,
    ),
    db.execute(
      `SELECT u.id,u.full_name AS name,u.employee_code AS code,u.role_code AS role,
coalesce(e.unit_id,'') AS unit,coalesce(e.position_id,'') AS position,coalesce(m.coordinator_id,'') AS direct,
${
  includeTeam
    ? `coalesce(r.name,'') AS access, CASE WHEN a.check_in_at IS NOT NULL THEN 'Hadir'
WHEN EXISTS(SELECT 1 FROM staff_requests r WHERE r.user_id=u.id AND r.status='Disetujui' AND r.kind IN ('Izin','Cuti') AND ? BETWEEN r.first_day AND r.last_day) THEN 'Izin / Cuti' ELSE 'Belum absen' END`
    : "''"
} AS attendance
FROM users u LEFT JOIN employee_organization e ON e.user_id=u.id LEFT JOIN team_members m ON m.member_id=u.id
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
    company: String(company.rows[0]?.value ?? ""),
    units: units.rows as Unit[],
    workers: workers.rows as Worker[],
  };
}
