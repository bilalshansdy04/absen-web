import { NextResponse } from "next/server";
import { ensureDb } from "@/lib/db";
import { readFile } from "@/lib/storage";

export async function GET() {
  const db = await ensureDb();
  const result = await db.execute("SELECT value FROM app_settings WHERE key = 'logo_ref' LIMIT 1");
  const reference = result.rows[0]?.value;
  if (!reference) return NextResponse.json({ error: "Logo belum diatur." }, { status: 404 });
  try {
    const file = await readFile(String(reference));
    return new NextResponse(file.buffer, { headers: { "Content-Type": file.contentType, "Cache-Control": "public, max-age=300" } });
  } catch {
    return NextResponse.json({ error: "Logo tidak tersedia." }, { status: 404 });
  }
}
