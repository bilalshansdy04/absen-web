import { NextRequest, NextResponse } from "next/server";
import { requireRole, WEB_ADMIN_ROLES } from "@/lib/auth";
import { readFile } from "@/lib/storage";
import { ensureDb } from "@/lib/db";

export async function GET(
  req: NextRequest,
  context: { params: Promise<{ fileId: string }> }
) {
  const auth = await requireRole(req, WEB_ADMIN_ROLES);
  if ("error" in auth) return auth.error;

  const { fileId } = await context.params;
  if (!fileId) {
    return NextResponse.json({ error: "fileId wajib diisi." }, { status: 400 });
  }

  try {
    const db = await ensureDb();
    const found = await db.execute({
      sql: `SELECT id FROM attendance_logs WHERE check_in_tg_file_id = ? OR check_out_tg_file_id = ?
            UNION ALL SELECT id FROM attendance_sync WHERE photo = ?
            UNION ALL SELECT id FROM deleted_attendance_logs WHERE check_in_tg_file_id = ? OR check_out_tg_file_id = ? LIMIT 1`,
      args: [fileId, fileId, fileId, fileId, fileId],
    });
    if (found.rows.length === 0) return NextResponse.json({ error: "Foto tidak ditemukan." }, { status: 404 });
    const { buffer, contentType } = await readFile(fileId);
    return new NextResponse(buffer, {
      status: 200,
      headers: {
        "Content-Type": contentType,
        "Cache-Control": "private, max-age=86400",
      },
    });
  } catch (error) {
    const message =
      error instanceof Error ? error.message : "Gagal memuat foto.";
    return NextResponse.json({ error: message }, { status: 404 });
  }
}
