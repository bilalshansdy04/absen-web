export const labels = {
  branch: "Cabang",
  division: "Divisi",
  team: "Tim",
  position: "Jabatan",
};
export type Kind = keyof typeof labels;
export type Unit = {
  id: string;
  kind: Kind;
  name: string;
  parent: string;
  lead: string;
  description: string;
  code: string;
};
export type Worker = {
  id: string;
  name: string;
  code: string;
  unit: string;
  position: string;
  role: string;
  access?: string;
  attendance: string;
  direct: string;
};
export const parentKind = (kind: Kind) =>
  kind === "division" ? "branch" : kind === "team" ? "division" : null;
export function hierarchy(units: Unit[]) {
  const index = new Map(units.map((u) => [u.id, u]));
  function path(id: string): Unit[] {
    const u = index.get(id);
    return u ? [...path(u.parent), u] : [];
  }
  return {
    get: (id: string) => index.get(id),
    path,
    title: (id: string) =>
      path(id)
        .map((u) => u.name)
        .join(" › "),
    children: (id: string) =>
      units.filter((u) => u.parent === id && u.kind !== "position"),
  };
}
