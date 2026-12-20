import { NextRequest, NextResponse } from "next/server";
import { requireRole } from "@/lib/auth";
import { ensureDb } from "@/lib/db";
import { isStorageProvider, storageStatus, testStorage } from "@/lib/storage";
import { getR2Credentials } from "@/lib/storage";
import { encryptR2Credentials, validateR2Credentials } from "@/lib/r2-credentials";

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

export async function PATCH(req: NextRequest) {
  const auth = await requireRole(req, ["sys_custodian"]);
  if ("error" in auth) return auth.error;
  const body = await req.json().catch(() => ({}));
  try {
    const previous = await getR2Credentials();
    const config = validateR2Credentials({
      endpoint: String(body.endpoint || ""),
      bucket: String(body.bucket || ""),
      region: "auto",
      accessKeyId: String(body.accessKeyId || previous?.accessKeyId || ""),
      secretAccessKey: String(body.secretAccessKey || previous?.secretAccessKey || ""),
    });
    const db = await ensureDb();
    if (previous && (previous.endpoint !== config.endpoint || previous.bucket !== config.bucket)) {
      const references = await db.execute(`
        SELECT 1 FROM attendance_logs WHERE check_in_tg_file_id LIKE 'r2:%' OR check_out_tg_file_id LIKE 'r2:%'
        UNION SELECT 1 FROM deleted_attendance_logs WHERE check_in_tg_file_id LIKE 'r2:%' OR check_out_tg_file_id LIKE 'r2:%'
        UNION SELECT 1 FROM app_settings WHERE key = 'logo_ref' AND value LIKE 'r2:%' LIMIT 1
      `);
      if (references.rows.length) throw new Error("Endpoint atau bucket R2 tidak dapat diganti selama foto lama masih menggunakannya.");
    }
    const encrypted = encryptR2Credentials(config);
    await testStorage("r2", config);
    await db.execute({
      sql: `INSERT INTO app_settings (key, value, updated_by, updated_at) VALUES ('r2_credentials', ?, ?, datetime('now'))
            ON CONFLICT(key) DO UPDATE SET value = excluded.value, updated_by = excluded.updated_by, updated_at = excluded.updated_at`,
      args: [encrypted, auth.user.employee_code],
    });
    return NextResponse.json({ ...(await storageStatus()), message: "Koneksi R2 berhasil diuji dan disimpan." });
  } catch (error) {
    const message = error instanceof Error && (/^Endpoint R2|^Nama bucket R2|^Region R2|^Access Key ID|^STORAGE_ENCRYPTION_KEY|^Endpoint atau bucket R2/.test(error.message))
      ? error.message : "Koneksi R2 gagal. Periksa endpoint, bucket, dan kunci akses.";
    return NextResponse.json({ error: message }, { status: 400 });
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
