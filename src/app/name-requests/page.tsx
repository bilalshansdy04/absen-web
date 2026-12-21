import { redirect } from "next/navigation";
import { AdminShell } from "@/components/AdminShell";
import { NameRequestsClient } from "@/components/NameRequestsClient";
import { requireAdminPageSession } from "@/lib/session";

export const dynamic = "force-dynamic";

export default async function NameRequestsPage() {
  const user = await requireAdminPageSession();
  if (!user.features.nameRequests) redirect("/dashboard");

  return (
    <AdminShell user={user}>
      <NameRequestsClient />
    </AdminShell>
  );
}
