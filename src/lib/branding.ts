import { ensureDb } from "./db";
import { DEFAULT_PRIMARY_COLOR } from "./branding-colors";

export interface Branding {
  app_name: string;
  primary_color: string;
  background_color: string;
  logo_url: string | null;
  updated_at: string | null;
}

export const DEFAULT_BRANDING: Branding = {
  app_name: "CN Presensi",
  primary_color: DEFAULT_PRIMARY_COLOR,
  background_color: "#F8FAFC",
  logo_url: null,
  updated_at: null,
};

export async function getBranding(): Promise<Branding> {
  const db = await ensureDb();
  const result = await db.execute("SELECT key, value, updated_at FROM app_settings WHERE key IN ('app_name', 'primary_color', 'background_color', 'logo_ref')");
  const values = new Map(result.rows.map((row) => [String(row.key), String(row.value)]));
  const updatedAt = result.rows.map((row) => String(row.updated_at || "")).sort().at(-1) || null;
  return {
    app_name: values.get("app_name") || DEFAULT_BRANDING.app_name,
    primary_color: values.get("primary_color") || DEFAULT_BRANDING.primary_color,
    background_color: values.get("background_color") || DEFAULT_BRANDING.background_color,
    logo_url: values.get("logo_ref") ? "/api/v1/branding/logo" : null,
    updated_at: updatedAt,
  };
}

export async function saveSetting(key: "app_name" | "primary_color" | "background_color" | "logo_ref", value: string, employeeCode: string) {
  const db = await ensureDb();
  await db.execute({
    sql: `INSERT INTO app_settings (key, value, updated_by, updated_at) VALUES (?, ?, ?, strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
          ON CONFLICT(key) DO UPDATE SET value = excluded.value, updated_by = excluded.updated_by, updated_at = excluded.updated_at`,
    args: [key, value, employeeCode],
  });
}
