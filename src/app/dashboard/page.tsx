import { AdminShell } from "@/components/AdminShell";
import { DashboardClient } from "@/components/DashboardClient";
import { requireAdminPageSession } from "@/lib/session";
import { overview } from "@/lib/dashboard";

export const dynamic = "force-dynamic";

export default async function DashboardPage({searchParams}: {searchParams:Promise<{team?:string}>}) {
  const user = await requireAdminPageSession();
  const data = await overview(user.features,(await searchParams).team ?? "");

  return (
    <AdminShell user={user}>
      <DashboardClient user={user} data={data} />
    </AdminShell>
  );
}
