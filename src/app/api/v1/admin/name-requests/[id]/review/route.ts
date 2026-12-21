import { getFeatures } from "@/lib/features";
import { NextRequest, NextResponse } from "next/server";
import crypto from "crypto";
import { ensureDb } from "@/lib/db";
import { requireRole, WEB_ADMIN_ROLES } from "@/lib/auth";

export async function POST(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const auth = await requireRole(req, WEB_ADMIN_ROLES);
  if ("error" in auth) return auth.error;
  if (!(await getFeatures()).nameRequests) return NextResponse.json({ error: "Fitur dinonaktifkan oleh admin." }, { status: 403 });

  const { id } = await context.params;
  try {
    const body = (await req.json()) as {
      action?: "APPROVE" | "REJECT";
      admin_note?: string;
    };

    const action = body.action;
    const adminNote = (body.admin_note || "").trim();

    if (action !== "APPROVE" && action !== "REJECT") {
      return NextResponse.json(
        { error: "Aksi tidak valid (gunakan APPROVE atau REJECT)." },
        { status: 400 }
      );
    }

    const db = await ensureDb();
    const res = await db.execute({
      sql: `SELECT id, user_id, old_name, requested_name, status
            FROM name_change_requests WHERE id = ? LIMIT 1`,
      args: [id],
    });

    const row = res.rows[0];
    if (!row) {
      return NextResponse.json(
        { error: "Pengajuan tidak ditemukan." },
        { status: 404 }
      );
    }

    if (String(row.status) !== "PENDING") {
      return NextResponse.json(
        { error: "Pengajuan ini sudah diproses sebelumnya." },
        { status: 409 }
      );
    }

    const userId = String(row.user_id);
    const requestedName = String(row.requested_name);
    const notifId = crypto.randomUUID();

    if (action === "APPROVE") {
      await db.batch(
        [
          {
            sql: `UPDATE users SET full_name = ? WHERE id = ?`,
            args: [requestedName, userId],
          },
          {
            sql: `UPDATE name_change_requests
                  SET status = 'APPROVED', admin_note = ?, reviewed_by = ?, reviewed_at = datetime('now')
                  WHERE id = ?`,
            args: [adminNote || null, auth.user.employee_code, id],
          },
          {
            sql: `INSERT INTO notifications (id, title, message, category, target_type, created_by)
                  VALUES (?, ?, ?, 'NAME_CHANGE', 'SELECTED', ?)`,
            args: [
              notifId,
              "Pengajuan Perubahan Nama Disetujui",
              `Nama Anda telah disetujui dan diubah menjadi "${requestedName}".`,
              auth.user.employee_code,
            ],
          },
          {
            sql: `INSERT INTO notification_targets (notification_id, user_id) VALUES (?, ?)`,
            args: [notifId, userId],
          },
        ],
        "write"
      );

      return NextResponse.json({
        ok: true,
        message: `Nama disetujui dan diperbarui menjadi "${requestedName}".`,
      });
    } else {
      const noteText = adminNote ? ` Alasan: ${adminNote}` : "";
      await db.batch(
        [
          {
            sql: `UPDATE name_change_requests
                  SET status = 'REJECTED', admin_note = ?, reviewed_by = ?, reviewed_at = datetime('now')
                  WHERE id = ?`,
            args: [adminNote || null, auth.user.employee_code, id],
          },
          {
            sql: `INSERT INTO notifications (id, title, message, category, target_type, created_by)
                  VALUES (?, ?, ?, 'NAME_CHANGE', 'SELECTED', ?)`,
            args: [
              notifId,
              "Pengajuan Perubahan Nama Ditolak",
              `Pengajuan perubahan nama ke "${requestedName}" ditolak.${noteText}`,
              auth.user.employee_code,
            ],
          },
          {
            sql: `INSERT INTO notification_targets (notification_id, user_id) VALUES (?, ?)`,
            args: [notifId, userId],
          },
        ],
        "write"
      );

      return NextResponse.json({
        ok: true,
        message: "Pengajuan perubahan nama ditolak dan notifikasi dikirim.",
      });
    }
  } catch (error) {
    console.error("Review name request error:", error);
    return NextResponse.json(
      { error: "Gagal memproses pengajuan nama." },
      { status: 500 }
    );
  }
}
