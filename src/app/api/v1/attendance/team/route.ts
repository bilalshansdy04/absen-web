import { NextRequest, NextResponse } from "next/server";
import { monitoringScope } from "@/lib/mobile-roles";
import { requireRole, MOBILE_WORKER_ROLES } from "@/lib/auth";
import { teamMembers } from "@/lib/team-report";
import { getFeatures } from "@/lib/features";
import { getAttendanceDateString, getWibIsoString } from "@/lib/time";

export async function GET(req: NextRequest) {
  const auth = await requireRole(req, MOBILE_WORKER_ROLES);
  if ("error" in auth) return auth.error;
  const features = await getFeatures(auth.user.id);
  const scope = await monitoringScope(auth.user.id,auth.user.role_code==="fld_coord");
  if (!features.team || !scope) {
    return NextResponse.json({ error: "Fitur tim nonaktif." }, { status: 403 });
  }
  const now = new Date();
  const day = getAttendanceDateString(now);
  const rows = await teamMembers(auth.user.id, scope, day, features.shifts, features.requests);
  return NextResponse.json({ day, shifts: features.shifts, updated: getWibIsoString(now), members: rows }, {
    headers: { "Cache-Control": "private, no-store" },
  });
}
