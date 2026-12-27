import { useState } from "react";
import Link from "@/components/ProgressLink";
import { Panel } from "@/components/RecordTools";
import { hierarchy, labels } from "@/lib/organization";
import type { Task, Data } from "./organization";

function Select({
  title,
  value,
  set,
  items,
  placeholder,
}: {
  title: string;
  value: string;
  set: (v: string) => void;
  items: { id: string; name: string }[];
  placeholder: string;
}) {
  return (
    <label>
      {title}
      <select
        className="ui-input"
        value={value}
        onChange={(e) => set(e.target.value)}
      >
        <option value="">{placeholder}</option>
        {items.map((u) => (
          <option key={u.id} value={u.id}>
            {u.name}
          </option>
        ))}
      </select>
    </label>
  );
}

export function Editor({
  company,
  task,
  units,
  workers,
  enabled,
  close,
  saved,
}: Data & { task: Task; close: () => void; saved: (id: string) => void }) {
  const { kind, item } = task;
  const org = hierarchy(units);
  const assign = kind === "assign",
    team = kind === "team",
    remove = kind === "remove",
    wizard = team && !item;
  const [ids, pick] = useState(task.selected || []);
  const chosen = workers.filter((w) => ids.includes(w.id));
  const single = assign && chosen.length === 1 ? chosen[0] : undefined;
  const path = org.path(
    task.target ?? task.parent ?? item?.parent ?? single?.unit ?? "",
  );
  const level = (k: string) => path.find((u) => u.kind === k)?.id || "";
  const [branch, setB] = useState(
      assign && !single && !task.target ? "pending" : level("branch"),
    ),
    [division, setD] = useState(level("division")),
    [group, setG] = useState(level("team"));
  const [position, setP] = useState(single?.position ?? "*");
  const [name, setName] = useState(
      kind === "company" ? company : item?.name || "",
    ),
    [description, setDesc] = useState(item?.description || ""),
    [code, setCode] = useState(item?.code || "");
  const [lead, setLead] = useState(item?.lead || ""),
    [q, search] = useState("");
  const [step, go] = useState(0),
    [busy, setBusy] = useState(false),
    [error, fail] = useState("");
  const dest = group || division || branch;
  const leads = workers.filter((w) => w.role === "fld_coord");
  const title =
    kind === "company"
      ? "Profil Perusahaan"
      : assign
        ? "Penempatan Karyawan"
        : remove
          ? "Hapus " + item?.name
          : (item ? "Edit " : team ? "Buat " : "Tambah ") + labels[kind];
  const steps = wizard
    ? ["Informasi", "Koordinator", "Anggota", "Tinjau"]
    : assign
      ? ["Penempatan", "Tinjau"]
      : ["Detail"];
  const last = step === steps.length - 1;
  const valid =
    remove ||
    (assign && branch !== "pending") ||
    (!!name.trim() &&
      (kind !== "division" || !!branch) &&
      (!team || !!division));
  const options = (type: string, parent?: string) =>
    units.filter((u) => u.kind === type && (!parent || u.parent === parent));
  const coord = (id: string) =>
    leads.find((w) => w.id === id)?.name || "Tanpa koordinator";
  async function save() {
    if (busy) return;
    setBusy(true);
    fail("");
    try {
      const res = await fetch("/api/v1/admin/organization", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action:
            kind === "company"
              ? "company"
              : remove
                ? "remove"
                : assign
                  ? "assign"
                  : item
                    ? "rename"
                    : "create",
          kind,
          id: item?.id,
          name,
          description,
          code,
          parent: team ? division : branch,
          lead,
          unit: dest,
          position: position === "*" ? undefined : position,
          people: chosen.map(({ id, unit, position, direct }) => ({
            id,
            unit,
            position,
            direct,
          })),
        }),
      });
      const result = await res.json();
      if (!res.ok) fail(result.error);
      else saved(result.id);
    } catch {
      fail("Periksa koneksi lalu muat ulang sebelum mencoba lagi.");
    } finally {
      setBusy(false);
    }
  }
  const coordinator = enabled ? (
    <>
      <Select
        title="Koordinator tim"
        items={leads.map((w) => ({ ...w, name: w.name + " · " + w.code }))}
        value={lead}
        set={(id) => {
          setLead(id);
          pick((old) => old.filter((x) => x !== id));
        }}
        placeholder="Tentukan nanti"
      />
      {!leads.length && (
        <p>
          Belum ada Koordinator Tim aktif. Atur jenis akun di{" "}
          <Link className="org-action" href="/users">
            Manajemen Akun
          </Link>
          .
        </p>
      )}
      {item && lead !== item.lead && (
        <p>
          Perubahan berlaku untuk semua anggota tim ini. Hak pantau tetap
          mengikuti Role & Akses.
        </p>
      )}
    </>
  ) : (
    <p>Pemantauan tim sedang dinonaktifkan.</p>
  );
  return (
    <Panel title={title} close={close} busy={busy}>
      <fieldset className="org-form" disabled={busy}>
        {steps.length > 1 && (
          <div className="org-tabs">
            {steps.map((x, i) => (
              <span key={x} aria-current={i === step ? "step" : undefined}>
                {i + 1}. {x}
              </span>
            ))}
          </div>
        )}
        {remove ? (
          <p>
            Hapus {item?.name} dari organisasi? Akun karyawan tetap tersimpan.
          </p>
        ) : (
          <>
            {step === 0 && (
              <>
                {assign && (
                  <strong>
                    {single?.name || chosen.length + " karyawan dipilih"}
                  </strong>
                )}
                {!assign && (
                  <label>
                    Nama {kind === "company" ? "perusahaan" : labels[kind]}
                    <input
                      className="ui-input"
                      maxLength={80}
                      value={name}
                      onChange={(e) => setName(e.target.value)}
                    />
                  </label>
                )}
                {item && item.parent && <p>{org.title(item.parent)}</p>}
                {!item && (team || assign || kind === "division") && (
                  <>
                    <Select
                      title="Cabang"
                      value={branch}
                      items={
                        branch === "pending"
                          ? [
                              {
                                id: "pending",
                                name: "Pilih tujuan penempatan",
                              },
                              ...options("branch"),
                            ]
                          : options("branch")
                      }
                      set={(v) => {
                        setB(v);
                        setD("");
                        setG("");
                      }}
                      placeholder={assign ? "Tanpa unit" : "Pilih cabang"}
                    />
                    {(team || assign) && branch && branch !== "pending" && (
                      <Select
                        title="Divisi"
                        value={division}
                        items={options("division", branch)}
                        set={(v) => {
                          setD(v);
                          setG("");
                        }}
                        placeholder={assign ? "Tanpa divisi" : "Pilih divisi"}
                      />
                    )}
                    {assign && division && (
                      <Select
                        title="Tim"
                        value={group}
                        items={options("team", division)}
                        set={setG}
                        placeholder="Tanpa tim"
                      />
                    )}
                    {(team || kind === "division") &&
                      (!options("branch").length ||
                        (team &&
                          branch &&
                          !options("division", branch).length)) && (
                        <Link className="org-action" href="/organization">
                          Lengkapi cabang dan divisi di Organisasi →
                        </Link>
                      )}
                  </>
                )}
                {kind === "company" ? (
                  <p>
                    Nama ini hanya tampil di bagan organisasi. Nama aplikasi
                    tidak berubah.
                  </p>
                ) : assign ? (
                  <>
                    <Select
                      title="Jabatan"
                      value={position}
                      set={setP}
                      placeholder="Tanpa jabatan"
                      items={[
                        ...(!single
                          ? [
                              {
                                id: "*",
                                name: "Pertahankan jabatan masing-masing",
                              },
                            ]
                          : []),
                        ...options("position"),
                      ]}
                    />
                    {group && (
                      <p>Koordinator · {coord(org.get(group)?.lead || "")}</p>
                    )}
                  </>
                ) : (
                  <>
                    {kind === "branch" && (
                      <label>
                        Kode cabang (opsional)
                        <input
                          className="ui-input"
                          maxLength={24}
                          value={code}
                          onChange={(e) => setCode(e.target.value)}
                        />
                      </label>
                    )}
                    <label>
                      {kind === "branch" ? "Alamat" : "Deskripsi"} (opsional)
                      <textarea
                        className="ui-input"
                        maxLength={300}
                        value={description}
                        onChange={(e) => setDesc(e.target.value)}
                      />
                    </label>
                    {team && item && coordinator}
                  </>
                )}
              </>
            )}
            {wizard && step === 1 && coordinator}
            {wizard && step === 2 && (
              <>
                <strong>
                  {ids.length} dipilih · Anggota bisa ditambahkan nanti
                </strong>
                <input
                  type="search"
                  className="ui-input"
                  placeholder="Cari nama atau ID"
                  value={q}
                  onChange={(e) => search(e.target.value)}
                />
                {workers
                  .filter(
                    (w) =>
                      w.id !== lead &&
                      (w.name + w.code).toLowerCase().includes(q.toLowerCase()),
                  )
                  .map((w) => (
                    <label key={w.id} className="org-check">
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
                      {w.name} · {w.code}
                      <small>
                        {org.title(w.unit) || "Belum ditempatkan"} ·{" "}
                        {org.get(w.position)?.name || "Tanpa jabatan"}
                      </small>
                    </label>
                  ))}
              </>
            )}
            {last && (assign || wizard) && (
              <>
                <div className="org-box">
                  <strong>
                    {org.title(dest) || "Tanpa unit"}
                    {wizard ? " › " + name : ""}
                  </strong>
                  <p>
                    {wizard
                      ? coord(lead)
                      : group
                        ? coord(org.get(group)?.lead || "")
                        : "Tanpa tim"}
                  </p>
                  <p>
                    {chosen.length} orang ·{" "}
                    {position === "*"
                      ? "Jabatan tetap"
                      : org.get(position)?.name || "Tanpa jabatan"}
                  </p>
                </div>
                {chosen.map((w) => (
                  <div key={w.id}>
                    <strong>
                      {w.name} · {w.code}
                    </strong>
                    <p>
                      Dari {org.title(w.unit) || "tanpa unit"} ·{" "}
                      {coord(w.direct || org.get(w.unit)?.lead || "")}
                    </p>
                    {w.direct && (wizard || (group && w.unit !== group)) ? (
                      <p className="text-amber-800">
                        Penugasan langsung diganti oleh koordinator tim.
                      </p>
                    ) : w.direct ? (
                      <p>Penugasan langsung dipertahankan.</p>
                    ) : null}
                  </div>
                ))}
              </>
            )}
          </>
        )}
        {ids.length > 500 && <p role="alert">Pilih maksimal 500 karyawan.</p>}
        {error && (
          <p role="alert" className="text-red-700">
            {error}
          </p>
        )}
        <div className="org-line">
          <button
            className="ui-button"
            onClick={() => (step ? go(step - 1) : close())}
          >
            {step ? "Kembali" : "Batal"}
          </button>
          <button
            className="ui-button ui-primary"
            disabled={!valid || (last && ids.length > 500)}
            onClick={() => (last ? save() : go(step + 1))}
          >
            {busy
              ? "Menyimpan…"
              : !last
                ? "Lanjut"
                : remove
                  ? "Hapus"
                  : wizard
                    ? "Buat Tim"
                    : "Simpan"}
          </button>
        </div>
      </fieldset>
    </Panel>
  );
}
