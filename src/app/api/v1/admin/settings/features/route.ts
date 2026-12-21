import { NextRequest, NextResponse } from "next/server";
import { requireRole, WEB_ADMIN_ROLES } from "@/lib/auth";
import { ensureDb } from "@/lib/db";
import { keys, readPolicy, validPolicy, type Policy } from "@/lib/features";

export async function PUT(req: NextRequest) {
  const auth = await requireRole(req, WEB_ADMIN_ROLES);
  if ("error" in auth) return auth.error;
  const body = await req.json().catch(() => null);
  const p: Policy = body?.policy;
  if (!validPolicy(p)) return NextResponse.json({ error: "Periksa menit pengingat (0–120), batas waktu, koordinat, dan radius lokasi." }, { status: 400 });
  const { policy, raw } = await readPolicy();
  if (auth.user.role_code !== "sys_custodian" && (
    keys.some(k => (policy[k] === "locked") !== (p[k] === "locked")) ||
    (policy.reminders === "locked" && (policy.beforeIn !== p.beforeIn || policy.beforeOut !== p.beforeOut)) ||
    (policy.offline === "locked" && (policy.offlineHours !== p.offlineHours || policy.offlineReview !== p.offlineReview)) ||
    (policy.geofence === "locked" && (policy.lat !== p.lat || policy.lng !== p.lng || policy.radius !== p.radius))
  )) return NextResponse.json({ error: "Hanya Super Admin yang dapat mengubah ketersediaan fitur." }, { status: 403 });

  const conflict = () => NextResponse.json({ error: "Pengaturan berubah. Muat ulang sebelum menyimpan." }, { status: 409 });
  if (body.version !== (raw ?? null)) return conflict();
  const { notifications, nameRequests, geofence, reminders, beforeIn, beforeOut, team, shifts, requests, recap, offline, offlineHours, offlineReview, lat, lng, radius } = p;
  const version = JSON.stringify({ notifications, nameRequests, geofence, reminders, beforeIn, beforeOut, team, shifts, requests, recap, offline, offlineHours, offlineReview, lat, lng, radius });
  const db = await ensureDb();
  const result = await db.execute({
    sql: raw ? "UPDATE app_settings SET value=?, updated_by=?, updated_at=datetime('now') WHERE key='features' AND value=?"
      : "INSERT OR IGNORE INTO app_settings (key,value,updated_by,updated_at) VALUES ('features',?,?,datetime('now'))",
    args: [version, auth.user.employee_code, ...(raw ? [raw] : [])],
  });
  if (!result.rowsAffected) return conflict();
  return NextResponse.json({ version });
}
