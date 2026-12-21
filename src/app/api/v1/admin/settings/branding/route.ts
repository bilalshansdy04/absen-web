import { NextRequest, NextResponse } from "next/server";
import { requireRole } from "@/lib/auth";
import { getBranding, saveBranding, DEFAULT_BRANDING } from "@/lib/branding";
import { brandErrors } from "@/lib/branding-colors";

export async function GET(req: NextRequest) {
  const auth = await requireRole(req, ["sys_custodian"]);
  if ("error" in auth) return auth.error;
  return NextResponse.json(await getBranding());
}

export async function PUT(req: NextRequest) {
  const auth = await requireRole(req, ["sys_custodian"]);
  if ("error" in auth) return auth.error;
  const body = await req.json().catch(() => ({}));
  const name = String(body?.app_name || "").trim();
  const color = String(body?.primary_color || "").trim();
  const background = String(body?.background_color || "").trim();
  const errors = brandErrors(name, color, background);
  const error = Object.values(errors).find(Boolean);
  if (error) return NextResponse.json({ error, errors }, { status: 400 });
  return persist({ app_name: name, primary_color: color.toUpperCase(), background_color: background.toUpperCase() }, auth.user.employee_code);
}

export async function DELETE(req: NextRequest) {
  const auth = await requireRole(req, ["sys_custodian"]);
  if ("error" in auth) return auth.error;
  return persist(DEFAULT_BRANDING, auth.user.employee_code, true);
}

async function persist(brand: Parameters<typeof saveBranding>[0], employee: string, reset = false) {
  try {
    return NextResponse.json(await saveBranding(brand, employee, reset));
  } catch {
    return NextResponse.json({ error: "Penyimpanan tampilan belum terkonfirmasi. Periksa koneksi database lalu coba lagi." }, { status: 500 });
  }
}
