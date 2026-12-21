import { ensureDb } from "@/lib/db";
import { getAttendanceDateString } from "@/lib/time";
import { AdminShell } from "@/components/AdminShell";
import { UsersClient } from "@/components/UsersClient";
import { requireAdminPageSession } from "@/lib/session";

export const dynamic = "force-dynamic";

export default async function UsersPage() {
  const user = await requireAdminPageSession();

  const roles = await (await ensureDb()).execute("SELECT id,name FROM mobile_roles WHERE archived=0 ORDER BY name COLLATE NOCASE");

  return (
    <AdminShell user={user}>
      <UsersClient today={getAttendanceDateString()} currentUserRole={user.role_code}
        mobileRoles={roles.rows.map(role=>({id:String(role.id),name:String(role.name)}))} />
    </AdminShell>
  );
}
