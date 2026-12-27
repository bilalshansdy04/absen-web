import { ensureDb } from "./db";
import { personalPermissions, mobilePermissions, type MobilePermission, teamScopes, type TeamScope } from "./mobile-role-options";

export async function assignedMobilePermissions(userId: string) {
  const db = await ensureDb();
  const {rows} = await db.execute({
    sql: `SELECT r.permissions FROM employee_mobile_roles a
      LEFT JOIN mobile_roles r ON r.archived=0 AND
        (r.id=a.primary_role_id OR r.id IN (SELECT value FROM jsonb_array_elements_text(a.additional_role_ids::jsonb)))
      WHERE a.user_id=? AND EXISTS(SELECT 1 FROM users u WHERE u.id=a.user_id AND u.role_code IN ('fld_member','fld_coord','fld_office'))`,
    args: [userId],
  });
  const overrides = await db.execute({
    sql: `SELECT permission,allowed FROM mobile_permission_overrides
          WHERE user_id=? AND (expires_at IS NULL OR expires_at>?)
          AND EXISTS(SELECT 1 FROM users u WHERE u.id=mobile_permission_overrides.user_id
            AND u.role_code IN ('fld_member','fld_coord','fld_office'))`,
    args: [userId,new Date().toISOString()],
  });
  if (!rows.length && !overrides.rows.length) return null;
  const allowed = new Set<MobilePermission>(rows.length?[]:personalPermissions);
  if (!rows.length && (await db.execute({
    sql:"SELECT 1 FROM users WHERE id=? AND role_code='fld_coord'",args:[userId],
  })).rows.length) allowed.add("teamView");
  for (const row of rows) {
    if (typeof row.permissions !== "string") continue;
    const permissions: unknown = JSON.parse(row.permissions);
    if (!Array.isArray(permissions)) continue;
    for (const key of mobilePermissions) {
      if (permissions.includes(key)) allowed.add(key);
    }
  }
  for (const key of mobilePermissions) {
    const override = overrides.rows.find(row=>row.permission===key);
    if (!override) continue;
    if (Number(override.allowed)===1) allowed.add(key);
    else allowed.delete(key);
  }
  return allowed;
}

export async function attendancePolicyOverrides(userId: string) {
  const db = await ensureDb();
  const {rows} = await db.execute({
    sql: `SELECT p.target_type,p.radius,p.offline_hours FROM users u
      LEFT JOIN employee_mobile_roles a ON a.user_id=u.id
      JOIN mobile_attendance_policy p
        ON (p.target_type='role' AND p.target_id=a.primary_role_id)
          OR (p.target_type='account' AND p.target_id=u.id)
      WHERE u.id=? AND u.role_code IN ('fld_member','fld_coord','fld_office')
      ORDER BY CASE p.target_type WHEN 'account' THEN 0 ELSE 1 END`,
    args: [userId],
  });
  return {
    radius: rows.find(row=>row.radius!==null)?.radius as number | undefined,
    offlineHours: rows.find(row=>row.offline_hours!==null)?.offline_hours as number | undefined,
  };
}

export async function monitoringScope(userId:string, legacyCoordinator:boolean, permission:"webView"|"teamView"="teamView"):Promise<TeamScope|"legacy"|null> {
  const allowed = await assignedMobilePermissions(userId);
  if (!allowed) return permission==="teamView" && legacyCoordinator ? "legacy" : null;
  if (!allowed.has(permission)) return null;
  const db = await ensureDb();
  const {rows} = await db.execute({
    sql:`SELECT r.team_scope FROM employee_mobile_roles a
      JOIN mobile_roles r ON r.archived=0 AND
        (r.id=a.primary_role_id OR r.id IN (SELECT value FROM jsonb_array_elements_text(a.additional_role_ids::jsonb)))
      WHERE a.user_id=? AND ? IN (SELECT value FROM jsonb_array_elements_text(r.permissions::jsonb))`,
    args:[userId,permission],
  });
  return [...teamScopes].reverse().find(scope=>rows.some(row=>row.team_scope===scope)) ?? (legacyCoordinator && permission==="teamView"?"legacy":"team");
}

export async function readPrimaryMobileRoleName(userId: string) {
  const db = await ensureDb();
  const {rows} = await db.execute({
    sql: `SELECT r.name FROM employee_mobile_roles a
          JOIN mobile_roles r ON r.id=a.primary_role_id AND r.archived=0
          WHERE a.user_id=?`,
    args: [userId],
  });
  return typeof rows[0]?.name === "string" ? rows[0].name : null;
}
