import { expect, test } from "bun:test";
import { readdir } from "node:fs/promises";
import { join } from "node:path";

// Garde-fou : chaque table créée dans db/migrations/*.sql doit avoir la sécurité par ligne (RLS) activée.
test("toutes les tables ont la sécurité par ligne activée", async () => {
  const dir = join(import.meta.dir, "..", "db", "migrations");
  const files = (await readdir(dir)).filter((f) => f.endsWith(".sql"));
  const sql = (await Promise.all(files.map((f) => Bun.file(join(dir, f)).text()))).join("\n");

  const tables = [...sql.matchAll(/create table (?:if not exists )?(\w+)/gi)].map((m) => m[1]);
  const secured = [...sql.matchAll(/alter table (\w+)\s+enable row level security/gi)].map((m) => m[1]);

  expect(tables.length).toBeGreaterThan(0);
  expect(tables.filter((t) => !secured.includes(t))).toEqual([]);
});
