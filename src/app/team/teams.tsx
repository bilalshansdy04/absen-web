import { useState } from "react";
import { WorkspaceLink as Link } from "../organization/WorkspaceLink";
import { Avatar } from "@/components/RecordTools";
import { UsersRound, LayoutGrid, List } from "lucide-react";
import { hierarchy, type Unit } from "@/lib/organization";
import type { Actions } from "../organization/organization";
import { AccountTag } from "./members";
import { Roster } from "./roster";

export function Teams({
  active,
  tab,
  units,
  workers,
  open,
  enabled,
  reload,
}: Actions & { active?: Unit; tab: string }) {
  const org = hierarchy(units);
  const [q, search] = useState(""),
    [branch, setBranch] = useState(""),
    [division, setDivision] = useState(""),
    [filter, setFilter] = useState("");
  const [list, toggle] = useState(false),
    [ids, pick] = useState<string[]>([]),
    [adding, add] = useState(false);
  const people = tab !== "teams" || !!active;
  const matches = (s: string) =>
    s.toLowerCase().includes(q.trim().toLowerCase());
  const lead = (u: Unit) =>
    workers.find((w) => w.id === u.lead && w.role === "fld_coord");
  const teams = units.filter(
    (u) =>
      u.kind === "team" &&
      matches(org.title(u.id)) &&
      (!branch || org.get(u.parent)?.parent === branch) &&
      (!division || u.parent === division) &&
      (!filter || (filter === "yes") === !!lead(u)),
  );
  const members = (u: Unit) => workers.filter((w) => w.unit === u.id);
  const rows = workers.filter((w) =>
    active
      ? adding
        ? w.unit !== active.id && w.id !== active.lead
        : w.unit === active.id
      : tab !== "empty" || !w.unit,
  );
  const visible = rows.filter((w) =>
    matches(
      [
        w.name,
        w.code,
        w.access,
        org.title(w.unit),
        org.get(w.position)?.name,
      ].join(" "),
    ),
  );
  const selected = rows.filter((w) => ids.includes(w.id)).map((w) => w.id);
  const direct = workers
    .filter((w) => org.get(w.unit)?.kind !== "team" || w.role === "fld_coord")
    .filter((w) => w.role !== "fld_office");
  const place = (selected: string[], target?: string) =>
    open({ kind: "assign", selected, target });
  return (
    <>
      {active && (
        <>
          <Link className="org-action" href="/team">
            ← Semua tim
          </Link>
          <div className="org-line">
            <div>
              <small>{org.title(active.parent)}</small>
              <h1>{active.name}</h1>
              <p>{active.description}</p>
            </div>
            <div className="flex flex-wrap gap-2">
              <button
                className="ui-button"
                onClick={() => open({ kind: "team", item: active })}
              >
                Edit Tim
              </button>
              <button
                className="ui-button ui-primary"
                onClick={() => {
                  add(!adding);
                  pick([]);
                  search("");
                }}
              >
                {adding ? "Kembali ke anggota" : "+ Tambah Anggota"}
              </button>
            </div>
          </div>
          <div className="org-stats">
            {["Anggota", "Hadir", "Izin / Cuti", "Belum absen"].map((x, i) => (
              <div key={x}>
                <span>
                  {x}
                  <b>
                    {
                      members(active).filter((w) => !i || w.attendance === x)
                        .length
                    }
                  </b>
                </span>
              </div>
            ))}
          </div>
          <div className="org-box org-line">
            <div>
              <small>Koordinator Tim</small>
              <strong className="block">
                {lead(active)?.name || "Belum ditentukan"}
              </strong>
            </div>
            {enabled && (
              <button
                className="ui-button"
                onClick={() => open({ kind: "team", item: active })}
              >
                Ganti Koordinator
              </button>
            )}
          </div>
          <h2 className="font-semibold">
            {adding ? "Pilih karyawan untuk ditambahkan" : "Anggota tim"}
          </h2>
        </>
      )}
      <div className="org-line">
        <input
          type="search"
          className="ui-input"
          aria-label="Cari"
          placeholder={
            people
              ? "Cari nama, ID, unit, atau jabatan"
              : "Cari nama tim atau unit"
          }
          value={q}
          onChange={(e) => search(e.target.value)}
        />
        {people ? (
          <>
            {selected.length > 0 && (
              <button className="org-action" onClick={() => pick([])}>
                Batal pilih
              </button>
            )}
            <button
              className="ui-button ui-primary"
              disabled={!selected.length}
              onClick={() => place(selected, adding ? active?.id : undefined)}
            >
              {adding ? "Tambahkan" : "Atur penempatan"} ({selected.length})
            </button>
          </>
        ) : (
          <>
            <select
              className="ui-input"
              aria-label="Cabang"
              value={branch}
              onChange={(e) => {
                setBranch(e.target.value);
                setDivision("");
              }}
            >
              <option value="">Semua cabang</option>
              {units
                .filter((u) => u.kind === "branch")
                .map((u) => (
                  <option key={u.id} value={u.id}>
                    {u.name}
                  </option>
                ))}
            </select>
            <select
              className="ui-input"
              aria-label="Divisi"
              value={division}
              onChange={(e) => setDivision(e.target.value)}
            >
              <option value="">Semua divisi</option>
              {units
                .filter(
                  (u) =>
                    u.kind === "division" && (!branch || branch === u.parent),
                )
                .map((u) => (
                  <option key={u.id} value={u.id}>
                    {org.title(u.id)}
                  </option>
                ))}
            </select>
            <select
              className="ui-input"
              aria-label="Koordinator"
              value={filter}
              onChange={(e) => setFilter(e.target.value)}
            >
              <option value="">Semua tim</option>
              <option value="yes">Dengan koordinator</option>
              <option value="no">Tanpa koordinator</option>
            </select>
            <button
              className="ui-button"
              aria-label={list ? "Tampilan kartu" : "Tampilan daftar"}
              onClick={() => toggle(!list)}
            >
              {list ? <LayoutGrid size={18} /> : <List size={18} />}
            </button>
          </>
        )}
      </div>
      {!people ? (
        <>
          <div className={list ? "space-y-3" : "org-cards"}>
            {teams.map((t) => {
              const group = members(t);
              return (
                <Link
                  className={"org-box org-card " + (list ? "org-line" : "")}
                  key={t.id}
                  href={"/team?id=" + t.id}
                >
                  <div className="org-identity">
                    <span className="org-icon team">
                      <UsersRound size={20} />
                    </span>
                    <div>
                      <strong>{t.name}</strong>
                      <small>{org.title(t.parent)}</small>
                    </div>
                  </div>
                  <p className={!lead(t) ? "text-amber-800" : ""}>
                    {lead(t)
                      ? "Koordinator · " + lead(t)?.name
                      : "Belum ada koordinator"}
                  </p>
                  <div>
                    <div className="flex flex-wrap items-center gap-2 mb-2">
                      {group.slice(0, 4).map((w) => (
                        <Avatar key={w.id} name={w.name} />
                      ))}
                      {group.length > 4 && (
                        <span className="org-icon">+{group.length - 4}</span>
                      )}
                    </div>
                    <small>
                      {group.length} anggota ·{" "}
                      {group.filter((w) => w.attendance === "Hadir").length}{" "}
                      hadir hari ini
                    </small>
                  </div>
                  <span className="org-action">Kelola Tim →</span>
                </Link>
              );
            })}
          </div>
          {!teams.length && (
            <div className="org-box">
              {units.some((u) => u.kind === "team") ? (
                "Tidak ada tim sesuai filter."
              ) : units.some((u) => u.kind === "division") ? (
                "Belum ada tim. Pilih Buat Tim untuk mulai."
              ) : (
                <Link className="org-action" href="/organization">
                  Buat cabang dan divisi terlebih dahulu →
                </Link>
              )}
            </div>
          )}
        </>
      ) : (
        <>
          <div className="org-box">
            {visible.map((w) => (
              <div key={w.id} className="org-worker">
                <label className="org-identity">
                  <input
                    type="checkbox"
                    checked={selected.includes(w.id)}
                    onChange={(e) =>
                      pick(
                        e.target.checked
                          ? [...selected, w.id]
                          : selected.filter((i) => i !== w.id),
                      )
                    }
                  />
                  <Avatar name={w.name} />
                  <span>
                    <strong>{w.name}</strong>
                    <small>{w.code}</small>
                    <AccountTag worker={w} />
                  </span>
                </label>
                <div>
                  {active && !adding
                    ? w.attendance
                    : org.title(w.unit) || "Belum ditempatkan"}
                  <small>{org.get(w.position)?.name || "Tanpa jabatan"}</small>
                </div>
                <div className="flex flex-wrap gap-2">
                  <button
                    className="ui-button"
                    onClick={() =>
                      place([w.id], adding ? active?.id : undefined)
                    }
                  >
                    {adding
                      ? "Tambah"
                      : w.unit
                        ? "Ubah penempatan"
                        : "Tempatkan"}
                  </button>
                  {active && !adding && (
                    <button
                      className="ui-button"
                      onClick={() => place([w.id], active.parent)}
                    >
                      Keluarkan
                    </button>
                  )}
                  <Link className="ui-button" href={"/users/" + w.id}>
                    Profil & Histori
                  </Link>
                </div>
              </div>
            ))}
            {!visible.length && (
              <p>
                {q
                  ? "Tidak ada hasil."
                  : active
                    ? adding
                      ? "Tidak ada kandidat lain."
                      : "Belum ada anggota. Pilih Tambah Anggota."
                    : tab === "empty"
                      ? "Semua karyawan sudah ditempatkan."
                      : "Belum ada karyawan aktif."}
              </p>
            )}
          </div>
          {enabled && !active && tab === "people" && (
            <details className="org-box">
              <summary>Penugasan langsung tanpa tim</summary>
              <Roster
                reload={() => reload("workers")}
                people={direct.map((w) => ({
                  ...w,
                  coordinator: w.direct,
                  lead: w.role === "fld_coord",
                }))}
              />
            </details>
          )}
        </>
      )}
    </>
  );
}
