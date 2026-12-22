import { NextRequest, NextResponse } from "next/server";
import crypto from "crypto";
import { ensureDb } from "@/lib/db";
import {
  ALL_ROLE_CODES,
  hashPassword,
  MOBILE_WORKER_ROLES,
  requireRole,
  accountRoleLabel,
  RoleCode,
  WEB_ADMIN_ROLES,
} from "@/lib/auth";
import { employeeId, isUniqueConflict, usernameCandidate, validUsername } from "@/lib/identity";

export async function GET(req: NextRequest) {
  const auth = await requireRole(req, WEB_ADMIN_ROLES);
  if ("error" in auth) return auth.error;

  const db = await ensureDb();
  const search = (req.nextUrl.searchParams.get("q") || "").trim().toLowerCase();
  const showDeleted =
    req.nextUrl.searchParams.get("deleted") === "true" &&
    auth.user.role_code === "sys_custodian";

  let sql = `SELECT id, employee_code, username, full_name, role_code, is_first_login, is_active, deleted_at, created_by, created_at,
             (SELECT r.name FROM employee_mobile_roles a JOIN mobile_roles r ON r.id=a.primary_role_id AND r.archived=0
              WHERE a.user_id=users.id) AS mobile_role_name
             FROM users
             WHERE ${
               showDeleted
                 ? "(deleted_at IS NOT NULL AND deleted_at != '')"
                 : "(deleted_at IS NULL OR deleted_at = '')"
             }`;
  const args: string[] = [];

  if (search) {
    sql += ` AND (LOWER(employee_code) LIKE ? OR LOWER(full_name) LIKE ? OR LOWER(username) LIKE ?)`;
    args.push(`%${search}%`, `%${search}%`, `%${search}%`);
  }
  const role = req.nextUrl.searchParams.get("role");
  if (role) { sql += " AND role_code = ?"; args.push(role); }
  const count = await db.execute({sql:"SELECT COUNT(*) AS total FROM ("+sql+")", args});
  const total = Number(count.rows[0].total);
  const limit = req.nextUrl.searchParams.has("page") ? 12 : 200;
  const pages = Math.max(1, Math.ceil(total / limit));
  const page = Math.min(pages, Math.max(1, parseInt(req.nextUrl.searchParams.get("page") || "1",10) || 1));
  sql += ` ORDER BY ${showDeleted ? "deleted_at" : "created_at"} DESC, id LIMIT ${limit} OFFSET ${(page-1)*limit}`;

  const res = await db.execute({ sql, args });
  const users = res.rows.map((r) => {
    const roleCode = String(r.role_code) as RoleCode;
    return {
      id: String(r.id),
      employee_code: String(r.employee_code),
      username: r.username ? String(r.username) : null,
      full_name: String(r.full_name),
      role_code: roleCode,
      account_type: accountRoleLabel(roleCode),
      primary_role: MOBILE_WORKER_ROLES.includes(roleCode) ? r.mobile_role_name ?? null : null,
      role_label: accountRoleLabel(roleCode, r.mobile_role_name ? String(r.mobile_role_name) : null),
      is_first_login: Number(r.is_first_login) === 1,
      is_active: Number(r.is_active) === 1,
      deleted_at: r.deleted_at ? String(r.deleted_at) : null,
      created_by: r.created_by ? String(r.created_by) : null,
      created_at: String(r.created_at),
    };
  });

  return NextResponse.json({ users, total, page, pages });
}

export async function POST(req: NextRequest) {
  const auth = await requireRole(req, WEB_ADMIN_ROLES);
  if ("error" in auth) return auth.error;

  try {
    const body = (await req.json()) as {
      username?: string;
      mobile_role_id?: string;
      full_name?: string;
      role_code?: RoleCode;
    };

    const requestedRole = body.role_code || "fld_member";
    const fullName = typeof body.full_name === "string" ? body.full_name.trim() : "";

    if (!ALL_ROLE_CODES.includes(requestedRole)) {
      return NextResponse.json(
        { error: "Role tidak valid." },
        { status: 400 }
      );
    }

    if (!fullName || fullName.length > 160) {
      return NextResponse.json(
        { error: "Nama Lengkap wajib diisi." },
        { status: 400 }
      );
    }

    // sys_custodian -> semua 5 role; web_admin -> hanya 3 role mobile worker
    if (
      auth.user.role_code === "web_admin" &&
      !MOBILE_WORKER_ROLES.includes(requestedRole)
    ) {
      return NextResponse.json(
        {
          error:
            "Admin Web hanya dapat membuat akun lapangan (Admin Kantor, Admin Operasional, Checker).",
        },
        { status: 403 }
      );
    }

    const requestedUsername = typeof body.username === "string" ? body.username.trim().toLowerCase() : "";
    if (requestedUsername && !validUsername(requestedUsername)) {
      return NextResponse.json({ error: "Username harus 6–16 huruf kecil dan angka, diawali huruf." }, { status: 400 });
    }

    const db = await ensureDb();
    const primary = typeof body.mobile_role_id==="string" ? body.mobile_role_id : "";
    if (primary && !MOBILE_WORKER_ROLES.includes(requestedRole)) {
      return NextResponse.json({error:"Role khusus hanya dapat ditetapkan ke akun karyawan."},{status:400});
    }
    const defaultPassword = crypto.randomBytes(18).toString("base64url");
    const passwordHash = await hashPassword(defaultPassword);
    const id = crypto.randomUUID();
    let employeeCode = "";
    let username = "";
    let saved = false;
    for (let attempt = 0; attempt < 30 && !saved; attempt++) {
      employeeCode = employeeId();
      username = requestedUsername || usernameCandidate(fullName);
      try {
        const insert = {
          sql: `INSERT INTO users (id, employee_code, username, full_name, password_hash, role_code, is_first_login, is_active, created_by)
                SELECT ?, ?, ?, ?, ?, ?, 1, 1, ?
                WHERE NOT EXISTS (SELECT 1 FROM users WHERE lower(employee_code) = ?)
                  AND (? = '' OR EXISTS (SELECT 1 FROM mobile_roles WHERE id=? AND archived=0))`,
          args: [id, employeeCode, username, fullName, passwordHash, requestedRole, auth.user.employee_code, username, primary, primary],
        };
        const result = primary ? (await db.batch([insert, {
          sql: `INSERT INTO employee_mobile_roles (user_id,primary_role_id)
                SELECT id,? FROM users WHERE id=?`,
          args: [primary,id],
        }],"write"))[0] : await db.execute(insert);
        saved = result.rowsAffected === 1;
      } catch (error) {
        if (!isUniqueConflict(error)) throw error;
      }
      if (!saved && primary && !(await db.execute({
        sql:"SELECT id FROM mobile_roles WHERE id=? AND archived=0",args:[primary],
      })).rows.length) {
        return NextResponse.json({error:"Role khusus sudah tidak tersedia."},{status:409});
      }
      if (!saved && requestedUsername && (await db.execute({
        sql: "SELECT 1 FROM users WHERE lower(username) = ? OR lower(employee_code) = ?",
        args: [username, username],
      })).rows.length) {
        return NextResponse.json({ error: "Username sudah digunakan. Pilih username lain." }, { status: 409 });
      }
    }
    if (!saved) throw new Error("Gagal menetapkan ID dan username unik.");

    return NextResponse.json(
      {
        ok: true,
        user: {
          id,
          employee_code: employeeCode,
          username,
          full_name: fullName,
          role_code: requestedRole,
          role_label: accountRoleLabel(requestedRole),
          is_first_login: true,
          is_active: true,
        },
        default_password: defaultPassword,
      },
      { status: 201, headers: { "Cache-Control": "private, no-store" } }
    );
  } catch (error) {
    console.error("Create user error:", error);
    return NextResponse.json(
      { error: "Gagal membuat akun baru." },
      { status: 500 }
    );
  }
}
