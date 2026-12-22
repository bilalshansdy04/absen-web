import { NextRequest, NextResponse } from "next/server";
import { randomBytes } from "node:crypto";
import { ensureDb } from "@/lib/db";
import {
  hashPassword,
  MOBILE_WORKER_ROLES,
  requireRole,
  RoleCode,
  WEB_ADMIN_ROLES,
} from "@/lib/auth";

export async function POST(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const auth = await requireRole(req, WEB_ADMIN_ROLES);
  if ("error" in auth) return auth.error;

  const { id } = await context.params;
  const db = await ensureDb();

  const target = await db.execute({
    sql: `SELECT id, employee_code, role_code FROM users WHERE id = ? AND is_active=1 AND deleted_at IS NULL LIMIT 1`,
    args: [id],
  });

  const row = target.rows[0];
  if (!row) {
    return NextResponse.json(
      { error: "Pengguna tidak ditemukan." },
      { status: 404 }
    );
  }

  const targetRole = String(row.role_code) as RoleCode;
  if (
    auth.user.role_code === "web_admin" &&
    !MOBILE_WORKER_ROLES.includes(targetRole)
  ) {
    return NextResponse.json(
      {
        error:
          "Admin Web hanya dapat mereset kata sandi akun lapangan.",
      },
      { status: 403 }
    );
  }

  const employeeCode = String(row.employee_code);
  const defaultPassword = randomBytes(18).toString("base64url");
  const passwordHash = await hashPassword(defaultPassword);

  const updated = await db.execute({
    sql: `UPDATE users SET password_hash = ?, is_first_login = 1
          WHERE id = ? AND role_code = ? AND is_active=1 AND deleted_at IS NULL`,
    args: [passwordHash, id, targetRole],
  });
  if (!updated.rowsAffected) {
    return NextResponse.json({ error: "Status akun berubah. Muat ulang detail." }, { status: 409 });
  }

  return NextResponse.json({
    ok: true,
    default_password: defaultPassword,
    message: `Kata sandi ${employeeCode} direset.`,
  }, { headers: { "Cache-Control": "private, no-store" } });
}
