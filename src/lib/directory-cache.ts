import type { Unit, Worker } from "./organization";

type Structure = { company: string; units: Omit<Unit, "lead">[] };
type ResponseData = Structure & {
  version?: string;
  workers: (Worker & { led_teams: string })[];
};
export type Snapshot = { company: string; units: Unit[]; workers: Worker[] };
type Entry = {
  scope: string;
  version: string;
  expires: number;
  data: Structure;
};
const KEY = "absenku:structure:v1";
const lifetime = 15 * 60_000;

// Whitelist structural fields only. Do not persist coordinator links, workers or attendance.
function project(data: Structure): Structure {
  if (typeof data.company !== "string" || !Array.isArray(data.units))
    throw Error("Invalid structure");
  const kinds: Record<string, string> = {
    branch: "",
    division: "branch",
    team: "division",
    position: "",
  };
  const index = new Map(data.units.map((u) => [u.id, u.kind]));
  if (index.size !== data.units.length) throw Error("Duplicate unit");
  return {
    company: data.company,
    units: data.units.map(({ id, name, parent, kind, code, description }) => {
      if (
        !id ||
        ![id, name, parent, kind, code, description].every(
          (v) => typeof v === "string",
        ) ||
        !Object.hasOwn(kinds, kind) ||
        (parent ? index.get(parent) : "") !== kinds[kind]
      )
        throw Error("Invalid unit");
      return { id, name, parent, kind, code, description };
    }),
  };
}

export class DirectoryCache {
  private structure?: Entry;
  private list = new Map<string, { expires: number; value: Snapshot }>();
  private pending = new Map<string, Promise<Snapshot>>();
  private generation = 0;
  private owner = "";
  private dropStorage() {
    try {
      window.sessionStorage.removeItem(KEY);
    } catch {
      /* storage may be blocked */
    }
  }
  clear(structure = true) {
    this.generation++;
    this.list.clear();
    this.pending.clear();
    if (structure) {
      this.structure = undefined;
      this.dropStorage();
    }
  }
  private restore(scope: string, version: string) {
    try {
      if (
        this.structure?.scope === scope &&
        this.structure.expires > Date.now()
      )
        return this.structure;
      const raw = JSON.parse(window.sessionStorage.getItem(KEY) || "null");
      if (!raw) return;
      if (
        raw.scope !== scope ||
        raw.version !== version ||
        !Number.isFinite(raw.expires) ||
        raw.expires <= Date.now() ||
        raw.expires > Date.now() + lifetime
      )
        throw Error("Stale");
      this.structure = {
        scope,
        version,
        expires: raw.expires,
        data: project(raw.data),
      };
      return this.structure;
    } catch {
      this.structure = undefined;
      this.dropStorage();
    }
  }
  async get(scope: string, version: string, area: string) {
    const owner = scope + ":" + version;
    if (this.owner !== owner) {
      this.clear(false);
      if (this.structure?.version !== version || this.structure.scope !== scope)
        this.structure = undefined;
      this.owner = owner;
    }
    const current = this.list.get(area);
    if (current && current.expires > Date.now()) return current.value;
    const active = this.pending.get(area);
    if (active) return active;
    const generation = this.generation;
    const stored = this.restore(scope, version);
    const promise = this.load(scope, version, area, stored, generation);
    this.pending.set(area, promise);
    try {
      return await promise;
    } finally {
      if (this.pending.get(area) === promise) this.pending.delete(area);
    }
  }
  private async load(
    scope: string,
    version: string,
    area: string,
    stored: Entry | undefined,
    generation: number,
  ) {
    const url =
      "/api/v1/admin/directory?area=" + area + (stored ? "&part=workers" : "");
    const res = await fetch(url, {
      cache: "no-store",
      headers: { "X-Absen-Scope": scope },
      signal: AbortSignal.timeout(20000),
    });
    if (!res.ok) {
      if (
        generation === this.generation &&
        (res.status === 401 || res.status === 403)
      )
        this.clear();
      throw Error(String(res.status));
    }
    const data: ResponseData = await res.json();
    if (generation !== this.generation) throw Error("Stale");
    const entry = stored ?? {
      scope,
      version: data.version ?? version,
      data: project(data),
      expires: Date.now() + lifetime,
    };
    if (!stored) {
      this.structure = entry;
      try {
        const raw = JSON.stringify(entry);
        if (raw.length <= 256000) window.sessionStorage.setItem(KEY, raw);
        else this.dropStorage();
      } catch {
        this.dropStorage();
      }
    }
    const leads = new Map<string, string>();
    for (const w of data.workers)
      if (w.led_teams)
        for (const id of w.led_teams.split(",")) leads.set(id, w.id);
    const units = entry.data.units.map((u) => ({
      ...u,
      lead: leads.get(u.id) ?? "",
    }));
    const value = { company: entry.data.company, units, workers: data.workers };
    this.list.set(area, {
      value,
      expires: Math.min(
        entry.expires,
        Date.now() + (area === "team" ? 30000 : 120000),
      ),
    });
    return value;
  }
}
export const directoryCache = new DirectoryCache();
