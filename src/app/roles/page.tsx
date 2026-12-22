import { AdminShell } from "@/components/AdminShell";
import { requireAdminPageSession } from "@/lib/session";
import { ensureDb } from "@/lib/db";
import { MOBILE_WORKER_ROLES } from "@/lib/auth";
import type { TeamScope } from "@/lib/mobile-role-options";
import { Roles } from "./roles";

export default async function Page() {
  const user = await requireAdminPageSession();
  const db = await ensureDb();
  const [roles, staff, overrides, policies, audit] = await Promise.all([
    db.execute("SELECT id,name,permissions,team_scope FROM mobile_roles WHERE archived=0 ORDER BY name COLLATE NOCASE"),
    db.execute({
      sql: `SELECT u.id,u.full_name,u.employee_code,a.primary_role_id,a.additional_role_ids
        FROM users u LEFT JOIN employee_mobile_roles a ON a.user_id=u.id
        WHERE u.is_active=1 AND u.deleted_at IS NULL AND u.role_code IN (${MOBILE_WORKER_ROLES.map(()=>"?")})
        ORDER BY u.full_name COLLATE NOCASE`,
      args:MOBILE_WORKER_ROLES,
    }),
    db.execute({sql:"SELECT user_id,permission,allowed,expires_at,reason FROM mobile_permission_overrides WHERE expires_at IS NULL OR expires_at>? ORDER BY permission",args:[new Date().toISOString()]}),
    db.execute("SELECT target_type,target_id,radius,offline_hours FROM mobile_attendance_policy"),
    db.execute("SELECT id,actor,action,target,details,created_at FROM mobile_access_audit ORDER BY created_at DESC LIMIT 30"),
  ]);
  const policy = (type:string,id:unknown) => {
    const row = policies.rows.find(item=>item.target_type===type&&item.target_id===id);
    return {radius:row?.radius==null?null:Number(row.radius),hours:row?.offline_hours==null?null:Number(row.offline_hours)};
  };
  return <AdminShell user={user}>
    <Roles audit={audit.rows.map(row=>({
      id:String(row.id), actor:String(row.actor), action:String(row.action), target:String(row.target),
      details:String(row.details), date:String(row.created_at),
    }))} roles={roles.rows.map(row=>({
      id:String(row.id), name:String(row.name), teamScope:String(row.team_scope) as TeamScope, policy:policy("role",row.id), permissions:JSON.parse(String(row.permissions)),
    }))} workers={staff.rows.map(row=>({
      id:String(row.id), label:String(row.full_name)+" · "+String(row.employee_code),
      policy:policy("account",row.id), primary:String(row.primary_role_id??""), additional:JSON.parse(String(row.additional_role_ids??"[]")),
      overrides:overrides.rows.filter(o=>o.user_id===row.id).map(o=>({permission:String(o.permission),
        allowed:Number(o.allowed)===1,expiry:o.expires_at?String(o.expires_at):null,reason:String(o.reason)})),
    }))}/>
  </AdminShell>;
}
