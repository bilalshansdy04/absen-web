const { test } = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const ts = require("typescript");
const { DatabaseSync } = require("node:sqlite");
function load(file, stubs = {}) {
  const js = ts.transpileModule(fs.readFileSync("src/" + file, "utf8"), {
    compilerOptions: {
      target: ts.ScriptTarget.ES2022,
      module: ts.ModuleKind.CommonJS,
      jsx: ts.JsxEmit.ReactJSX,
      esModuleInterop: true,
    },
  }).outputText;
  const exports = {};
  new Function("require", "exports", js)(
    (key) => stubs[key] ?? require(key),
    exports,
  );
  return exports;
}
const model = load("lib/organization.ts");
test("branch, division and team form a path independent of job title", () => {
  const org = model.hierarchy([
    { id: "a", kind: "branch", name: "Surabaya" },
    { id: "b", parent: "a", kind: "division", name: "Operasional" },
    { id: "c", parent: "b", kind: "team", name: "Barat" },
    { id: "d", kind: "position", name: "Driver" },
  ]);
  assert.equal(org.title("c"), "Surabaya › Operasional › Barat");
  assert.equal(model.parentKind("team"), "division");
  assert.equal(model.parentKind("position"), null);
  assert.equal(org.title("d"), "Driver");
});
// Isolate the route from credentials and external services. PostgreSQL row locks are not exercised here.
test("create, transfer, reject stale placements, and roll back partial operations", async (t) => {
  const db = new DatabaseSync(":memory:");
  t.after(() => db.close());
  const schema = fs.readFileSync("schema.sql", "utf8");
  for (const table of [
    "users",
    "app_settings",
    "team_members",
    "organization_units",
    "employee_mobile_roles",
    "mobile_roles",
    "employee_organization",
    "team_coordinators",
    "organization_history",
    "attendance_logs",
    "staff_requests",
    "shifts",
    "attendance_sync",
    "notifications",
    "notification_targets",
    "notification_reads",
  ]) {
    const start = schema.indexOf("CREATE TABLE IF NOT EXISTS " + table + " (");
    assert.notEqual(start, -1);
    db.exec(schema.slice(start, schema.indexOf(";", start) + 1));
  }
  for (const line of schema.match(/ALTER TABLE organization_units .*;/g))
    db.exec(line.replace("IF NOT EXISTS ", ""));
  for (const [id, role] of [
    ["a", "fld_member"],
    ["b", "fld_member"],
    ["c", "fld_coord"],
    ["d", "fld_coord"],
  ])
    db.prepare(
      "INSERT INTO users(id,employee_code,full_name,password_hash,role_code) VALUES(?,?,?,'-',?)",
    ).run(id, id, id, role);
  db.exec("INSERT INTO team_members VALUES ('a','c')");
  let queries = 0;
  const execute = async (sql, args = []) => {
    queries++;
    if (typeof sql === "object") return execute(sql.sql, sql.args);
    if (sql.startsWith("LOCK TABLE")) return;
    sql = sql
      .replace(/ FOR SHARE( OF u)?/g, "")
      .replaceAll("::boolean", "")
      .replaceAll("COLLATE NOCASE", "");
    const rows = db
      .prepare(sql)
      .all(...args.map((a) => (typeof a === "boolean" ? Number(a) : a)));
    return { rows };
  };
  const stubs = {
    "@/lib/db": {
      ensureDb: async () => ({
        execute,
        transaction: async () => {
          db.exec("BEGIN");
          return { execute, commit: () => db.exec("COMMIT"), close: () => {} };
        },
      }),
    },
    "@/lib/auth": {
      requireRole: async () => ({
        user: { id: "admin", employee_code: "admin" },
      }),
    },
    "@/lib/features": { getFeatures: async () => ({ team: true }) },
    "@/lib/organization": model,
  };
  const { POST } = load("app/api/v1/admin/organization/route.ts", stubs);
  async function post(body, status = 200) {
    const res = await POST({ json: async () => body });
    const reply = await res.json();
    assert.equal(res.status, status, reply.error);
    return reply.id;
  }
  const create = (kind, parent, extra = {}) =>
    post({ action: "create", kind, name: kind, parent, ...extra });
  await post({ action: "company", name: "Contoh" });
  const branch = await create("branch");
  await post(
    { action: "create", kind: "team", name: "invalid", parent: branch },
    400,
  );
  const division = await create("division", branch);
  const people = [
    { id: "a", unit: "", position: "", direct: "c" },
    { id: "b", unit: "", position: "", direct: "" },
  ];
  const team = await create("team", division, { lead: "c", people });
  assert.equal(db.prepare("SELECT * FROM team_members").all().length, 0);
  const { directory } = load("lib/organization-data.ts", {
    "./db": stubs["@/lib/db"],
    "./time": { getAttendanceDateString: () => "2026-12-27" },
  });
  const data = await directory(false);
  db.exec(
    "INSERT INTO mobile_roles(id,name,permissions) VALUES('m','Pemantau Cabang','[]'); INSERT INTO employee_mobile_roles(user_id,primary_role_id) VALUES('a','m')",
  );
  const member = (await directory(true)).workers.find((w) => w.id === "a");
  queries = 0;
  const partial = await directory(true, true);
  assert.equal(queries, 1);
  assert.equal(partial.units.length, 0);
  assert.equal(partial.workers.find((w) => w.id === "c").led_teams, team);
  assert.equal(member.role, "fld_member");
  assert.equal(member.access, "Pemantau Cabang");
  assert.equal(member.position, "");
  assert.equal(data.company, "Contoh");
  assert.equal(data.workers.filter((w) => w.unit === team).length, 2);
  const list = () =>
    db
      .prepare("SELECT unit_id FROM employee_organization")
      .all()
      .map((r) => r.unit_id);
  assert.deepEqual(list(), [team, team]);
  await post({ action: "remove", id: team }, 400);
  const members = people.map((p) => ({ ...p, unit: team, direct: "" }));
  await post(
    { action: "assign", unit: division, people: [members[0], people[1]] },
    400,
  );
  assert.deepEqual(list(), [team, team]);
  await t.test(
    "job changes keep placement and access and reject stale assignments",
    async () => {
      const job = await create("position", null, { name: "Teknisi" });
      const assign = {
        action: "assign",
        unit: team,
        position: job,
        people: [members[0]],
      };
      await post(assign);
      const updated = (await directory(true)).workers.find((w) => w.id === "a");
      const { GET } = load("app/api/v1/attendance/status/route.ts", {
        ...stubs,
        "@/lib/auth": {
          requireRole: async () => ({
            user: { id: "a", role_code: "fld_member" },
          }),
          accountRoleLabel: () => "Karyawan",
        },
        "@/lib/mobile-roles": {
          monitoringScope: async () => null,
          readPrimaryMobileRoleName: async () => null,
        },
        "@/lib/time": {
          getAttendanceDateString: () => "2026-12-27",
          getWibIsoString: () => "",
        },
      });
      const status = await (
        await GET({ nextUrl: new URL("https://local.test/") })
      ).json();
      assert.deepEqual(status.user.organization, {
        company: "Contoh",
        branch: "branch",
        division: "division",
        team: "team",
        position_name: "Teknisi",
        coordinator: "c",
      });
      assert.equal(updated.unit, team);
      assert.equal(updated.position, job);
      assert.equal(updated.role, member.role);
      assert.equal(updated.access, member.access);
      await post({ ...assign, position: "" }, 400);
      await post({ action: "remove", id: job }, 400);
      await post({
        ...assign,
        position: "",
        people: [{ ...members[0], position: job }],
      });
      await post({ action: "remove", id: job });
      assert.deepEqual(list(), [team, team]);
    },
  );
  await post({ action: "rename", id: team, name: "Pagi", lead: "d" });
  const reports = load("lib/team-report.ts", {
    "./db": stubs["@/lib/db"],
    "./features": {},
    "./time": {},
    "./mobile-roles": {},
  });
  const report = (id) =>
    reports.teamMembers(id, "legacy", "2026-12-27", false, false);
  assert.equal((await report("c")).length, 0);
  assert.equal((await report("d")).length, 2);
  await post({ action: "assign", unit: division, people: members });
  assert.equal((await report("d")).length, 0);
  await post({ action: "remove", id: team });
  assert.equal(
    db.prepare("SELECT * FROM organization_history WHERE action='assign'").all()
      .length,
    6,
  );
});
