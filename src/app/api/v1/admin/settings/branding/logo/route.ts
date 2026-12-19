import { NextRequest, NextResponse } from "next/server";
import sharp from "sharp";
import { requireRole } from "@/lib/auth";
import { getBranding, saveSetting } from "@/lib/branding";
import { storeFile } from "@/lib/storage";

export async function POST(req: NextRequest) {
  const auth = await requireRole(req, ["sys_custodian"]);
  if ("error" in auth) return auth.error;
  const form = await req.formData();
  const logo = form.get("logo");
  if (!(logo instanceof File) || !["image/png", "image/jpeg", "image/webp"].includes(logo.type) || logo.size > 1024 * 1024 || logo.size === 0) {
    return NextResponse.json({ error: "Logo harus PNG, JPEG, atau WebP maksimal 1 MB." }, { status: 400 });
  }
  try {
    const buffer = await sharp(Buffer.from(await logo.arrayBuffer())).resize(512, 512, { fit: "inside", withoutEnlargement: true }).flatten({ background: "#ffffff" }).jpeg({ quality: 85 }).toBuffer();
    const reference = await storeFile(buffer, "logo.jpg", "Logo aplikasi");
    await saveSetting("logo_ref", reference, auth.user.employee_code);
    return NextResponse.json(await getBranding());
  } catch {
    return NextResponse.json({ error: "Gagal menyimpan logo." }, { status: 500 });
  }
}
