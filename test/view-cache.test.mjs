import { test } from "node:test";
import assert from "node:assert/strict";
import { ViewCache } from "../src/lib/view-cache.ts";

test("same filter hits memory; different filters, expiry and writes fetch again", async (t) => {
  const cache = new ViewCache();
  let now = 100;
  t.mock.method(Date, "now", () => now);
  let calls = 0,
    misses = 0;
  t.mock.method(globalThis, "fetch", async () =>
    Response.json({ count: ++calls }),
  );
  const read = async (url) =>
    (
      await cache.read(url, new AbortController().signal, () => misses++, 30)
    ).json();
  assert.equal((await read("a")).count, 1);
  await read("b");
  assert.equal((await read("a")).count, 1);
  assert.equal(misses, 2);
  now += 31;
  assert.equal((await read("a")).count, 3);
  cache.clear();
  assert.equal((await read("a")).count, 4);
});
test("failed and aborted reads never populate cache; unauthorized clears existing entries", async (t) => {
  const cache = new ViewCache();
  let calls = 0,
    status = 200;
  t.mock.method(
    globalThis,
    "fetch",
    async () => new Response(String(++calls), { status }),
  );
  const read = (key, signal = new AbortController().signal) =>
    cache.read(key, signal, () => {}, 30000);
  await read("ok");
  status = 401;
  await read("protected");
  status = 200;
  await read("ok");
  await read("protected");
  assert.equal(calls, 4);
  const c = new AbortController();
  const request = read("slow", c.signal);
  c.abort();
  await assert.rejects(request);
  await read("slow");
  assert.equal(calls, 6);
});
