"use client";
import { useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { WorkspaceLink as Link } from "./WorkspaceLink";
import { Panel } from "@/components/RecordTools";
import { notify } from "@/components/Feedback";
import { useBranding } from "@/components/BrandingProvider";
import {
  Building2,
  Layers,
  UsersRound,
  BriefcaseBusiness,
  ChevronRight,
  ChevronDown,
  Plus,
  Minus,
  Maximize,
  RefreshCw,
  Network,
  List,
  Search,
} from "lucide-react";
import {
  hierarchy,
  labels,
  type Unit,
  type Kind,
  type Worker,
} from "@/lib/organization";
import { Editor } from "./editor";
import { Teams } from "../team/teams";
import "./workspace.css";

export type Task = {
  kind: Kind | "company" | "assign" | "remove";
  item?: Unit;
  parent?: string;
  selected?: string[];
  target?: string;
};
export type Data = {
  company: string;
  units: Unit[];
  workers: Worker[];
  enabled: boolean;
};
type Reload = (mode: "all" | "workers") => Promise<void>;
export type Actions = Data & { reload: Reload; open: (task: Task) => void };
export const icons = {
  branch: Building2,
  division: Layers,
  team: UsersRound,
  position: BriefcaseBusiness,
};
export function Workspace({
  area,
  params,
  reload,
  refreshing,
  ...data
}: Data & {
  reload: Reload;
  refreshing: boolean;
  area: string;
  params: Record<string, string | undefined>;
}) {
  const { units, workers } = data;
  const router = useRouter();
  const [revision, revise] = useState(0);

  const placed = workers.find((w) => w.code === params.place);
  const [task, open] = useState<Task | null>(
    placed
      ? { kind: "assign", selected: [placed.id] }
      : params.create
        ? { kind: "team", parent: params.create }
        : null,
  );
  const team = area === "team";
  const current = useSearchParams();
  const tab = current.get("tab") || (team ? "teams" : "chart");
  const tabs = team
    ? [
        ["teams", "Daftar Tim"],
        ["people", "Penempatan Karyawan"],
        [
          "empty",
          "Belum Ditempatkan (" + workers.filter((w) => !w.unit).length + ")",
        ],
      ]
    : [
        ["chart", "Struktur Organisasi"],
        ["units", "Cabang & Divisi"],
        ["jobs", "Jabatan"],
      ];
  const active = units.find(
    (u) => u.kind === "team" && u.id === current.get("id"),
  );
  const actions = { ...data, open, reload };
  const close = (to?: string, saved = false) => {
    open(null);
    const url =
      to ||
      (current.has("create") || current.has("place")
        ? "/team" + (current.has("place") ? "?tab=people" : "")
        : "");
    if (url) {
      if (url.split("?")[0] !== location.pathname) {
        router.replace(url);
        return;
      }
      window.history.replaceState(null, "", url);
    }
    if (saved) void reload(task?.kind === "assign" ? "workers" : "all");
  };
  return (
    <section className="records org space-y-5">
      {refreshing && <span role="progressbar" className="ui-progress" />}
      {!active && (
        <>
          <header className="org-line">
            <div>
              <h1>{team ? "Kelola Tim" : "Organisasi"}</h1>
              <p>
                {team
                  ? "Atur penempatan, anggota, dan koordinator."
                  : "Susun cabang dan divisi perusahaan, lalu kelola tim di dalamnya."}
              </p>
            </div>
            {team && tab !== "teams" ? null : (
              <button
                className="ui-button ui-primary flex gap-2 justify-center items-center"
                onClick={() =>
                  open({
                    kind: team
                      ? "team"
                      : tab === "jobs"
                        ? "position"
                        : "branch",
                  })
                }
              >
                <Plus size={17} />
                {team
                  ? "Buat Tim"
                  : tab === "jobs"
                    ? "Tambah Jabatan"
                    : "Tambah Cabang"}
              </button>
            )}
          </header>
          <nav className="org-tabs">
            {tabs.map(([key, label]) => (
              <Link
                key={key}
                aria-current={tab === key ? "page" : undefined}
                href={"/" + area + "?tab=" + key}
              >
                {label}
              </Link>
            ))}
            <button
              type="button"
              className="ml-auto px-2"
              aria-label="Perbarui data"
              title="Perbarui data"
              disabled={refreshing}
              onClick={() => void reload("all")}
            >
              <RefreshCw
                size={17}
                className={refreshing ? "motion-safe:animate-spin" : ""}
              />
            </button>
          </nav>
        </>
      )}
      {team ? (
        <Teams
          key={tab + (active?.id ?? "") + revision}
          {...actions}
          active={active}
          tab={tab}
        />
      ) : (
        <Structure key={tab} {...actions} tab={tab} />
      )}
      {task && (
        <Editor
          {...data}
          task={task}
          close={() => close()}
          saved={(id) => {
            revise((n) => n + 1);
            notify("Perubahan tersimpan.");
            close(
              task.kind === "team"
                ? "/team?id=" + id
                : task.kind === "remove" && active
                  ? "/team"
                  : undefined,
              true,
            );
          }}
        />
      )}
    </section>
  );
}

function Structure({
  company,
  units,
  workers,
  open,
  tab,
}: Actions & { tab: string }) {
  const { app_name } = useBranding();
  const org = hierarchy(units);
  const [detail, show] = useState<Unit | null>(null);
  const [query, search] = useState("");
  const [fold, setFold] = useState<string[]>([]);
  const [zoom, setZoom] = useState(1);
  const chart = tab === "chart",
    jobs = tab === "jobs";
  const counts = new Map<string, number>();
  for (const w of workers)
    for (const id of [...org.path(w.unit).map((u) => u.id), w.position])
      counts.set(id, (counts.get(id) || 0) + 1);
  const matches = (u: Unit) =>
    org.title(u.id).toLowerCase().includes(query.trim().toLowerCase());
  const visible = new Set(
    units.filter(matches).flatMap((u) => org.path(u.id).map((t) => t.id)),
  );
  function next(u: Unit) {
    if (u.kind === "branch")
      return (
        <button
          className="org-action"
          onClick={() => {
            show(null);
            open({ kind: "division", parent: u.id });
          }}
        >
          + Tambah Divisi
        </button>
      );
    if (u.kind === "division")
      return (
        <Link className="org-action" href={"/team?create=" + u.id}>
          + Buat Tim
        </Link>
      );
    if (u.kind === "team")
      return (
        <Link className="org-action" href={"/team?id=" + u.id}>
          Kelola Tim →
        </Link>
      );
    return (
      <button className="org-action" onClick={() => show(u)}>
        Detail →
      </button>
    );
  }
  function node(u: Unit): React.ReactNode {
    const Icon = icons[u.kind],
      kids = org.children(u.id).filter((c) => visible.has(c.id)),
      collapsed = fold.includes(u.id) && !query;
    const lead = workers.find((w) => w.id === u.lead);
    return (
      <li key={u.id}>
        <div className="org-node">
          {chart && kids.length > 0 && (
            <button
              aria-label={"Buka atau tutup " + u.name}
              aria-expanded={!collapsed}
              onClick={() =>
                setFold(
                  collapsed
                    ? fold.filter((id) => id !== u.id)
                    : [...fold, u.id],
                )
              }
            >
              {collapsed ? (
                <ChevronRight size={18} />
              ) : (
                <ChevronDown size={18} />
              )}
            </button>
          )}
          <button className="org-identity" onClick={() => show(u)}>
            <span className={"org-icon " + u.kind}>
              <Icon size={19} />
            </span>
            <span>
              <small>
                {labels[u.kind]}
                {!chart && u.parent ? " · " + org.title(u.parent) : ""}
              </small>
              <strong>{u.name}</strong>
            </span>
          </button>
          <small>
            {u.kind === "team"
              ? (lead?.name || "Tanpa koordinator") + " · "
              : ""}
            {counts.get(u.id) || 0} orang
          </small>
          {next(u)}
        </div>
        {chart && !collapsed && kids.length > 0 && <ul>{kids.map(node)}</ul>}
      </li>
    );
  }
  const roots = units.filter((u) =>
    jobs
      ? u.kind === "position" && matches(u)
      : chart
        ? u.kind === "branch" && visible.has(u.id)
        : ["branch", "division"].includes(u.kind) && matches(u),
  );
  return (
    <>
      {chart && (
        <div className="org-stats">
          {(Object.keys(labels) as Kind[]).map((k) => {
            const Icon = icons[k];
            return (
              <Link
                key={k}
                href={
                  k === "team"
                    ? "/team"
                    : k === "position"
                      ? "/organization?tab=jobs"
                      : "/organization?tab=units"
                }
              >
                <span className={"org-icon " + k}>
                  <Icon size={20} />
                </span>
                <span>
                  {labels[k]}
                  <b>{units.filter((u) => u.kind === k).length}</b>
                </span>
              </Link>
            );
          })}
        </div>
      )}
      <div className="org-box">
        <div className="org-line">
          <label className="org-find">
            <Search size={17} />
            <input
              type="search"
              placeholder={jobs ? "Cari jabatan" : "Cari dalam struktur"}
              value={query}
              onChange={(e) => search(e.target.value)}
            />
          </label>
          {chart ? (
            <div className="flex gap-2">
              {[
                [Minus, "Perkecil"],
                [Maximize, "Ukuran awal"],
                [Plus, "Perbesar"],
              ].map(([Icon, label], i) => (
                <button
                  key={String(label)}
                  aria-label={String(label)}
                  className="ui-button"
                  onClick={() =>
                    setZoom(
                      i === 1
                        ? 1
                        : Math.min(
                            1.4,
                            Math.max(0.7, zoom + (i === 0 ? -0.1 : 0.1)),
                          ),
                    )
                  }
                >
                  <Icon size={16} />
                </button>
              ))}
              <Link className="ui-button" href="/organization?tab=units">
                <List size={16} /> Daftar
              </Link>
            </div>
          ) : (
            !jobs && (
              <button
                className="ui-button"
                onClick={() => open({ kind: "division" })}
              >
                + Tambah Divisi
              </button>
            )
          )}
        </div>
        <div className={chart ? "org-tree" : "org-list"}>
          <div style={{ zoom: chart ? zoom : 1 }}>
            {chart && (
              <div className="org-root">
                <Network size={21} />
                <strong>{company || app_name}</strong>
                <button
                  className="text-xs underline"
                  onClick={() => open({ kind: "company" })}
                >
                  {company ? "Edit nama" : "Atur nama perusahaan"}
                </button>
                <span>{workers.length} orang</span>
              </div>
            )}
            <ul>{roots.map(node)}</ul>
            {!roots.length && (
              <p className="p-6 text-center">
                {query
                  ? "Tidak ada hasil yang cocok."
                  : jobs
                    ? "Tambahkan jabatan pertama, misalnya Driver."
                    : "Mulai dengan menambahkan cabang, misalnya Kantor Pusat."}
              </p>
            )}
          </div>
        </div>
      </div>
      {detail && (
        <Panel title={labels[detail.kind]} close={() => show(null)}>
          <div className="space-y-4">
            <h2 className="text-xl font-bold">{org.title(detail.id)}</h2>
            <p>
              {detail.code} {detail.description}
            </p>
            <div className="flex gap-2 flex-wrap">
              <button
                className="ui-button"
                onClick={() => {
                  open({ kind: detail.kind, item: detail });
                  show(null);
                }}
              >
                Edit
              </button>
              {detail.kind !== "position" && next(detail)}
              <button
                className="ui-button text-red-700"
                disabled={
                  !!counts.get(detail.id) || !!org.children(detail.id).length
                }
                onClick={() => {
                  open({ kind: "remove", item: detail });
                  show(null);
                }}
              >
                Hapus
              </button>
            </div>
            {(!!counts.get(detail.id) || !!org.children(detail.id).length) && (
              <p>
                Pindahkan karyawan dan bagian di bawahnya sebelum menghapus.
              </p>
            )}
            {workers
              .filter(
                (w) =>
                  w.position === detail.id ||
                  org.path(w.unit).some((v) => v.id === detail.id),
              )
              .map((w) => (
                <p key={w.id}>
                  {w.name} · {w.code}
                </p>
              ))}
          </div>
        </Panel>
      )}
    </>
  );
}
