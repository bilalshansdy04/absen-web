import { getFeatures } from "@/lib/features";
import { NextRequest, NextResponse } from "next/server";
import { ensureDb } from "@/lib/db";
import { ALL_ROLE_CODES, requireRole } from "@/lib/auth";

export async function POST(req: NextRequest) {
  const auth = await requireRole(req, ALL_ROLE_CODES);
  if ("error" in auth) return auth.error;
  if (!(await getFeatures(auth.user.id)).notifications) return NextResponse.json({ error: "Fitur dinonaktifkan oleh admin." }, { status: 403 });

  const db = await ensureDb();
  await db.execute({
    sql: `INSERT OR IGNORE INTO notification_reads (notification_id, user_id)
          SELECT n.id, ?
          FROM notifications n
          WHERE n.target_type = 'ALL'
             OR EXISTS (
               SELECT 1 FROM notification_targets nt
               WHERE nt.notification_id = n.id AND nt.user_id = ?
             )`,
    args: [auth.user.id, auth.user.id],
  });

  return NextResponse.json({ ok: true });
}
