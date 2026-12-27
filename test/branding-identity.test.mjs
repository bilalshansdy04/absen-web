import assert from "node:assert/strict";
import test from "node:test";
import { readFile } from "node:fs/promises";
import { DEFAULT_APP_NAME, faviconUrl } from "../src/lib/branding-identity.ts";

test("default branding uses Absenku and a multi-size favicon", async () => {
  assert.equal(DEFAULT_APP_NAME, "Absenku");
  const url = faviconUrl({ logo_url: null, updated_at: null });
  assert.equal(url.split("?")[0], "/favicon.ico");
  const ico = await readFile(new URL("../public/favicon.ico", import.meta.url));
  assert.equal(ico.readUInt16LE(2), 1);
  const sizes = Array.from({ length: ico.readUInt16LE(4) }, (_, i) => ico[6 + i * 16]);
  assert.ok(sizes.includes(16) && sizes.includes(32));
});

test("a custom logo takes precedence and carries its version", () => {
  const url = faviconUrl({ logo_url: "/api/v1/branding/logo", updated_at: "14:30" });
  assert.equal(url, "/api/v1/branding/logo?v=14%3A30");
});
