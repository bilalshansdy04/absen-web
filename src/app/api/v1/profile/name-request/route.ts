import { getFeatures } from "@/lib/features";
import { NextRequest, NextResponse } from "next/server";
import crypto from "crypto";
import { ensureDb } from "@/lib/db";
import { ALL_ROLE_CODES, requireRole } from "@/lib/auth";

export async function GET(req: NextRequest) {
  const auth = await requireRole(req, ALL_ROLE_CODES);
  if ("error" in auth) return auth.error;
  if (!(await getFeatures(auth.user.id)).nameRequests) return NextResponse.json({ error: "Fitur dinonaktifkan oleh admin." }, { status: 403 });

  const db = await ensureDb();
  const res = await db.execute({
    sql: `SELECT id, old_name, requested_name, reason, status, admin_note, reviewed_by, reviewed_at, created_at
          FROM name_change_requests
          WHERE user_id = ?
          ORDER BY created_at DESC
          LIMIT 5`,
    args: [auth.user.id],
  });

  const requests = res.rows.map((r) => ({
    id: String(r.id),
    old_name: String(r.old_name),
    requested_name: String(r.requested_name),
    reason: r.reason ? String(r.reason) : null,
    status: String(r.status),
    admin_note: r.admin_note ? String(r.admin_note) : null,
    reviewed_by: r.reviewed_by ? String(r.reviewed_by) : null,
    reviewed_at: r.reviewed_at ? String(r.reviewed_at) : null,
    created_at: String(r.created_at),
  }));

  return NextResponse.json({ requests });
}

export async function POST(req: NextRequest) {
  const auth = await requireRole(req, ALL_ROLE_CODES);
  if ("error" in auth) return auth.error;
  if (!(await getFeatures(auth.user.id)).nameRequests) return NextResponse.json({ error: "Fitur dinonaktifkan oleh admin." }, { status: 403 });

  try {
    const body = (await req.json()) as {
      requested_name?: string;
      reason?: string;
    };

    const requestedName = (body.requested_name || "").trim();
    const reason = (body.reason || "").trim();

    if (requestedName.length < 2) {
      return NextResponse.json(
        { error: "Nama baru minimal 2 karakter." },
        { status: 400 }
      );
    }

    if (requestedName.toLowerCase() === auth.user.full_name.toLowerCase()) {
      return NextResponse.json(
        { error: "Nama baru tidak boleh sama dengan nama saat ini." },
        { status: 400 }
      );
    }

    const db = await ensureDb();
    const pending = await db.execute({
      sql: `SELECT id FROM name_change_requests WHERE user_id = ? AND status = 'PENDING' LIMIT 1`,
      args: [auth.user.id],
    });

    if (pending.rows.length > 0) {
      return NextResponse.json(
        {
          error:
            "Anda masih memiliki pengajuan perubahan nama yang menunggu persetujuan admin.",
        },
        { status: 409 }
      );
    }

    const id = crypto.randomUUID();
    await db.execute({
      sql: `INSERT INTO name_change_requests (id, user_id, old_name, requested_name, reason, status)
            VALUES (?, ?, ?, ?, ?, 'PENDING')`,
      args: [id, auth.user.id, auth.user.full_name, requestedName, reason || null],
    });

    return NextResponse.json(
      {
        ok: true,
        id,
        message: "Pengajuan perubahan nama berhasil dikirim ke admin.",
      },
      { status: 201 }
    );
  } catch (error) {
    console.error("Create name request error:", error);
    return NextResponse.json(
      { error: "Gagal mengirim pengajuan perubahan nama." },
      { status: 500 }
    );
  }
}
