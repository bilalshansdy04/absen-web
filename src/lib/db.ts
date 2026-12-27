import pg from "pg";
import bcrypt from "bcryptjs";
import crypto from "crypto";
import { readFile } from "node:fs/promises";
import path from "node:path";
import { usernameCandidate } from "./identity";

const { Pool } = pg;
export type Row = Record<string, unknown>;
export type Query = string | { sql: string; args?: unknown[] };
export interface DbResult { rows: Row[]; rowsAffected: number; }
function convert(sql: string) {
  return sql.replace(/datetime\('now'\)/gi, "CURRENT_TIMESTAMP")
    .replace(/strftime\('%Y-%m-%dT%H:%M:%fZ',\s*'now'\)/gi, "CURRENT_TIMESTAMP")
    .replace(/INSERT\s+OR\s+IGNORE/gi, "INSERT")
    .replace(/\s+COLLATE\s+NOCASE/gi, "");
}
function pgQuery(sql: string, args: unknown[] = []) {
  let i = 0;
  return { text: convert(sql).replace(/\?/g, () => `$${++i}`), values: args as unknown[] };
}
class Tx {
  constructor(private client: pg.PoolClient) {}
  async execute(q: Query, positionalArgs: unknown[] = []): Promise<DbResult> { const r = await this.client.query(pgQuery(typeof q === "string" ? q : q.sql, typeof q === "string" ? positionalArgs : q.args)); return { rows: r.rows, rowsAffected: r.rowCount ?? 0 }; }
  async batch(queries: Query[], _mode?: string) { return Promise.all(queries.map(q => this.execute(q))); }
  async commit() { await this.client.query("COMMIT"); }
  async close() { this.client.release(); }
}
class Db {
  constructor(private pool: pg.Pool) {}
  async execute(q: Query, positionalArgs: unknown[] = []): Promise<DbResult> { const r = await this.pool.query(pgQuery(typeof q === "string" ? q : q.sql, typeof q === "string" ? positionalArgs : q.args)); return { rows: r.rows, rowsAffected: r.rowCount ?? 0 }; }
  async executeMultiple(sql: string) { for (const statement of sql.split(/;\s*(?:\r?\n|$)/).map(s => s.trim()).filter(Boolean)) await this.execute(statement); }
  async batch(queries: Query[], _mode?: string) { return Promise.all(queries.map(q => this.execute(q))); }
  async transaction(_mode?: string) { const c = await this.pool.connect(); await c.query("BEGIN"); return new Tx(c); }
}
let clientInstance: Db | null = null;
let initPromise: Promise<void> | null = null;
export function getDb(): Db { if (!clientInstance) clientInstance = new Db(new Pool({ connectionString: process.env.DATABASE_URL || "postgresql://postgres@localhost:5432/absen" })); return clientInstance; }
function getDefaultPassword() { return "jatim123"; }
export async function ensureDb(): Promise<Db> {
  const db = getDb();
  if (!initPromise) initPromise = (async () => {
    const schema = await readFile(path.join(process.cwd(), "schema.sql"), "utf8");
    // A warm instance shares initPromise. A new instance checks the applied schema once.
    const version = crypto.createHash("sha256").update(schema.replaceAll("\r\n", "\n")).digest("hex");
    const applied = await db.execute("SELECT 1 FROM absen_schema_versions WHERE version = ?", [version])
      .catch((error: {code?: string}) => {
        if (error.code === "42P01") return { rows: [] };
        throw error;
      });
    if (applied.rows.length) return;
    await db.executeMultiple(schema);
    await db.execute("CREATE UNIQUE INDEX IF NOT EXISTS users_username_unique ON users(lower(username))");
    const existing = await db.execute("SELECT COUNT(*) AS cnt FROM users");
    if (Number(existing.rows[0]?.cnt ?? 0) === 0) {
      const hash = await bcrypt.hash(getDefaultPassword(), 10);
      await db.execute({ sql: `INSERT INTO users (id, employee_code, full_name, password_hash, role_code, is_first_login, is_active, created_by) VALUES (?, ?, ?, ?, 'sys_custodian', 1, 1, 'SYSTEM')`, args: [crypto.randomUUID(), (process.env.SEED_CUSTODIAN_CODE || "CUST-001").trim().toUpperCase(), (process.env.SEED_CUSTODIAN_NAME || "System Custodian").trim(), hash] });
    }
    const without = await db.execute("SELECT id, full_name FROM users WHERE username IS NULL");
    for (const row of without.rows) await db.execute({ sql: "UPDATE users SET username=? WHERE id=? AND username IS NULL", args: [usernameCandidate(String(row.full_name)), row.id] });
    await db.execute("INSERT INTO absen_schema_versions(version) VALUES (?) ON CONFLICT DO NOTHING", [version]);
  })().catch(e => { initPromise = null; throw e; });
  await initPromise; return db;
}
