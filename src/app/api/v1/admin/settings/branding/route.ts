import { NextRequest, NextResponse } from "next/server";
import { requireRole } from "@/lib/auth";
import { getBranding, saveSetting, DEFAULT_BRANDING } from "@/lib/branding";
import { relativeLuminance, whiteTextContrast } from "@/lib/branding-colors";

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
  if (whiteTextContrast(color) < 4.5) {
    return NextResponse.json({ error: "Pilih warna yang lebih gelap agar teks putih tetap terbaca." }, { status: 400 });
  }
  if (relativeLuminance(background) < 0.75) return NextResponse.json({ error: "Latar perlu warna terang agar teks tetap terbaca." }, { status: 400 });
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
