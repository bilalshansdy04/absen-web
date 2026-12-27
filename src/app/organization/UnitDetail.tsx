import { useState } from "react";
import {
  ArrowRight,
  BriefcaseBusiness,
  type LucideIcon,
  Pencil,
  Plus,
  Search,
  Trash2,
  UserPlus,
} from "lucide-react";
import { Avatar, Panel } from "@/components/RecordTools";
import { hierarchy, labels, type Unit } from "@/lib/organization";
import { AccountTag } from "../team/members";
import { WorkspaceLink } from "./WorkspaceLink";
import type { Actions } from "./organization";

type Props = Pick<
  Actions,
  "units" | "workers" | "enabled" | "open" | "reload"
> & {
  Icon: LucideIcon;
  showJob: (id: string) => void;
  refreshing: boolean;
  error?: string;
  unit: Unit;
  close: () => void;
};

export function UnitDetail({
  unit,
  units,
  workers,
  enabled,
  open,
  close,
  Icon,
  showJob,
  refreshing,
  error,
  reload,
}: Props) {
  const [query, search] = useState("");
  const [adding, setAdding] = useState(false);
  const [created, setCreated] = useState("");
  const org = hierarchy(units);
  const newJob = org.get(created);
  const job = unit.kind === "position";
  const team = unit.kind === "team";
  const lead = workers.find(
    (w) => w.id === unit.lead && w.role === "fld_coord",
  );
  const children = org.children(unit.id);
  const members = workers.filter((w) =>
    job
      ? w.position === unit.id
      : org.path(w.unit).some((u) => u.id === unit.id),
  );
  const blocked = members.length > 0 || children.length > 0;
  const positions = units.filter((u) => u.kind === "position");
  const filled = new Set(members.map((w) => w.position).filter(Boolean)).size;
  const vacancies = members.filter((w) => !w.position).length;
  const candidates = adding
    ? workers.filter((w) => w.position !== unit.id)
    : members;
  const term = query.trim().toLowerCase();
  const visible = term
    ? candidates.filter((w) =>
        [w.name, w.code, org.get(w.position)?.name, org.title(w.unit)]
          .join(" ")
          .toLowerCase()
          .includes(term),
      )
    : candidates;
  const toggle = () => {
    search("");
    setAdding(!adding);
  };
  return (
    <Panel title={"Detail " + labels[unit.kind]} close={close}>
      <div className="unit-detail">
        {error && (
          <div role="alert" className="org-line">
            {error}
            <button className="ui-button" onClick={() => void reload("all")}>
              Coba lagi
            </button>
          </div>
        )}
        {refreshing && <p role="status">Memperbarui data…</p>}
        <fieldset className="unit-content" disabled={refreshing || !!error}>
          <section className="unit-overview">
            <div className="org-identity">
              <span className={"org-icon " + unit.kind}>
                <Icon size={24} />
              </span>
              <div>
                {unit.parent && <small>{org.title(unit.parent)}</small>}
                <h3>{unit.name}</h3>
                {unit.code && <small>Kode {unit.code}</small>}
              </div>
            </div>
            {unit.description && <p>{unit.description}</p>}
            <dl className="unit-summary">
              {team && enabled && (
                <div>
                  <dt>Koordinator</dt>
                  <dd>{lead?.name || "Belum ditentukan"}</dd>
                </div>
              )}
              {!!children.length && (
                <div>
                  <dt>{unit.kind === "branch" ? "Divisi" : "Tim"}</dt>
                  <dd>{children.length}</dd>
                </div>
              )}
              <div>
                <dt>{team ? "Anggota" : "Karyawan"}</dt>
                <dd>{members.length} orang</dd>
              </div>
              {!job && (
                <div>
                  <dt>Jabatan terisi</dt>
                  <dd>{filled}</dd>
                </div>
              )}
            </dl>
            <div className="unit-actions">
              {unit.kind === "branch" ? (
                <button
                  className="ui-button ui-primary"
                  onClick={() => open({ kind: "division", parent: unit.id })}
                >
                  <Plus size={16} />
                  Tambah Divisi
                </button>
              ) : job ? (
                <button
                  className="ui-button ui-primary"
                  aria-pressed={adding}
                  onClick={toggle}
                >
                  <UserPlus size={16} />
                  {adding ? "Kembali ke daftar" : "Pilih karyawan"}
                </button>
              ) : (
                <WorkspaceLink
                  className="ui-button ui-primary"
                  href={
                    team ? "/team?id=" + unit.id : "/team?create=" + unit.id
                  }
                >
                  {team ? "Kelola Tim" : "Buat Tim"}
                  <ArrowRight size={16} />
                </WorkspaceLink>
              )}
              <button
                className="ui-button"
                onClick={() => {
                  close();
                  open({ kind: unit.kind, item: unit });
                }}
              >
                <Pencil size={16} />
                Edit
              </button>
              <button
                className="ui-button unit-remove"
                disabled={blocked}
                onClick={() => {
                  close();
                  open({ kind: "remove", item: unit });
                }}
              >
                <Trash2 size={16} />
                Hapus
              </button>
            </div>
            {blocked && (
              <small className="unit-hint">
                {job
                  ? "Lepaskan jabatan dari semua karyawan sebelum menghapusnya."
                  : children.length
                    ? "Pindahkan karyawan dan unit di bawahnya sebelum menghapus."
                    : "Pindahkan semua anggota sebelum menghapus " +
                      labels[unit.kind].toLowerCase() +
                      "."}
              </small>
            )}
          </section>
          <section className="unit-people">
            <div className="org-line">
              <div>
                <h3>
                  {adding
                    ? "Pilih penerima jabatan"
                    : job
                      ? "Pemegang jabatan"
                      : "Karyawan & jabatan"}
                </h3>
                {!job && vacancies > 0 && (
                  <small>{vacancies} orang belum memiliki jabatan</small>
                )}
              </div>
              <button
                className="ui-button"
                onClick={() =>
                  open({
                    kind: "position",
                    onSaved: job ? showJob : setCreated,
                  })
                }
              >
                <Plus size={16} />
                Tambah Jabatan
              </button>
            </div>
            {newJob && (
              <p role="status" className="unit-created">
                Jabatan <strong>{newJob.name}</strong> berhasil dibuat.
                {members.length > 0 &&
                  " Pilih karyawan di bawah untuk menetapkannya."}
              </p>
            )}
            {!job && !positions.length && (
              <p>
                Buat jabatan pertama, lalu pilih karyawan yang akan mengisinya.
              </p>
            )}
            {(adding || !!query || candidates.length > 5) && (
              <label className="org-find">
                <Search size={17} />
                <input
                  type="search"
                  aria-label="Cari karyawan"
                  placeholder="Cari nama, ID, unit, atau jabatan"
                  value={query}
                  onChange={(e) => search(e.target.value)}
                />
              </label>
            )}
            <ul>
              {visible.map((w) => (
                <li key={w.id}>
                  <div className="org-identity">
                    <Avatar name={w.name} />
                    <div>
                      <strong>{w.name}</strong>
                      <small>ID {w.code}</small>
                      <AccountTag worker={w} />
                    </div>
                  </div>
                  <div className="unit-position">
                    <strong>
                      {org.get(w.position)?.name || "Tanpa jabatan"}
                    </strong>
                    {!team && (
                      <small>{org.title(w.unit) || "Belum ditempatkan"}</small>
                    )}
                  </div>
                  <button
                    className="ui-button"
                    disabled={!positions.length}
                    onClick={() => {
                      open({
                        kind: "assign",
                        jobOnly: true,
                        selected: [w.id],
                        job: adding ? unit.id : newJob?.id,
                        onSaved: () => setCreated(""),
                      });
                    }}
                  >
                    <BriefcaseBusiness size={16} />
                    {adding
                      ? "Pilih"
                      : w.position
                        ? "Ubah jabatan"
                        : "Atur jabatan"}
                  </button>
                </li>
              ))}
            </ul>
            {!visible.length && (
              <p className="unit-empty">
                {term
                  ? "Tidak ada karyawan yang cocok."
                  : adding
                    ? "Tidak ada karyawan lain yang dapat dipilih."
                    : job
                      ? "Belum ada pemegang jabatan. Gunakan Pilih karyawan untuk mengisinya."
                      : team
                        ? "Belum ada anggota. Buka Kelola Tim untuk menambahkan karyawan."
                        : "Belum ada karyawan di unit ini."}
              </p>
            )}
          </section>
        </fieldset>
      </div>
    </Panel>
  );
}
