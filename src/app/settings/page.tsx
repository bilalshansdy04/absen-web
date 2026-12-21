import { readPolicy } from "@/lib/features";
import { AdminShell } from "@/components/AdminShell";
import { ConfigurationClient } from "@/components/ConfigurationClient";
import { requireAdminPageSession } from "@/lib/session";

export const dynamic = "force-dynamic";

export default async function SettingsPage() {
  const user = await requireAdminPageSession();
  const owner = user.role_code === "sys_custodian";
  const { policy, raw } = await readPolicy();

  return (
    <AdminShell user={user}>
      <ConfigurationClient owner={owner} initial={policy} version={raw ?? null} />
    </AdminShell>
  );
}
