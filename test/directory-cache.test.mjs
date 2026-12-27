import { test } from "node:test";
import assert from "node:assert/strict";
import { DirectoryCache } from "../src/lib/directory-cache.ts";
const row = {
  id: "branch",
  parent: "",
  code: "SBY",
  kind: "branch",
  name: "Surabaya",
  description: "",
  lead: "private",
};
const sample = {
  company: "Perusahaan",
  units: [
    row,
    { ...row, id: "division", kind: "division", parent: "branch" },
    { ...row, id: "team", kind: "team", parent: "division" },
    { ...row, id: "job", kind: "position", name: "Admin Marketing" },
  ],
  workers: [
    {
      id: "private",
      led_teams: "team",
      name: "Ayu",
      attendance: "Hadir",
      access: "Private role",
    },
  ],
};
function setup(t) {
  const storage = new Map();
  globalThis.window = {
    sessionStorage: {
      getItem: (k) => storage.get(k),
      setItem: (k, v) => storage.set(k, v),
      removeItem: (k) => storage.delete(k),
    },
  };
  t.after(() => {
    delete globalThis.window;
  });
  const urls = [];
  t.mock.method(globalThis, "fetch", async (url) => {
    urls.push(url);
    return Response.json(
      url.includes("part=workers") ? { workers: sample.workers } : sample,
    );
  });
  return { storage, urls };
}
test("shared structure survives a reload, worker and coordinator data never enter storage", async (t) => {
  const { storage, urls } = setup(t);
  const cache = new DirectoryCache();
  const a = () => cache.get("admin", "1", "organization");
  await Promise.all([a(), a(), a()]);
  await a();
  assert.equal(urls.length, 1);
  const saved = [...storage.values()][0];
  assert.doesNotMatch(
    saved,
    /private|Ayu|Hadir|access|led_teams|workers|lead/i,
  );
  assert.match(saved, /Admin Marketing/);
  await cache.get("admin", "1", "team");
  const next = await new DirectoryCache().get("admin", "1", "team");
  assert.equal(next.units.find((u) => u.kind === "team").lead, "private");
  assert.deepEqual(
    urls.map((url) => url.includes("part=workers")),
    [false, true, true],
  );
});
test("TTL, account, version and invalidation control reuse", async (t) => {
  const { storage, urls } = setup(t);
  const cache = new DirectoryCache();
  let now = 1;
  t.mock.method(Date, "now", () => now);
  const load = (scope = "admin", version = "1") =>
    cache.get(scope, version, "team");
  await load();
  now += 31000;
  await load();
  assert.match(urls.at(-1), /part=workers/);
  now += 900000;
  await load();
  await load("admin", "2");
  await load("other", "2");
  assert.equal(urls.filter((url) => !url.includes("part")).length, 4);
  cache.clear();
  assert.equal(storage.size, 0);
});
test("storage corruption and disabled storage fall back to network and memory", async (t) => {
  const { storage, urls } = setup(t);
  await new DirectoryCache().get("a", "v", "team");
  const key = [...storage.keys()][0];
  storage.set(key, "{");
  await new DirectoryCache().get("a", "v", "team");
  const corrupt = JSON.parse(storage.get(key));
  corrupt.data.units[0].parent = "team";
  storage.set(key, JSON.stringify(corrupt));
  await new DirectoryCache().get("a", "v", "team");
  Object.defineProperty(window, "sessionStorage", {
    get() {
      throw Error("denied");
    },
  });
  const cache = new DirectoryCache();
  await cache.get("a", "v", "team");
  await cache.get("a", "v", "team");
  assert.equal(urls.length, 4);
  assert.ok(urls.every((url) => !url.includes("part=workers")));
});
test("logout prevents a pending response from repopulating session storage", async (t) => {
  const { storage } = setup(t);
  const cache = new DirectoryCache();
  const pending = cache.get("admin", "1", "team");
  cache.clear();
  await assert.rejects(pending, /Stale/);
  assert.equal(storage.size, 0);
});

test("a fresh server revision survives worker refreshes on the same page", async (t) => {
  const { urls } = setup(t);
  const cache = new DirectoryCache();
  fetch.mock.mockImplementationOnce(async () =>
    Response.json({ ...sample, version: "2" }),
  );
  await cache.get("admin", "1", "team");
  cache.clear(false);
  await cache.get("admin", "1", "team");
  assert.match(urls.at(-1), /part=workers/);
  await cache.get("admin", "3", "team");
  assert.doesNotMatch(urls.at(-1), /part=workers/);
});
