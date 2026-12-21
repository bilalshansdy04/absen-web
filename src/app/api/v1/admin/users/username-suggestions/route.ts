import { NextRequest, NextResponse } from "next/server";
import { requireRole, WEB_ADMIN_ROLES } from "@/lib/auth";
import { ensureDb } from "@/lib/db";
import { suggestUsernames } from "@/lib/identity";

export async function GET(req: NextRequest) {
  const auth = await requireRole(req, WEB_ADMIN_ROLES);
  if ("error" in auth) return auth.error;
  const name = req.nextUrl.searchParams.get("name")?.trim() ?? "";
  if (!name || name.length > 160) {
    return NextResponse.json({ error: "Isi nama lengkap hingga 160 karakter." }, { status: 400 });
  }
  return NextResponse.json({ usernames: await suggestUsernames(await ensureDb(), name) }, {
    headers: { "Cache-Control": "private, no-store" },
  });
}
