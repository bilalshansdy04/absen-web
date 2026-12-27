import { AdminShell } from "@/components/AdminShell";
import { requireAdminPageSession } from "@/lib/session";
import { directory } from "@/lib/organization-data";
import { Workspace } from "../organization/organization";
export default async function Page({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | undefined>>;
}) {
  const user = await requireAdminPageSession();
  const params = await searchParams;
  return (
    <AdminShell user={user}>
      <Workspace
        key={params.create || params.place}
        area="organization"
        params={params}
        enabled={user.features.team}
        {...await directory(false)}
      />
    </AdminShell>
  );
}
