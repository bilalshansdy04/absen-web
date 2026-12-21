import { getFeatures } from "@/lib/features";
import { NextRequest, NextResponse } from "next/server";
import { ensureDb } from "@/lib/db";
import { ALL_ROLE_CODES, requireRole } from "@/lib/auth";

export async function GET(req: NextRequest) {
  const auth = await requireRole(req, ALL_ROLE_CODES);
  if ("error" in auth) return auth.error;
  if (!(await getFeatures(auth.user.id)).notifications) return NextResponse.json({ error: "Fitur dinonaktifkan oleh admin." }, { status: 403 });

  const db = await ensureDb();
  const res = await db.execute({
    sql: `SELECT
            n.id, n.title, n.message, n.category, n.target_type, n.created_by, n.created_at,
            CASE WHEN nr.notification_id IS NOT NULL THEN 1 ELSE 0 END as is_read
          FROM notifications n
          LEFT JOIN notification_reads nr
            ON nr.notification_id = n.id AND nr.user_id = ?
          WHERE n.target_type = 'ALL'
             OR EXISTS (
               SELECT 1 FROM notification_targets nt
               WHERE nt.notification_id = n.id AND nt.user_id = ?
             )
          ORDER BY n.created_at DESC
          LIMIT 50`,
    args: [auth.user.id, auth.user.id],
  });

  const notifications = res.rows.map((r) => ({
    id: String(r.id),
    title: String(r.title),
    message: String(r.message),
    category: String(r.category),
    target_type: String(r.target_type),
    created_by: String(r.created_by),
    created_at: String(r.created_at),
    is_read: Number(r.is_read) === 1,
  }));

  return NextResponse.json({ notifications });
}
