import { NextRequest, NextResponse } from "next/server";
import { requireRole } from "@/lib/auth";
import { getBranding, saveSetting, DEFAULT_BRANDING } from "@/lib/branding";

export async function GET(req: NextRequest) {
  const auth = await requireRole(req, ["sys_custodian"]);
  if ("error" in auth) return auth.error;
  return NextResponse.json(await getBranding());
}

export async function PUT(req: NextRequest) {
  const auth = await requireRole(req, ["sys_custodian"]);
  if ("error" in auth) return auth.error;
  const body = await req.json().catch(() => ({}));
  const name = String(body.app_name || "").trim();
  const color = String(body.primary_color || "").trim();
  const background = String(body.background_color || "").trim();
  if (name.length < 2 || name.length > 40 || !/^#[0-9a-fA-F]{6}$/.test(color) || !/^#[0-9a-fA-F]{6}$/.test(background)) {
    return NextResponse.json({ error: "Nama harus 2–40 karakter dan warna harus format #RRGGBB." }, { status: 400 });
  }
  const rgb = [1, 3, 5].map((i) => parseInt(color.slice(i, i + 2), 16) / 255);
  const luminance = rgb.map((v) => v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4);
  const lightness = 0.2126 * luminance[0] + 0.7152 * luminance[1] + 0.0722 * luminance[2];
  if ((1.05 / (lightness + 0.05)) < 4.5) {
    return NextResponse.json({ error: "Pilih warna yang lebih gelap agar teks putih tetap terbaca." }, { status: 400 });
  }
  const bgRgb = [1, 3, 5].map((i) => parseInt(background.slice(i, i + 2), 16) / 255);
  const bgLinear = bgRgb.map((v) => v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4);
  const bgLightness = 0.2126 * bgLinear[0] + 0.7152 * bgLinear[1] + 0.0722 * bgLinear[2];
  if (bgLightness < 0.75) return NextResponse.json({ error: "Latar perlu warna terang agar teks tetap terbaca." }, { status: 400 });
  await saveSetting("app_name", name, auth.user.employee_code);
  await saveSetting("primary_color", color.toUpperCase(), auth.user.employee_code);
  await saveSetting("background_color", background.toUpperCase(), auth.user.employee_code);
  return NextResponse.json(await getBranding());
}

export async function DELETE(req: NextRequest) {
  const auth = await requireRole(req, ["sys_custodian"]);
  if ("error" in auth) return auth.error;
  await saveSetting("app_name", DEFAULT_BRANDING.app_name, auth.user.employee_code);
  await saveSetting("primary_color", DEFAULT_BRANDING.primary_color, auth.user.employee_code);
  await saveSetting("background_color", DEFAULT_BRANDING.background_color, auth.user.employee_code);
  await saveSetting("logo_ref", "", auth.user.employee_code);
  return NextResponse.json(await getBranding());
}
