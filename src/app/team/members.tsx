import { useState } from "react";
import { hierarchy, type Worker, type Unit } from "@/lib/organization";
import { Avatar } from "@/components/RecordTools";

const types: Record<string, string> = {
  fld_member: "Karyawan",
  fld_coord: "Koordinator Tim",
  fld_office: "Staf Kantor",
};
export function AccountTag({ worker }: { worker: Worker }) {
  return (
    <span className="member-access">
      <span className={"member-kind " + worker.role}>
        {types[worker.role] ?? worker.role}
      </span>
      {worker.access && <small>Role akses · {worker.access}</small>}
    </span>
  );
}

export function Members({
  workers,
  units,
  lead,
  ids,
  pick,
}: {
  workers: Worker[];
  units: Unit[];
  lead: string;
  ids: string[];
  pick: (ids: string[]) => void;
}) {
  const [q, search] = useState(""),
    [role, setRole] = useState(""),
    [job, setJob] = useState(""),
    [where, setWhere] = useState("");
  const org = hierarchy(units);
  const visible = workers.filter(
    (w) =>
      w.id !== lead &&
      (!role || w.role === role) &&
      (!job || job === (w.position || "none")) &&
      (!where || (where === "placed") === !!w.unit) &&
      [
        w.name,
        w.code,
        w.access,
        types[w.role],
        org.title(w.unit),
        org.get(w.position)?.name,
      ]
        .join(" ")
        .toLowerCase()
        .includes(q.trim().toLowerCase()),
  );
  return (
    <>
      <div className="org-line">
        <strong>
          {ids.length} dipilih · {visible.length} ditampilkan
        </strong>
        {(role || job || where || q) && (
          <button
            className="org-action"
            onClick={() => {
              search("");
              setRole("");
              setWhere("");
              setJob("");
            }}
          >
            Hapus filter
          </button>
        )}
      </div>
      <input
        type="search"
        aria-label="Cari anggota"
        className="ui-input"
        placeholder="Cari nama, ID, atau role akses"
        value={q}
        onChange={(e) => search(e.target.value)}
      />
      <div className="member-filters">
        <select
          className="ui-input"
          aria-label="Jenis akun"
          value={role}
          onChange={(e) => setRole(e.target.value)}
        >
          <option value="">Semua jenis akun</option>
          {Object.entries(types)
            .filter(([id]) =>
              workers.some((w) => w.role === id && w.id !== lead),
            )
            .map(([id, label]) => (
              <option key={id} value={id}>
                {label}
              </option>
            ))}
        </select>
        <select
          className="ui-input"
          aria-label="Jabatan"
          value={job}
          onChange={(e) => setJob(e.target.value)}
        >
          <option value="">Semua jabatan</option>
          <option value="none">Tanpa jabatan</option>
          {units
            .filter((u) => u.kind === "position")
            .map((u) => (
              <option key={u.id} value={u.id}>
                {u.name}
              </option>
            ))}
        </select>
        <select
          className="ui-input"
          aria-label="Penempatan"
          value={where}
          onChange={(e) => setWhere(e.target.value)}
        >
          <option value="">Semua penempatan</option>
          <option value="placed">Sudah ditempatkan</option>
          <option value="none">Belum ditempatkan</option>
        </select>
      </div>
      <div className="member-rows">
        {visible.map((w) => (
          <label key={w.id} className="member-choice">
            <input
              type="checkbox"
              checked={ids.includes(w.id)}
              onChange={(e) =>
                pick(
                  e.target.checked
                    ? [...ids, w.id]
                    : ids.filter((id) => id !== w.id),
                )
              }
            />
            <span className="org-identity">
              <Avatar name={w.name} />
              <span>
                {w.name}
                <small>ID {w.code}</small>
              </span>
            </span>
            <AccountTag worker={w} />
            <span>
              {org.get(w.position)?.name || "Tanpa jabatan"}
              <small>{org.title(w.unit) || "Belum ditempatkan"}</small>
            </span>
          </label>
        ))}
        {!visible.length && <p>Tidak ada karyawan yang cocok.</p>}
      </div>
      <p>Anggota juga dapat ditambahkan setelah tim dibuat.</p>
    </>
  );
}
