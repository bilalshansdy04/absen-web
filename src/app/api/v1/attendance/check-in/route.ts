import { getFeatures, locationError } from "@/lib/features";
import { NextRequest, NextResponse } from "next/server";
import crypto from "crypto";
import { ensureDb } from "@/lib/db";
import { MOBILE_WORKER_ROLES, requireRole } from "@/lib/auth";
import {
  getAttendanceDateString,
  getWibDisplayDateTime,
  getWibIsoString,
} from "@/lib/time";
import { burnAttendanceWatermark } from "@/lib/watermark";
import { storeFile } from "@/lib/storage";

const MAX_PHOTO_BYTES = 4 * 1024 * 1024; // 4 MB (aman di bawah limit 4.5 MB Vercel)

export async function POST(req: NextRequest) {
  const auth = await requireRole(req, MOBILE_WORKER_ROLES);
  if ("error" in auth) return auth.error;

  try {
    if (!(await getFeatures(auth.user.id)).checkIn) {
      return NextResponse.json({error:"Akun ini tidak diizinkan melakukan presensi tersebut."},{status:403});
    }
    const formData = await req.formData();
    const photo = formData.get("photo");
    const lat = Number(String(formData.get("lat") ?? "").trim() || NaN);
    const lng = Number(String(formData.get("lng") ?? "").trim() || NaN);
    const address = String(formData.get("address") || "").trim();

    if (!(photo instanceof File)) {
      return NextResponse.json(
        { error: "Foto presensi wajib dilampirkan." },
        { status: 400 }
      );
    }

    if (photo.size === 0 || photo.size > MAX_PHOTO_BYTES) {
      return NextResponse.json(
        { error: "Ukuran foto tidak valid atau melebihi batas 4 MB." },
        { status: 413 }
      );
    }

    const error = await locationError(lat, lng, auth.user.id);
    if (error) return NextResponse.json({ error }, { status: 400 });

    const now = new Date();
    const todayDate = getAttendanceDateString(now);
    const checkInIso = getWibIsoString(now);
    const displayTime = getWibDisplayDateTime(now);

    const db = await ensureDb();
    const existing = await db.execute({
      sql: `SELECT id, check_in_at FROM attendance_logs WHERE user_id = ? AND attendance_date = ? LIMIT 1`,
      args: [auth.user.id, todayDate],
    });

    if (existing.rows[0]?.check_in_at) {
      return NextResponse.json(
        { error: "Anda sudah melakukan Check-In hari ini." },
        { status: 409 }
      );
    }

    const rawBuffer = Buffer.from(await photo.arrayBuffer());
    const watermarked = await burnAttendanceWatermark({
      imageBuffer: rawBuffer,
      action: "CHECK-IN",
      fullName: auth.user.full_name,
      employeeCode: auth.user.employee_code,
      displayTimeWib: displayTime,
      address: address || `${lat.toFixed(5)}, ${lng.toFixed(5)}`,
      lat,
      lng,
    });

    const filename = `IN_${auth.user.employee_code}_${todayDate}.jpg`;
    const caption = `[CHECK-IN] ${auth.user.full_name} (${auth.user.employee_code})\n${displayTime}\n${address || "-"} (${lat.toFixed(5)}, ${lng.toFixed(5)})`;

    const fileId = await storeFile(
      watermarked,
      filename,
      caption
    );

    const logId = crypto.randomUUID();
    await db.execute({
      sql: `INSERT INTO attendance_logs (
              id, user_id, attendance_date,
              check_in_at, check_in_lat, check_in_lng, check_in_address, check_in_tg_file_id
            ) VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
      args: [
        logId,
        auth.user.id,
        todayDate,
        checkInIso,
        lat,
        lng,
        address || null,
        fileId,
      ],
    });

    return NextResponse.json({
      ok: true,
      id: logId,
      attendance_date: todayDate,
      check_in_at: checkInIso,
      status: "CHECKED_IN",
    });
  } catch (error) {
    console.error("Check-in error:", error);
    const message =
      error instanceof Error ? error.message : "Gagal memproses Check-In.";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
