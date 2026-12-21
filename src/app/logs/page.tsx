import { dayValid } from "@/lib/work";
import { AdminShell } from "@/components/AdminShell";
import { LogsClient } from "@/components/LogsClient";
import { requireAdminPageSession } from "@/lib/session";
import { getAttendanceDateString } from "@/lib/time";

export const dynamic = "force-dynamic";

export default async function LogsPage({searchParams}:{searchParams:Promise<{start_date?:string;end_date?:string}>}) {
  const user = await requireAdminPageSession();
  const today = getAttendanceDateString();

  const {start_date, end_date} = await searchParams;
  return (
    <AdminShell user={user}>
      <LogsClient defaultDate={today} initialStart={dayValid(start_date || "") ? start_date : today} initialEnd={dayValid(end_date || "") ? end_date : today} userRole={user.role_code} />
    </AdminShell>
  );
}
