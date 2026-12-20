import assert from "node:assert/strict";
import test from "node:test";
import { decryptR2Credentials, encryptR2Credentials, validateR2Credentials } from "../src/lib/r2-credentials.ts";

const config = {
  endpoint: `https://${"a".repeat(32)}.r2.cloudflarestorage.com`,
  bucket: "presensi-photos",
  region: "auto",
  accessKeyId: "test-access-key",
  secretAccessKey: "test-secret-key",
};

test("R2 credentials are encrypted and require the same server key", () => {
  const old = process.env.STORAGE_ENCRYPTION_KEY;
  try {
    process.env.STORAGE_ENCRYPTION_KEY = "a".repeat(64);
    const encrypted = encryptR2Credentials(config);
    assert.equal(encrypted.includes(config.secretAccessKey), false);
    assert.deepEqual(decryptR2Credentials(encrypted), config);
    process.env.STORAGE_ENCRYPTION_KEY = "b".repeat(64);
    assert.throws(() => decryptR2Credentials(encrypted));
  } finally {
    if (old === undefined) delete process.env.STORAGE_ENCRYPTION_KEY;
    else process.env.STORAGE_ENCRYPTION_KEY = old;
  }
});

test("R2 endpoint rejects unrelated hosts and embedded credentials", () => {
  assert.throws(() => validateR2Credentials({ ...config, endpoint: "https://127.0.0.1" }));
  assert.throws(() => validateR2Credentials({ ...config, endpoint: `https://user:pass@${"a".repeat(32)}.r2.cloudflarestorage.com` }));
  assert.throws(() => validateR2Credentials({ ...config, endpoint: `https://${"a".repeat(32)}.r2.cloudflarestorage.com/other` }));
});
