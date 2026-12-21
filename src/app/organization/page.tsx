import { AdminShell } from "@/components/AdminShell";
import { requireAdminPageSession } from "@/lib/session";
import { ensureDb } from "@/lib/db";
import { MOBILE_WORKER_ROLES } from "@/lib/auth";
import { Organization, type UnitKind } from "./organization";

export default async function Page() {
  const user = await requireAdminPageSession();
  const db = await ensureDb();
  const [units, workers] = await Promise.all([
    db.execute("SELECT id,name,kind,parent_id FROM organization_units ORDER BY name COLLATE NOCASE"),
    db.execute({
      sql: `SELECT u.id,u.full_name,u.employee_code,o.unit_id,o.position_id
        FROM users u LEFT JOIN employee_organization o ON o.user_id=u.id
        WHERE u.deleted_at IS NULL AND u.is_active=1 AND u.role_code IN (${MOBILE_WORKER_ROLES.map(()=>"?")})
        ORDER BY u.full_name COLLATE NOCASE`,
      args: MOBILE_WORKER_ROLES,
    }),
  ]);
  return <AdminShell user={user}>
    <Organization units={units.rows.map(u=>({
      id:String(u.id), name:String(u.name), kind:String(u.kind) as UnitKind, parent:String(u.parent_id??""),
    }))} workers={workers.rows.map(w=>({
      id:String(w.id), label:String(w.full_name)+" · "+String(w.employee_code),
      unit:String(w.unit_id??""), position:String(w.position_id??""),
    }))}/>
  </AdminShell>;
}
