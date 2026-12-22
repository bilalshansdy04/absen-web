import { ensureDb } from "./db";
import { assignedMobilePermissions, attendancePolicyOverrides } from "./mobile-roles";
import type { MobilePermission } from "./mobile-role-options";

export const keys = ["notifications", "nameRequests", "geofence", "offline", "recap", "shifts", "requests", "team", "reminders"] as const;
export type Feature = typeof keys[number];
export type Policy = Record<Feature, "locked" | "off" | "on"> & {
  lat: number | null;
  lng: number | null;
  radius: number;
  beforeIn: number;
  beforeOut: number;
  offlineHours: number;
  offlineReview: boolean;
};

export function validPoint(lat: unknown, lng: unknown) {
  return typeof lat === "number" && Math.abs(lat) <= 90 &&
    typeof lng === "number" && Math.abs(lng) <= 180;
}

export function validPolicy(p: Policy) {
  return p && keys.every(k => ["on", "off", "locked"].includes(p[k])) &&
    [p.beforeIn, p.beforeOut].every(n => Number.isInteger(n) && n >= 0 && n <= 120) &&
    Number.isInteger(p.offlineHours) && p.offlineHours >= 1 && p.offlineHours <= 168 && typeof p.offlineReview === 'boolean' &&
    Number.isInteger(p.radius) && p.radius >= 25 && p.radius <= 50000 &&
    (validPoint(p.lat, p.lng) || (p.geofence !== "on" && p.lat === null && p.lng === null));
}

export async function readPolicy() {
  const db = await ensureDb();
  const result = await db.execute("SELECT value FROM app_settings WHERE key = 'features'");
  const raw = result.rows[0]?.value as string | undefined;
  const policy: Policy = { reminders: 'on', beforeIn: 15, beforeOut: 5, team: 'on', shifts: 'on', requests: 'on', recap: 'on', offline: 'off', offlineHours: 24, offlineReview: false, ...(raw ? JSON.parse(raw) : {
    notifications: "on", nameRequests: "on", geofence: "off",
    lat: null, lng: null, radius: 150,
  }) };
  if (!validPolicy(policy)) throw new Error("Konfigurasi fitur tidak valid");
  return { policy, raw };
}

export async function getFeatures(userId?: string) {
  const [{ policy: p }, permissions, overrides] = await Promise.all([
    readPolicy(), userId ? assignedMobilePermissions(userId) : null,
    userId ? attendancePolicyOverrides(userId) : null,
  ]);
  const enabled = (key: Extract<MobilePermission, Feature>) => p[key] === "on" && (!permissions || permissions.has(key));
  const webView = p.team === "on" && !!permissions?.has("webView");
  return {
    webView,
    webHistory: webView && !!permissions?.has("webHistory"),
    webShifts: webView && p.shifts === "on" && !!permissions?.has("webShifts"),
    webAbsences: webView && p.requests === "on" && !!permissions?.has("webAbsences"),
    reminders: p.reminders === "on" && enabled("shifts")
      ? { beforeIn: p.beforeIn, beforeOut: p.beforeOut } : null,
    checkIn: !permissions || permissions.has("checkIn"),
    checkOut: !permissions || permissions.has("checkOut"),
    team: p.team === "on",
    teamView: p.team === "on" && !!permissions?.has("teamView"),
    shifts: enabled("shifts"),
    requests: enabled("requests"),
    recap: enabled("recap"),
    offline: enabled("offline") ? { hours: overrides?.offlineHours ?? p.offlineHours, review: p.offlineReview } : null,
    notifications: enabled("notifications"),
    nameRequests: enabled("nameRequests"),
    geofence: p.geofence === "on" ? { lat: p.lat!, lng: p.lng!, radius: overrides?.radius ?? p.radius } : null,
  };
}

export async function locationError(lat: number, lng: number, userId?: string) {
  if (!validPoint(lat, lng)) return "Koordinat GPS tidak valid.";
  const { geofence: site } = await getFeatures(userId);
  if (!site) return null;
  const rad = Math.PI / 180;
  const a = Math.sin((lat - site.lat) * rad / 2) ** 2 +
    Math.cos(lat * rad) * Math.cos(site.lat * rad) * Math.sin((lng - site.lng) * rad / 2) ** 2;
  const meters = 12742000 * Math.asin(Math.sqrt(Math.min(1, a)));
  return meters > site.radius ? `Di luar area presensi. Jarak ${Math.ceil(meters)} m, batas ${site.radius} m.` : null;
}
