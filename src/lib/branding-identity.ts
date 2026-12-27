export const DEFAULT_APP_NAME = "Absenku";

export function faviconUrl(branding: { logo_url: string | null; updated_at: string | null }) {
  if (!branding.logo_url) return "/favicon.ico?v=absenku";
  return `${branding.logo_url}?v=${encodeURIComponent(branding.updated_at || "")}`;
}
