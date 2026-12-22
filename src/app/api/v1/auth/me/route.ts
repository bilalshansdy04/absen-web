import { NextRequest, NextResponse } from "next/server";
import { ensureDb } from "@/lib/db";
import { accountRoleLabel, getAuthUser } from "@/lib/auth";
import { readPrimaryMobileRoleName } from "@/lib/mobile-roles";
import { getWibIsoString } from "@/lib/time";

export async function GET(req: NextRequest) {
  const user = await getAuthUser(req);
  if (!user) {
    return NextResponse.json({ error: "Tidak terautentikasi." }, { status: 401 });
  }

  const db = await ensureDb();
  const unreadRes = await db.execute({
    sql: `SELECT COUNT(*) as cnt
          FROM notifications n
          WHERE (
            n.target_type = 'ALL'
            OR EXISTS (
              SELECT 1 FROM notification_targets nt
              WHERE nt.notification_id = n.id AND nt.user_id = ?
            )
          )
          AND NOT EXISTS (
            SELECT 1 FROM notification_reads nr
            WHERE nr.notification_id = n.id AND nr.user_id = ?
          )`,
    args: [user.id, user.id],
  });

  return NextResponse.json({
    user: {
      ...user,
      role_label: accountRoleLabel(user.role_code, await readPrimaryMobileRoleName(user.id)),
    },
    unread_notifications_count: Number(unreadRes.rows[0]?.cnt ?? 0),
    server_time_wib: getWibIsoString(),
  });
}
