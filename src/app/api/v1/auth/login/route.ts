import { NextRequest, NextResponse } from "next/server";
import { getFeatures } from "@/lib/features";
import { ensureDb } from "@/lib/db";
import {
  AUTH_COOKIE_NAME,
  accountRoleLabel,
  RoleCode,
  signJwt,
  verifyPassword,
} from "@/lib/auth";

export async function POST(req: NextRequest) {
  try {
    const body = (await req.json()) as {
      employee_code?: string;
      identifier?: string;
      password?: string;
      client?: "web" | "mobile";
    };

    const input = body.identifier ?? body.employee_code;
    const identifier = typeof input === "string" ? input.trim() : "";
    const password = body.password || "";

    if (!identifier || !password) {
      return NextResponse.json(
        { error: "Username atau ID Karyawan dan kata sandi wajib diisi." },
        { status: 400 }
      );
    }

    const db = await ensureDb();
    const res = await db.execute({
      sql: `SELECT id, employee_code, username, full_name, password_hash, role_code, is_first_login, is_active, deleted_at,
            (SELECT r.name FROM employee_mobile_roles a JOIN mobile_roles r ON r.id=a.primary_role_id AND r.archived=0
             WHERE a.user_id=users.id) AS mobile_role_name
            FROM users WHERE UPPER(employee_code) = ? OR lower(username) = ? LIMIT 1`,
      args: [identifier.toUpperCase(), identifier.toLowerCase()],
    });

    const row = res.rows[0];
    if (!row || row.deleted_at) {
      return NextResponse.json(
        { error: "Identitas atau kata sandi salah." },
        { status: 401 }
      );
    }

    if (Number(row.is_active) !== 1) {
      return NextResponse.json(
        { error: "Akun Anda telah dinonaktifkan. Hubungi koordinator." },
        { status: 403 }
      );
    }

    const valid = await verifyPassword(password, String(row.password_hash));
    if (!valid) {
      return NextResponse.json(
        { error: "Identitas atau kata sandi salah." },
        { status: 401 }
      );
    }

    const roleCode = String(row.role_code) as RoleCode;
    if (
      body.client === "web" &&
      !["sys_custodian", "web_admin"].includes(roleCode) &&
      !(await getFeatures(String(row.id))).webView
    ) {
      return NextResponse.json(
        {
          error:
            "Akses pemantauan web belum aktif untuk akun ini. Hubungi admin.",
        },
        { status: 403 }
      );
    }

    const token = await signJwt({
      id: String(row.id),
      employee_code: String(row.employee_code),
      role_code: roleCode,
    });

    const userPayload = {
      id: String(row.id),
      employee_code: String(row.employee_code),
      username: row.username ? String(row.username) : null,
      full_name: String(row.full_name),
      role_code: roleCode,
      role_label: accountRoleLabel(roleCode, row.mobile_role_name ? String(row.mobile_role_name) : null),
      is_first_login: Number(row.is_first_login) === 1,
    };

    const response = NextResponse.json({
      token,
      user: userPayload,
    });

    response.cookies.set(AUTH_COOKIE_NAME, token, {
      httpOnly: true,
      sameSite: "lax",
      secure: process.env.NODE_ENV === "production",
      path: "/",
      maxAge: 60 * 60 * 24 * 7,
    });

    return response;
  } catch (error) {
    console.error("Login error:", error);
    return NextResponse.json(
      { error: "Terjadi kesalahan pada server saat masuk." },
      { status: 500 }
    );
  }
}
