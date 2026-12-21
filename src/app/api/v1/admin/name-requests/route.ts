import { getFeatures } from "@/lib/features";
import { NextRequest, NextResponse } from "next/server";
import { ensureDb } from "@/lib/db";
import { requireRole, ROLE_LABELS, RoleCode, WEB_ADMIN_ROLES } from "@/lib/auth";

export async function GET(req: NextRequest) {
  const auth = await requireRole(req, WEB_ADMIN_ROLES);
  if ("error" in auth) return auth.error;
  if (!(await getFeatures()).nameRequests) return NextResponse.json({ error: "Fitur dinonaktifkan oleh admin." }, { status: 403 });

  const statusFilter = (
    req.nextUrl.searchParams.get("status") || "PENDING"
  ).toUpperCase();

  const db = await ensureDb();
  let sql = `SELECT
               r.id, r.user_id, r.old_name, r.requested_name, r.reason,
               r.status, r.admin_note, r.reviewed_by, r.reviewed_at, r.created_at,
               u.employee_code, u.role_code
             FROM name_change_requests r
             JOIN users u ON u.id = r.user_id`;
  const args: string[] = [];

  if (["PENDING", "APPROVED", "REJECTED"].includes(statusFilter)) {
    sql += ` WHERE r.status = ?`;
    args.push(statusFilter);
  }
  sql += ` ORDER BY r.created_at DESC LIMIT 100`;

  const res = await db.execute({ sql, args });
  const requests = res.rows.map((r) => {
    const roleCode = String(r.role_code) as RoleCode;
    return {
      id: String(r.id),
      user_id: String(r.user_id),
      employee_code: String(r.employee_code),
      role_label: ROLE_LABELS[roleCode],
      old_name: String(r.old_name),
      requested_name: String(r.requested_name),
      reason: r.reason ? String(r.reason) : null,
      status: String(r.status),
      admin_note: r.admin_note ? String(r.admin_note) : null,
      reviewed_by: r.reviewed_by ? String(r.reviewed_by) : null,
      reviewed_at: r.reviewed_at ? String(r.reviewed_at) : null,
      created_at: String(r.created_at),
    };
  });

  return NextResponse.json({ requests });
}
