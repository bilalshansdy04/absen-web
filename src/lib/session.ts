import { createHash } from "node:crypto";
import { ensureDb } from "./db";
import { getFeatures } from "./features";
import { redirect } from "next/navigation";
import { extractToken, getAuthUser, ROLE_LABELS } from "./auth";
import type { AdminSessionUser } from "@/components/AdminShell";

export async function sessionScope(user: { id: string; role_code: string }) {
  return createHash("sha256")
    .update(JSON.stringify([user.id, user.role_code, await extractToken()]))
    .digest("hex")
    .slice(0, 32);
}
export async function requireAdminPageSession(options?: {
  custodianOnly?: boolean;
  directory?: boolean;
}): Promise<AdminSessionUser> {
  const user = await getAuthUser();
  if (!user) {
    redirect("/login");
  }
  if (user.is_first_login) {
    redirect("/change-password");
  }
  if (!["sys_custodian", "web_admin"].includes(user.role_code)) {
    redirect("/monitor");
  }
  if (options?.custodianOnly && user.role_code !== "sys_custodian") {
    redirect("/logs");
  }

  const db = await ensureDb();
  const [features, result] = await Promise.all([
    getFeatures(),
    db.execute(`SELECT
      ${options?.directory ? "(SELECT value FROM app_settings WHERE key='directory_revision') AS directory_revision," : ""}
      (SELECT COUNT(*) FROM staff_requests WHERE status='Menunggu') AS staff,
      (SELECT COUNT(*) FROM name_change_requests WHERE status='PENDING') AS names,
      (SELECT COUNT(*) FROM attendance_sync WHERE state='review') AS offline`),
  ]);
  const counts = result.rows[0];
  return {
    cacheScope: await sessionScope(user),
    directoryRevision: options?.directory
      ? String(counts.directory_revision ?? "0")
      : undefined,
    features,
    pending: {
      "/requests": features.requests ? Number(counts.staff) : 0,
      "/name-requests": features.nameRequests ? Number(counts.names) : 0,
      "/sync": Number(counts.offline),
    },
    id: user.id,
    employee_code: user.employee_code,
    full_name: user.full_name,
    role_code: user.role_code,
    role_label: ROLE_LABELS[user.role_code],
  };
}
