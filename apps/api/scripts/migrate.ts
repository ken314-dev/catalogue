import { SQL } from "bun";
import { readdir } from "node:fs/promises";
import { join } from "node:path";

// Applique, dans l'ordre, les fichiers de db/migrations/ qui n'ont pas encore été appliqués.
// Chaque fichier s'exécute dans une transaction : s'il échoue, rien n'est modifié.
const url = process.env.DATABASE_URL;
if (!url) {
  console.error("DATABASE_URL est absente. Copie apps/api/.env.example vers apps/api/.env puis renseigne l'adresse de ta base.");
  process.exit(1);
}

const dir = join(import.meta.dir, "..", "db", "migrations");
const files = (await readdir(dir)).filter((f) => f.endsWith(".sql")).sort();
const sql = new SQL(url);

try {
  await sql`create table if not exists schema_migrations (name text primary key, applied_at timestamptz not null default now())`;
  const done = new Set((await sql`select name from schema_migrations`).map((r: { name: string }) => r.name));

  let applied = 0;
  for (const file of files) {
    if (done.has(file)) {
      console.log(`  déjà appliquée : ${file}`);
      continue;
    }
    const content = await Bun.file(join(dir, file)).text();
    await sql.begin(async (tx) => {
      await tx.unsafe(content);
      await tx`insert into schema_migrations (name) values (${file})`;
    });
    console.log(`  appliquée      : ${file}`);
    applied++;
  }
  console.log(applied === 0 ? "Base déjà à jour." : `Terminé : ${applied} migration(s) appliquée(s).`);
} catch (err) {
  console.error("Échec de la migration :", err instanceof Error ? err.message : err);
  process.exitCode = 1;
} finally {
  await sql.close();
}
