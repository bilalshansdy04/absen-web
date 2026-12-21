import { getFeatures } from "@/lib/features";
import { NextRequest, NextResponse } from "next/server";
import crypto from "crypto";
import { ensureDb } from "@/lib/db";
import { requireRole, WEB_ADMIN_ROLES } from "@/lib/auth";

export async function GET(req: NextRequest) {
  const auth = await requireRole(req, WEB_ADMIN_ROLES);
  if ("error" in auth) return auth.error;
  if (!(await getFeatures()).notifications) return NextResponse.json({ error: "Fitur dinonaktifkan oleh admin." }, { status: 403 });

  const db = await ensureDb();
  const res = await db.execute(
    `SELECT
       n.id, n.title, n.message, n.category, n.target_type, n.created_by, n.created_at,
       (SELECT COUNT(*) FROM notification_targets nt WHERE nt.notification_id = n.id) as target_count
     FROM notifications n
     ORDER BY n.created_at DESC
     LIMIT 50`
  );

  const notifications = res.rows.map((r) => ({
    id: String(r.id),
    title: String(r.title),
    message: String(r.message),
    category: String(r.category),
    target_type: String(r.target_type),
    target_count: Number(r.target_count ?? 0),
    created_by: String(r.created_by),
    created_at: String(r.created_at),
  }));

  return NextResponse.json({ notifications });
}

export async function POST(req: NextRequest) {
  const auth = await requireRole(req, WEB_ADMIN_ROLES);
  if ("error" in auth) return auth.error;
  if (!(await getFeatures()).notifications) return NextResponse.json({ error: "Fitur dinonaktifkan oleh admin." }, { status: 403 });

  try {
    const body = (await req.json()) as {
      title?: string;
      message?: string;
      category?: "INFO" | "REMINDER" | "IMPORTANT";
      target_type?: "ALL" | "SELECTED";
      user_ids?: string[];
    };

    const title = (body.title || "").trim();
    const message = (body.message || "").trim();
    const category = ["INFO", "REMINDER", "IMPORTANT"].includes(
      body.category || ""
    )
      ? body.category!
      : "INFO";
    const targetType = body.target_type === "SELECTED" ? "SELECTED" : "ALL";
    const userIds = Array.isArray(body.user_ids)
      ? Array.from(new Set(body.user_ids.map((s) => String(s).trim()).filter(Boolean)))
      : [];

    if (!title || !message) {
      return NextResponse.json(
        { error: "Judul dan isi pemberitahuan wajib diisi." },
        { status: 400 }
      );
    }

    if (targetType === "SELECTED" && userIds.length === 0) {
      return NextResponse.json(
        { error: "Pilih minimal 1 penerima untuk pemberitahuan khusus." },
        { status: 400 }
      );
    }

    const db = await ensureDb();
    const notifId = crypto.randomUUID();
    const statements: { sql: string; args: (string | number)[] }[] = [
      {
        sql: `INSERT INTO notifications (id, title, message, category, target_type, created_by)
              VALUES (?, ?, ?, ?, ?, ?)`,
        args: [notifId, title, message, category, targetType, auth.user.employee_code],
      },
    ];

    if (targetType === "SELECTED") {
      for (const uid of userIds) {
        statements.push({
          sql: `INSERT OR IGNORE INTO notification_targets (notification_id, user_id) VALUES (?, ?)`,
          args: [notifId, uid],
        });
      }
    }

    await db.batch(statements, "write");

    return NextResponse.json(
      {
        ok: true,
        id: notifId,
        message:
          targetType === "ALL"
            ? "Broadcast pemberitahuan berhasil dikirim ke semua pengguna."
            : `Pemberitahuan berhasil dikirim ke ${userIds.length} pengguna terpilih.`,
      },
      { status: 201 }
    );
  } catch (error) {
    console.error("Send notification error:", error);
    return NextResponse.json(
      { error: "Gagal mengirim pemberitahuan." },
      { status: 500 }
    );
  }
}
