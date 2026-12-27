const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const test = require("node:test");
const ts = require("typescript");

test("ensureDb reads schema.sql using an absolute filesystem string before querying PostgreSQL", async (t) => {
  require.extensions[".ts"] = (module, filename) => {
    const { outputText } = ts.transpileModule(fs.readFileSync(filename, "utf8"), {
      compilerOptions: {
        module: ts.ModuleKind.CommonJS,
        target: ts.ScriptTarget.ES2022,
        esModuleInterop: true,
      },
    });
    module._compile(outputText, filename);
  };
  const read = t.mock.method(fs.promises, "readFile");
  const query = t.mock.method(require("pg").Pool.prototype, "query", async ({ text }) => ({
    rows: text.includes("COUNT(*)") ? [{ cnt: "1" }] : [],
    rowCount: 0,
  }));

  await require("../src/lib/db.ts").ensureDb();
  assert.deepEqual(read.mock.calls[0].arguments, [path.resolve("schema.sql"), "utf8"]);
  assert.match(query.mock.calls[1].arguments[0].text, /^CREATE TABLE IF NOT EXISTS users/i);
});

test("a new instance with a matching database revision skips schema replay and bootstrap", async (t) => {
  const file = require.resolve("../src/lib/db.ts");
  delete require.cache[file];
  const query = t.mock.method(require("pg").Pool.prototype, "query", async () => ({
    rows: [{ applied: 1 }], rowCount: 1,
  }));
  const { ensureDb } = require(file);
  await Promise.all([ensureDb(), ensureDb()]);
  assert.equal(query.mock.calls.length, 1);
  assert.match(query.mock.calls[0].arguments[0].text, /FROM absen_schema_versions/);
});
