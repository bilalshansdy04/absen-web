import { redirect } from "next/navigation";
import { AdminShell } from "@/components/AdminShell";
import { requireAdminPageSession } from "@/lib/session";
import { ensureDb } from "@/lib/db";
import { Roster } from "./roster";

export default async function Page() {
  const user = await requireAdminPageSession();
  if (!user.features.team) redirect("/dashboard");
  const db = await ensureDb();
  const { rows } = await db.execute(`SELECT u.id, u.full_name, u.employee_code, u.role_code, t.coordinator_id
    FROM users u LEFT JOIN team_members t ON t.member_id=u.id
    WHERE u.role_code IN ('fld_member','fld_coord') AND u.is_active=1 AND u.deleted_at IS NULL
    ORDER BY u.full_name COLLATE NOCASE, u.employee_code`);
  const people = rows.map(r => ({
    id: String(r.id), name: String(r.full_name), code: String(r.employee_code),
    coordinator: String(r.coordinator_id ?? ""), lead: r.role_code === "fld_coord",
  }));
  return <AdminShell user={user}><Roster people={people} /></AdminShell>;
}
