import { AdminShell } from "@/components/AdminShell";
import { requireAdminPageSession } from "@/lib/session";
import { Directory } from "../organization/Directory";
export default async function Page({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | undefined>>;
}) {
  const user = await requireAdminPageSession({ directory: true });
  const params = await searchParams;
  return (
    <AdminShell user={user}>
      <Directory
        key={JSON.stringify([
          user.cacheScope,
          user.directoryRevision,
          params.create,
          params.place,
        ])}
        scope={user.cacheScope!}
        version={user.directoryRevision!}
        area="organization"
        params={params}
        enabled={user.features.team}
      />
    </AdminShell>
  );
}
