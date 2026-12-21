import { randomUUID } from "node:crypto";
import { NextRequest, NextResponse } from "next/server";
import { MOBILE_WORKER_ROLES, requireRole, WEB_ADMIN_ROLES } from "@/lib/auth";
import { ensureDb } from "@/lib/db";
import { isUniqueConflict } from "@/lib/identity";

const fail = (error: string, status = 400) => NextResponse.json({error}, {status});

export async function POST(req: NextRequest) {
  const auth = await requireRole(req, WEB_ADMIN_ROLES);
  if ("error" in auth) return auth.error;
  const body = await req.json().catch(() => null);
  if (!body || typeof body !== "object") return fail("Data tidak valid.");
  const db = await ensureDb();
  const id = typeof body.id === "string" ? body.id : "";
  if (body.action === "assign") {
    const unit = typeof body.unit === "string" && body.unit ? body.unit : null;
    const position = typeof body.position === "string" && body.position ? body.position : null;
    const result = await db.execute({
      sql: `INSERT INTO employee_organization (user_id, unit_id, position_id)
        SELECT id, ?, ? FROM users WHERE id=? AND is_active=1 AND deleted_at IS NULL
          AND role_code IN (${MOBILE_WORKER_ROLES.map(()=>"?")})
          AND (? IS NULL OR EXISTS(SELECT 1 FROM organization_units WHERE id=? AND kind<>'position'))
          AND (? IS NULL OR EXISTS(SELECT 1 FROM organization_units WHERE id=? AND kind='position'))
        ON CONFLICT(user_id) DO UPDATE SET unit_id=excluded.unit_id, position_id=excluded.position_id`,
      args: [unit, position, id, ...MOBILE_WORKER_ROLES, unit, unit, position, position],
    });
    if (!result.rowsAffected) return fail("Pekerja, unit, atau jabatan tidak tersedia.");
    return NextResponse.json({ok:true});
  }

  if (body.action === "remove") {
    const result = await db.execute({
      sql: `DELETE FROM organization_units WHERE id=?
        AND NOT EXISTS(SELECT 1 FROM organization_units WHERE parent_id=?)
        AND NOT EXISTS(SELECT 1 FROM employee_organization WHERE unit_id=? OR position_id=?)`,
      args: [id,id,id,id],
    });
    if (!result.rowsAffected) return fail("Unit tidak ditemukan atau masih dipakai.", 409);
    return NextResponse.json({ok:true});
  }

  const name = typeof body.name === "string" ? body.name.trim() : "";
  if (!name || name.length > 80) return fail("Isi nama hingga 80 karakter.");
  try {
    let result;
    if (body.action === "rename") {
      result = await db.execute({
        sql: "UPDATE organization_units SET name=? WHERE id=?", args: [name,id],
      });
    } else if (body.action === "create") {
      const kind = body.kind;
      if (kind !== "branch" && kind !== "division" && kind !== "team" && kind !== "position") {
        return fail("Jenis unit tidak valid.");
      }
      const parentKind = kind === "team" ? "division" : kind === "division" ? "branch" : null;
      const parent = parentKind && typeof body.parent === "string" && body.parent ? body.parent : null;
      if (parentKind && !parent) return fail("Pilih unit induk terlebih dahulu.");
      result = await db.execute({
        sql: `INSERT INTO organization_units (id, name, kind, parent_id)
              SELECT ?, ?, ?, ? WHERE ? IS NULL OR EXISTS(
                SELECT 1 FROM organization_units WHERE id=? AND kind=?)`,
        args: [randomUUID(),name,kind,parent,parentKind,parent,parentKind],
      });
    } else {
      return fail("Aksi tidak valid.");
    }
    if (!result.rowsAffected) return fail("Unit atau induk tidak ditemukan.");
    return NextResponse.json({ok:true});
  } catch (error) {
    if (isUniqueConflict(error)) return fail("Nama ini sudah digunakan pada tingkat yang sama.",409);
    throw error;
  }
}
