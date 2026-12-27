import { NextRequest, NextResponse } from "next/server";
import { requireRole, WEB_ADMIN_ROLES } from "@/lib/auth";
import { ensureDb } from "@/lib/db";
import { getFeatures } from "@/lib/features";

export async function PUT(req: NextRequest) {
  const auth = await requireRole(req, WEB_ADMIN_ROLES);
  if ("error" in auth) return auth.error;
  if (!(await getFeatures()).team) {
    return NextResponse.json({ error: "Fitur tim nonaktif." }, { status: 403 });
  }
  const { member, coordinator, previous } = await req.json().catch(() => null) ?? {};
  if (!member || typeof member !== "string" || typeof coordinator !== "string" || typeof previous !== "string") {
    return NextResponse.json({ error: "Periksa pilihan anggota dan koordinator." }, { status: 400 });
  }
  const db = await ensureDb();
  const result = await db.execute(coordinator ? {
    sql: `INSERT INTO team_members(member_id, coordinator_id)
      SELECT m.id, c.id FROM users m JOIN users c ON c.id=?
      WHERE m.id=? AND m.role_code='fld_member' AND c.role_code='fld_coord'
        AND NOT EXISTS (SELECT 1 FROM employee_organization e JOIN organization_units o ON o.id=e.unit_id WHERE e.user_id=m.id AND o.kind='team') AND m.is_active=1 AND c.is_active=1 AND m.deleted_at IS NULL AND c.deleted_at IS NULL
        AND COALESCE((SELECT coordinator_id FROM team_members WHERE member_id=m.id),'')=?
      ON CONFLICT(member_id) DO UPDATE SET coordinator_id=excluded.coordinator_id`,
    args: [coordinator, member, previous],
  } : {
    sql: "DELETE FROM team_members WHERE member_id=? AND coordinator_id=?",
    args: [member, previous],
  });
  if (!result.rowsAffected) {
    return NextResponse.json({ error: "Akun tidak tersedia atau tim berubah. Muat ulang halaman." }, { status: 409 });
  }
  return NextResponse.json({ ok: true });
}
