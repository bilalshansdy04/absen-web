import assert from "node:assert/strict";
import test from "node:test";
import { parseStorageReference } from "../src/lib/storage-ref.ts";

test("legacy photo IDs remain on Telegram after a provider switch", () => {
  assert.deepEqual(parseStorageReference("AgACAgQAAxkBAA"), { provider: "telegram", key: "AgACAgQAAxkBAA" });
});

test("new photos retain the provider used when uploaded", () => {
  const key = "presensi/66aee058-efab-444a-bbcd-424ae6489c13.jpg";
  assert.deepEqual(parseStorageReference(`r2:${key}`), { provider: "r2", key });
  assert.deepEqual(parseStorageReference(`s3:${key}`), { provider: "s3", key });
});

test("malformed cloud references cannot resolve to arbitrary objects", () => {
  assert.throws(() => parseStorageReference("r2:../../secret"));
  assert.throws(() => parseStorageReference("s3:presensi/other.svg"));
});
