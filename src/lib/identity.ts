import { randomInt } from "node:crypto";
import type { getDb } from "./db";
type Client = Awaited<ReturnType<typeof getDb>>;

export function employeeId() {
  return String(randomInt(10_000_000_000)).padStart(10, "0");
}

export function validUsername(value: string) {
  return /^[a-z][a-z0-9]{5,15}$/.test(value) &&
    !["admin", "administrator", "system", "root", "superadmin"].includes(value);
}

export function usernameCandidate(name: string) {
  const parts = name.normalize("NFKD").replace(/\p{M}/gu, "").toLowerCase().match(/[a-z]+/g) ?? [];
  const first = parts[0] ?? "user";
  const last = parts.at(-1) ?? first;
  const letter = () => String.fromCharCode(randomInt(97, 123));
  const bases = [
    first, parts[1] ?? first, last, first.slice(0, 3) + last.slice(0, 3),
    Array.from({length: 5}, letter).join(""),
  ];
  return bases[randomInt(bases.length)].slice(0, 8).padEnd(3, "x") +
    String(randomInt(1_000)).padStart(3, "0");
}

export function isUniqueConflict(error: unknown) {
  return error instanceof Error && /UNIQUE constraint failed/i.test(error.message);
}

export async function suggestUsernames(db: Client, name: string) {
  const candidates = [...new Set(Array.from({length: 18}, () => usernameCandidate(name)))];
  const result = await db.execute({
    sql: `SELECT lower(employee_code) AS value FROM users WHERE lower(employee_code) IN (${candidates.map(() => "?")})
          UNION SELECT lower(username) FROM users WHERE lower(username) IN (${candidates.map(() => "?")})`,
    args: [...candidates, ...candidates],
  });
  const used = new Set(result.rows.map(row => String(row.value)));
  return candidates.filter(value => !used.has(value)).slice(0, 5);
}
