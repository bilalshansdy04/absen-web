import { NextRequest, NextResponse } from "next/server";
import { requireRole } from "@/lib/auth";
import { ensureDb } from "@/lib/db";
import { isStorageProvider, storageStatus, testStorage } from "@/lib/storage";

export async function GET(req: NextRequest) {
  const auth = await requireRole(req, ["sys_custodian"]);
  if ("error" in auth) return auth.error;
  return NextResponse.json(await storageStatus());
}

export async function POST(req: NextRequest) {
  const auth = await requireRole(req, ["sys_custodian"]);
  if ("error" in auth) return auth.error;
  const body = await req.json().catch(() => ({}));
  if (!isStorageProvider(body.provider)) return NextResponse.json({ error: "Penyedia tidak valid." }, { status: 400 });
  try {
    await testStorage(body.provider);
    return NextResponse.json({ ok: true, message: "Uji penyimpanan berhasil." });
  } catch (error) {
    return NextResponse.json({ error: error instanceof Error ? error.message : "Uji penyimpanan gagal." }, { status: 400 });
  }
}

export async function PUT(req: NextRequest) {
  const auth = await requireRole(req, ["sys_custodian"]);
  if ("error" in auth) return auth.error;
  const body = await req.json().catch(() => ({}));
  if (!isStorageProvider(body.provider)) return NextResponse.json({ error: "Penyedia tidak valid." }, { status: 400 });
  try {
    await testStorage(body.provider);
    const db = await ensureDb();
    await db.execute({
      sql: `INSERT INTO app_settings (key, value, updated_by, updated_at) VALUES ('storage_provider', ?, ?, datetime('now'))
            ON CONFLICT(key) DO UPDATE SET value = excluded.value, updated_by = excluded.updated_by, updated_at = excluded.updated_at`,
      args: [body.provider, auth.user.employee_code],
    });
    return NextResponse.json({ ok: true, message: "Penyimpanan aktif diperbarui." });
  } catch (error) {
    return NextResponse.json({ error: error instanceof Error ? error.message : "Gagal mengganti penyimpanan." }, { status: 400 });
  }
}
