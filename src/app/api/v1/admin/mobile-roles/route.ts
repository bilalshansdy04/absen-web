import type { getDb } from "../../../../../lib/db";
type Transaction = Awaited<ReturnType<Awaited<ReturnType<typeof getDb>>["transaction"]>>;
import { monitoringScope } from "@/lib/mobile-roles";
import { getFeatures } from "@/lib/features";
import { randomUUID } from "node:crypto";
import { NextRequest, NextResponse } from "next/server";
import { MOBILE_WORKER_ROLES, requireRole, WEB_ADMIN_ROLES } from "@/lib/auth";
import { ensureDb } from "@/lib/db";
import { isUniqueConflict } from "@/lib/identity";
import { mobilePermissions, type MobilePermission, teamScopes, type TeamScope } from "@/lib/mobile-role-options";

const fail = (error:string,status=400) => NextResponse.json({error},{status});

export async function GET(req:NextRequest) {
  const auth = await requireRole(req, WEB_ADMIN_ROLES);
  if ("error" in auth) return auth.error;
  const id = req.nextUrl.searchParams.get("user") ?? "";
  const db = await ensureDb();
  const result = await db.execute({
    sql:`SELECT id,role_code FROM users WHERE id=? AND deleted_at IS NULL AND is_active=1
         AND role_code IN (${MOBILE_WORKER_ROLES.map(()=>"?")})`,
    args:[id,...MOBILE_WORKER_ROLES],
  });
  if (!result.rows.length) return fail("Akun aktif tidak ditemukan.",404);
  const features = await getFeatures(id);
  const scope = features.team ? await monitoringScope(id,result.rows[0].role_code==="fld_coord") : null;
  const webScope = features.webView ? await monitoringScope(id,false,"webView") : null;
  const permissions = mobilePermissions.filter(key=>key==="teamView" ? !!scope : Boolean(features[key]));
  return NextResponse.json({permissions,scope,webScope,geofence:features.geofence,offline:features.offline}, {
    headers:{"Cache-Control":"private, no-store"},
  });
}

export async function POST(req:NextRequest) {
  const auth = await requireRole(req, WEB_ADMIN_ROLES);
  if ("error" in auth) return auth.error;
  const body = await req.json().catch(()=>null);
  if (!body || typeof body!=="object") return fail("Data role tidak valid.");
  const db = await ensureDb();
  const tx = await db.transaction("write");
  try {
    const result = await changeAccess(tx,body);
    if (result.ok) {
      const details = Object.fromEntries(["name","target","radius","hours","permission","rule","expiry","reason",
        "primary","additional","permissions","ids","teamScope"].filter(key=>key in body).map(key=>[key,body[key]]));
      await tx.execute({
        sql:`INSERT INTO mobile_access_audit(id,actor,action,target,details,created_at) VALUES (?,?,?,?,?,?)`,
        args:[randomUUID(),auth.user.employee_code,String(body.action),String(body.id??body.name??""),JSON.stringify(details),new Date().toISOString()],
      });
      await tx.commit();
    }
    return result;
  } finally {
    tx.close();
  }
}

interface AccessChange {
  action?: unknown; id?: unknown; name?: unknown;
  permissions?: unknown; target?: unknown; radius?: unknown; hours?: unknown;
  permission?: unknown; rule?: unknown; expiry?: unknown; reason?: unknown;
  primary?: unknown; additional?: unknown;
  ids?: unknown; teamScope?: unknown;
}

async function changeAccess(db:Transaction,body:AccessChange):Promise<NextResponse> {
  if (body.action==="bulkAssign") {
    if (!Array.isArray(body.ids) || !body.ids.length || body.ids.length>100 ||
        body.ids.some((value:unknown)=>typeof value!=="string")) return fail("Pilih 1–100 karyawan.");
    for (const id of new Set(body.ids)) {
      const result = await changeAccess(db,{action:"assign",id,primary:body.primary,additional:body.additional});
      if (!result.ok) return result;
    }
    return NextResponse.json({ok:true});
  }
  const id = typeof body.id==="string"?body.id:"";
  if (body.action==="policy") {
    const {target,radius,hours} = body;
    if (target!=="role"&&target!=="account") return fail("Jenis kebijakan tidak valid.");
    if ((radius!==null&&(!Number.isInteger(radius)||Number(radius)<25||Number(radius)>50000)) ||
        (hours!==null&&(!Number.isInteger(hours)||Number(hours)<1||Number(hours)>168))) {
      return fail("Radius harus 25–50.000 meter dan usia antrean 1–168 jam.");
    }
    const eligible = target==="role"
      ? {sql:"SELECT id FROM mobile_roles WHERE id=? AND archived=0",args:[id]}
      : {sql:`SELECT id FROM users WHERE id=? AND deleted_at IS NULL AND is_active=1
          AND role_code IN (${MOBILE_WORKER_ROLES.map(()=>"?")})`,args:[id,...MOBILE_WORKER_ROLES]};
    const result = await db.execute({
      sql:`INSERT INTO mobile_attendance_policy (target_type,target_id,radius,offline_hours)
           SELECT ?,id,?,? FROM (${eligible.sql}) WHERE 1
           ON CONFLICT(target_type,target_id) DO UPDATE SET radius=excluded.radius,offline_hours=excluded.offline_hours`,
      args:[target,radius===null?null:Number(radius),hours===null?null:Number(hours),...eligible.args],
    });
    if (!result.rowsAffected) return fail("Role atau akun aktif tidak ditemukan.");
    return NextResponse.json({ok:true});
  }
  if (body.action==="override") {
    const permission = body.permission as MobilePermission;
    if (!mobilePermissions.includes(permission)) return fail("Hak akses tidak valid.");
    const worker = `SELECT id FROM users WHERE id=? AND is_active=1 AND deleted_at IS NULL
      AND role_code IN (${MOBILE_WORKER_ROLES.map(()=>"?")})`;
    const workerArgs = [id,...MOBILE_WORKER_ROLES];
    if (body.rule==="inherit") {
      await db.execute({sql:`DELETE FROM mobile_permission_overrides WHERE permission=? AND user_id IN (${worker})`,
        args:[permission,...workerArgs]});
      return NextResponse.json({ok:true});
    }
    if (body.rule!=="allow"&&body.rule!=="deny") return fail("Pilih aturan akses.");
    let expiry = null;
    if (body.expiry) {
      if (typeof body.expiry!=="string" || !/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(body.expiry)) return fail("Waktu berakhir tidak valid.");
      const date = new Date(body.expiry+":00+07:00");
      if (!Number.isFinite(date.getTime()) || date.getTime()<=Date.now()) return fail("Waktu berakhir harus di masa depan.");
      expiry = date.toISOString();
    }
    const reason = typeof body.reason==="string"?body.reason.trim():"";
    if (reason.length>200 || (expiry&&!reason)) return fail("Tulis alasan pengecualian sementara hingga 200 karakter.");
    const result = await db.execute({
      sql:`INSERT INTO mobile_permission_overrides (user_id, permission, allowed, expires_at, reason)
           SELECT id, ?, ?, ?, ? FROM (${worker}) WHERE 1
           ON CONFLICT(user_id,permission) DO UPDATE SET allowed=excluded.allowed,
             expires_at=excluded.expires_at,reason=excluded.reason`,
      args:[permission,body.rule==="allow"?1:0,expiry,reason,...workerArgs],
    });
    if (!result.rowsAffected) return fail("Akun aktif tidak ditemukan.");
    return NextResponse.json({ok:true});
  }
  if (body.action==="assign") {
    const primary = typeof body.primary==="string"?body.primary:"";
    if (!Array.isArray(body.additional) || body.additional.length>20 ||
        body.additional.some((value:unknown)=>typeof value!=="string")) {
      return fail("Role tambahan tidak valid.");
    }
    const additional = JSON.stringify([...new Set(body.additional.filter((value:string)=>value!==primary))]);
    const worker = `SELECT id FROM users WHERE id=? AND is_active=1 AND deleted_at IS NULL
      AND role_code IN (${MOBILE_WORKER_ROLES.map(()=>"?")})`;
    if (!primary) {
      if (!(await db.execute({sql:worker,args:[id,...MOBILE_WORKER_ROLES]})).rows.length) {
        return fail("Akun aktif tidak ditemukan.");
      }
      if (additional!=="[]") return fail("Pilih role utama.");
      await db.execute({sql:`DELETE FROM employee_mobile_roles WHERE user_id IN (${worker})`,
        args:[id,...MOBILE_WORKER_ROLES]});
      return NextResponse.json({ok:true});
    }
    const result = await db.execute({
      sql:`INSERT INTO employee_mobile_roles(user_id,primary_role_id,additional_role_ids)
           SELECT id,?,? FROM (${worker}) WHERE EXISTS(SELECT 1 FROM mobile_roles WHERE id=? AND archived=0)
             AND NOT EXISTS (SELECT 1 FROM json_each(?) j
               WHERE NOT EXISTS(SELECT 1 FROM mobile_roles WHERE id=j.value AND archived=0))
           ON CONFLICT(user_id) DO UPDATE SET primary_role_id=excluded.primary_role_id,
             additional_role_ids=excluded.additional_role_ids`,
      args:[primary,additional,id,...MOBILE_WORKER_ROLES,primary,additional],
    });
    if (!result.rowsAffected) return fail("Akun atau role aktif tidak ditemukan.");
    return NextResponse.json({ok:true});
  }
  if (body.action==="archive") {
    const result = await db.execute({
      sql:`UPDATE mobile_roles SET archived=1 WHERE id=? AND archived=0
        AND NOT EXISTS(SELECT 1 FROM employee_mobile_roles
          WHERE primary_role_id=? OR ? IN(SELECT value FROM json_each(additional_role_ids)))`,
      args:[id,id,id],
    });
    return result.rowsAffected ? NextResponse.json({ok:true}) : fail("Role masih dipakai atau sudah diarsipkan.",409);
  }
  const name = typeof body.name==="string"?body.name.trim():"";
  if (!name || name.length>60 || /^(super\s*admin|admin)$/i.test(name)) return fail("Gunakan nama role lain hingga 60 karakter.");
  if (!Array.isArray(body.permissions) || body.permissions.length>mobilePermissions.length ||
      !body.permissions.every((key:MobilePermission)=>mobilePermissions.includes(key))) return fail("Hak akses tidak valid.");
  const teamScope = body.teamScope ?? "team";
  if (!teamScopes.includes(teamScope as TeamScope)) return fail("Cakupan pemantauan tidak valid.");
  if (body.permissions.some((key:string)=>key.startsWith("web") && key!=="webView") && !body.permissions.includes("webView")) {
    return fail("Aktifkan akses web untuk memakai fitur pemantauan web.");
  }
  const permissions = JSON.stringify([...new Set(body.permissions)]);
  try {
    if (body.action==="create") {
      await db.execute({sql:"INSERT INTO mobile_roles(id,name,permissions,team_scope) VALUES (?,?,?,?)",
        args:[randomUUID(),name,permissions,String(teamScope)]});
    } else if (body.action==="edit") {
      const result = await db.execute({sql:"UPDATE mobile_roles SET name=?,permissions=?,team_scope=? WHERE id=? AND archived=0",
        args:[name,permissions,String(teamScope),id]});
      if (!result.rowsAffected) return fail("Role aktif tidak ditemukan.",404);
    } else {
      return fail("Aksi tidak valid.");
    }
  } catch (error) {
    if (isUniqueConflict(error)) return fail("Nama role sudah digunakan.",409);
    throw error;
  }
  return NextResponse.json({ok:true});
}
