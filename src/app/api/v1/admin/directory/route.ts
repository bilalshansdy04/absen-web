import { NextRequest, NextResponse } from "next/server";
import { requireRole, WEB_ADMIN_ROLES } from "@/lib/auth";
import { directory } from "@/lib/organization-data";
import { sessionScope } from "@/lib/session";

export async function GET(req: NextRequest) {
  const auth = await requireRole(req, WEB_ADMIN_ROLES);
  if ("error" in auth) return auth.error;
  const mobile = /^Bearer \S+$/.test(req.headers.get("authorization") ?? "");
  if (
    !mobile &&
    req.headers.get("X-Absen-Scope") !== (await sessionScope(auth.user))
  )
    return NextResponse.json({ error: "Sesi berubah." }, { status: 401 });
  const q = req.nextUrl.searchParams;
  const data = await directory(
    q.get("area") === "team",
    q.get("part") === "workers",
  );
  return NextResponse.json(data, {
    headers: { "Cache-Control": "private, no-store" },
  });
}
