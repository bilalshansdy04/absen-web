"use client";
import { useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { WorkspaceLink as Link } from "./WorkspaceLink";
import { UnitDetail } from "./UnitDetail";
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
  jobOnly?: boolean;
  job?: string;
  onSaved?: (id: string) => void;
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
  loadError,
  ...data
}: Data & {
  reload: Reload;
  refreshing: boolean;
  loadError?: string;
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
        ["teams", "Daftar Tim", "Tim"],
        ["people", "Penempatan Karyawan", "Penempatan"],
        [
          "empty",
          "Belum Ditempatkan (" + workers.filter((w) => !w.unit).length + ")",
          "Tanpa unit",
        ],
      ]
    : [
        ["chart", "Struktur Organisasi", "Struktur"],
        ["units", "Cabang & Divisi", "Unit"],
        ["jobs", "Jabatan", "Jabatan"],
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
          <nav
            className="org-tabs"
            aria-label={team ? "Menu tim" : "Menu organisasi"}
          >
            {tabs.map(([key, label, short]) => (
              <Link
                key={key}
                aria-current={tab === key ? "page" : undefined}
                href={"/" + area + "?tab=" + key}
              >
                <span className="org-tab-long">{label}</span>
                <span className="org-tab-short">{short}</span>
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
        <Structure
          key={tab}
          {...actions}
          tab={tab}
          refreshing={refreshing}
          loadError={loadError}
          revision={revision}
        />
      )}
      {task && (
        <Editor
          {...data}
          task={task}
          close={() => close()}
          saved={(id) => {
            task.onSaved?.(id);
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
  enabled,
  refreshing,
  loadError,
  revision,
  reload,
}: Actions & {
  tab: string;
  refreshing: boolean;
  loadError?: string;
  revision: number;
}) {
  const { app_name } = useBranding();
  const org = hierarchy(units);
  const [detailId, show] = useState("");
  const detail = org.get(detailId);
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
            show("");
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
      <button className="org-action" onClick={() => show(u.id)}>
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
              className="org-toggle"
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
          <button className="org-identity" onClick={() => show(u.id)}>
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
            <div className="org-zoom flex gap-2">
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
        <UnitDetail
          key={jobs ? detail.id + revision : detail.id}
          refreshing={refreshing}
          error={loadError}
          reload={reload}
          Icon={icons[detail.kind]}
          showJob={show}
          unit={detail}
          units={units}
          workers={workers}
          enabled={enabled}
          open={open}
          close={() => show("")}
        />
      )}
    </>
  );
}
