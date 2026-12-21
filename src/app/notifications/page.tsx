import { redirect } from "next/navigation";
import { AdminShell } from "@/components/AdminShell";
import { NotificationsClient } from "@/components/NotificationsClient";
import { requireAdminPageSession } from "@/lib/session";

export const dynamic = "force-dynamic";

export default async function NotificationsPage() {
  const user = await requireAdminPageSession();
  if (!user.features.notifications) redirect("/dashboard");

  return (
    <AdminShell user={user}>
      <NotificationsClient />
    </AdminShell>
  );
}
