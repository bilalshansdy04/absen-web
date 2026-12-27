import { randomUUID } from "node:crypto";
import { NextRequest, NextResponse } from "next/server";
import { requireRole, WEB_ADMIN_ROLES } from "@/lib/auth";
import { ensureDb } from "@/lib/db";
import { getFeatures } from "@/lib/features";
import { labels, parentKind, type Kind } from "@/lib/organization";

class Invalid extends Error {}
const str = (v: unknown) => (typeof v === "string" ? v.trim() : "");
export async function POST(req: NextRequest) {
  const auth = await requireRole(req, WEB_ADMIN_ROLES);
  if ("error" in auth) return auth.error;
  const body = await req.json().catch(() => null);
  if (
    !body ||
    !["company", "create", "rename", "remove", "assign"].includes(body.action)
  )
    return NextResponse.json(
      { error: "Permintaan tidak valid." },
      { status: 400 },
    );
  const db = await ensureDb();
  const enabled = (await getFeatures()).team;
  const tx = await db.transaction();
  const run = (sql: string, ...args: unknown[]) => tx.execute(sql, args);
  const one = async (sql: string, ...args: unknown[]) =>
    (await run(sql, ...args)).rows[0];
  const audit = async (
    action: string,
    id: string,
    before: unknown,
    after: unknown,
  ) =>
    run(
      "INSERT INTO organization_history(id,actor_id,action,entity_id,prior,updated) VALUES(?,?,?,?,?,?)",
      randomUUID(),
      auth.user.id,
      action,
      id,
      JSON.stringify(before ?? null),
      JSON.stringify(after ?? null),
    );
  try {
    await run(
      "LOCK TABLE organization_units,employee_organization,team_coordinators,team_members IN SHARE ROW EXCLUSIVE MODE",
    );
    const create = body.action === "create";
    const id = create ? randomUUID() : str(body.id);
    let target = str(body.unit);
    const people = body.people ?? [];
    if (!Array.isArray(people) || people.length > 500)
      throw new Invalid("Pilih maksimal 500 orang.");
    if (body.action === "company") {
      const name = str(body.name);
      if (!name || name.length > 80)
        throw new Invalid("Isi nama perusahaan hingga 80 karakter.");
      const prior = await one(
        "SELECT value FROM app_settings WHERE key='company_name'",
      );
      await run(
        "INSERT INTO app_settings(key,value,updated_by) VALUES('company_name',?,?) ON CONFLICT(key) DO UPDATE SET value=excluded.value,updated_by=excluded.updated_by,updated_at=CURRENT_TIMESTAMP",
        name,
        auth.user.employee_code,
      );
      await audit("company", "company_name", prior?.value, name);
    } else if (body.action !== "assign") {
      const old = await one(
        "SELECT o.*,coalesce(t.coordinator_id,'') AS lead FROM organization_units o LEFT JOIN team_coordinators t ON t.team_id=o.id WHERE o.id=?",
        id,
      );
      if (!create && !old)
        throw new Invalid("Data sudah berubah. Muat ulang halaman.");
      if (body.action === "remove") {
        if (
          await one(
            "SELECT 1 FROM organization_units WHERE parent_id=? UNION ALL SELECT 1 FROM employee_organization WHERE unit_id=? OR position_id=?",
            id,
            id,
            id,
          )
        )
          throw new Invalid(
            "Pindahkan karyawan dan unit di bawahnya sebelum menghapus.",
          );
        await run("DELETE FROM organization_units WHERE id=?", id);
        await audit("remove", id, old, null);
      } else {
        const kind = (create ? body.kind : old.kind) as Kind;
        if (!Object.hasOwn(labels, kind))
          throw new Invalid("Jenis tidak valid.");
        const parent = create ? str(body.parent) : old.parent_id;
        const expected = parentKind(kind);
        if (
          expected &&
          !(await one(
            "SELECT id FROM organization_units WHERE id=? AND kind=?",
            parent,
            expected,
          ))
        )
          throw new Invalid("Pilih " + labels[expected] + " yang tersedia.");
        const name = str(body.name),
          description = str(body.description ?? old?.description),
          code = str(body.code ?? old?.code);
        if (
          !name ||
          name.length > 80 ||
          description.length > 300 ||
          code.length > 24
        )
          throw new Invalid("Periksa kembali nama, kode, dan keterangan.");
        if (create)
          await run(
            "INSERT INTO organization_units(id,kind,parent_id,name,description,code) VALUES(?,?,?,?,?,?)",
            id,
            kind,
            expected ? parent : null,
            name,
            description,
            code,
          );
        else
          await run(
            "UPDATE organization_units SET name=?,description=?,code=? WHERE id=?",
            name,
            description,
            code,
            id,
          );
        if (kind === "team") {
          target = id;
          const lead = str(body.lead ?? old?.lead);
          if (lead !== (old?.lead ?? "")) {
            if (!enabled) throw new Invalid("Pemantauan tim dinonaktifkan.");
            if (lead) {
              if (
                !(await one(
                  "SELECT id FROM users WHERE id=? AND role_code='fld_coord' AND deleted_at IS NULL AND is_active=1 FOR SHARE",
                  lead,
                ))
              )
                throw new Invalid("Koordinator tidak aktif.");
              await run(
                "INSERT INTO team_coordinators(team_id,coordinator_id) VALUES(?,?) ON CONFLICT(team_id) DO UPDATE SET coordinator_id=excluded.coordinator_id",
                id,
                lead,
              );
            } else
              await run("DELETE FROM team_coordinators WHERE team_id=?", id);
          }
        } else if (people.length) throw new Invalid("Pilih tim.");
        await audit(body.action, id, old, {
          name,
          kind,
          parent,
          description,
          code,
          lead: body.lead,
        });
      }
    }
    if (body.action === "assign" || (create && people.length)) {
      if (!people.length) throw new Invalid("Pilih karyawan.");
      const unit = target
        ? await one(
            "SELECT kind FROM organization_units WHERE id=? AND kind<>'position'",
            target,
          )
        : null;
      if (target && !unit) throw new Invalid("Unit sudah tidak tersedia.");
      if (
        body.position &&
        !(await one(
          "SELECT id FROM organization_units WHERE id=? AND kind='position'",
          body.position,
        ))
      )
        throw new Invalid("Jabatan tidak tersedia.");
      for (const p of people) {
        const prev = await one(
          `SELECT u.id,e.unit_id,e.position_id,m.coordinator_id FROM users u LEFT JOIN employee_organization e ON u.id=e.user_id LEFT JOIN team_members m ON m.member_id=u.id
WHERE u.id=? AND u.is_active=1 AND u.deleted_at IS NULL AND u.role_code IN ('fld_member','fld_coord','fld_office') FOR SHARE OF u`,
          str(p?.id),
        );
        if (
          !prev ||
          p.unit !== (prev.unit_id ?? "") ||
          p.position !== (prev.position_id ?? "") ||
          p.direct !== (prev.coordinator_id ?? "")
        )
          throw new Invalid(
            "Penempatan berubah. Muat ulang dan periksa kembali.",
          );
        const position =
          body.position === undefined
            ? prev.position_id
            : str(body.position) || null;
        await run(
          "INSERT INTO employee_organization(user_id,unit_id,position_id) VALUES(?,?,?) ON CONFLICT(user_id) DO UPDATE SET unit_id=excluded.unit_id,position_id=excluded.position_id",
          p.id,
          target || null,
          position,
        );
        if (
          unit?.kind === "team" &&
          prev.coordinator_id &&
          target !== prev.unit_id
        )
          await run("DELETE FROM team_members WHERE member_id=?", p.id);
        await audit("assign", p.id, prev, { unit: target, position });
      }
    }
    if(body.action!=="assign"){
      await run("INSERT INTO app_settings(key,value) VALUES('directory_revision',?) ON CONFLICT(key) DO UPDATE SET value=excluded.value,updated_at=CURRENT_TIMESTAMP",randomUUID());
    }
    await tx.commit();
    return NextResponse.json({ ok: true, id });
  } catch (e) {
    await tx.execute("ROLLBACK");
    const error =
      e instanceof Invalid
        ? e.message
        : (e as { code?: string }).code === "23505"
          ? "Nama sudah digunakan di lokasi ini."
          : "Tidak dapat menyimpan perubahan.";
    return NextResponse.json(
      { error },
      { status: e instanceof Invalid ? 400 : 409 },
    );
  } finally {
    await tx.close();
  }
}
