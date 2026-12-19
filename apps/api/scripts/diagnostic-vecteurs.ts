// Diagnostic de la recherche par le sens sur ta base : chaque requête a 20 s maximum, rien n'est modifié.
// Lancer depuis apps/api :  bun scripts/diagnostic-vecteurs.ts
import { getDb } from "../src/core/db";

const sql = getDb();

async function step(label: string, run: () => Promise<unknown>) {
  const t = performance.now();
  try {
    const r = await run();
    console.log(`OK    ${label} (${Math.round(performance.now() - t)} ms)`);
    if (r !== undefined) console.log("      ", JSON.stringify(r));
  } catch (err) {
    console.log(`ERREUR ${label} (${Math.round(performance.now() - t)} ms) : ${(err as Error).message}`);
  }
}

// Chaque essai tourne dans sa propre transaction avec un délai maximum de 20 s (au lieu d'attendre indéfiniment).
const limited = <T>(fn: (tx: any) => Promise<T>) =>
  sql.begin(async (tx) => {
    await tx`set local statement_timeout = 20000`;
    return fn(tx);
  });

await step("version de la base et de pgvector", () => limited(async (tx) => ({ base: (await tx`select split_part(version(), ' ', 2) as v`)[0].v, pgvector: (await tx`select extversion from pg_extension where extname = 'vector'`)[0]?.extversion ?? "absent" })));
await step("nombre de passages et de vecteurs", () => limited(async (tx) => (await tx`select count(*)::int as passages, count(embedding)::int as vecteurs from chunks`)[0]));
await step("index sur chunks", () => limited(async (tx) => await tx`select c.relname as nom, x.indisvalid as valide, x.indisready as pret from pg_index x join pg_class c on c.oid = x.indexrelid where x.indrelid = 'chunks'::regclass`));
await step("réglages hnsw", () => limited(async (tx) => (await tx`select name, setting from pg_settings where name like 'hnsw.%' or name = 'statement_timeout'`)));
await step("connexions actives ou bloquées sur la base", () =>
  limited(async (tx) => await tx`select pid, state, wait_event_type, wait_event, round(extract(epoch from now() - xact_start))::int as secondes, left(regexp_replace(query, '\s+', ' ', 'g'), 90) as requete from pg_stat_activity where datname = current_database() and pid <> pg_backend_pid() and (state <> 'idle' or xact_start is not null)`),
);
await step("verrous en attente", () => limited(async (tx) => (await tx`select count(*)::int as en_attente from pg_locks where not granted`)[0]));
await step("plus proches voisins AVEC l'index", () =>
  limited(async (tx) => {
    const [row] = await tx`select embedding::text as v from chunks where embedding is not null limit 1`;
    if (!row) return "aucun vecteur";
    const r = await tx`select count(*)::int as n from (select id from chunks where embedding is not null order by embedding <=> ${row.v}::vector limit 300) s`;
    return r[0];
  }),
);
await step("plus proches voisins SANS l'index (calcul exact)", () =>
  limited(async (tx) => {
    const [row] = await tx`select embedding::text as v from chunks where embedding is not null limit 1`;
    if (!row) return "aucun vecteur";
    await tx`set local enable_indexscan = off`;
    await tx`set local enable_bitmapscan = off`;
    const r = await tx`select count(*)::int as n from (select id from chunks where embedding is not null order by (embedding <=> ${row.v}::vector) + 0 limit 300) s`;
    return r[0];
  }),
);
await step("plan choisi pour la recherche par le sens", () =>
  limited(async (tx) => {
    const [row] = await tx`select embedding::text as v from chunks where embedding is not null limit 1`;
    if (!row) return "aucun vecteur";
    const plan = await tx`explain select c.file_id from chunks c join files f on f.id = c.file_id where f.deleted_at is null and c.embedding is not null order by c.embedding <=> ${row.v}::vector limit 300`;
    return plan.map((p: Record<string, string>) => String(Object.values(p)[0]).replace(/\[[-0-9.,e]+\]/g, "[vecteur]").slice(0, 140)).slice(0, 10);
  }),
);
console.log("Fin du diagnostic.");
process.exit(0);
