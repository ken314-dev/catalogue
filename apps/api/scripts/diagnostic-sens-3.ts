// Diagnostic 3 : pourquoi la requête complète de la recherche par le sens est lente. Lecture seule, 30 s maximum par essai.
// Lancer depuis apps/api :  bun scripts/diagnostic-sens-3.ts
import { getDb } from "../src/core/db";
import { getEmbeddingProvider } from "../src/modules/indexing/embeddings";
import { semanticState } from "../src/modules/indexing/indexing.service";

const sql = getDb();

async function step(label: string, run: (tx: any) => Promise<unknown>) {
  const t = performance.now();
  try {
    const r = await sql.begin(async (tx) => {
      await tx`set local statement_timeout = 30000`;
      return run(tx);
    });
    console.log(`OK     ${label} (${Math.round(performance.now() - t)} ms)`);
    if (r !== undefined) console.log("      ", JSON.stringify(r));
  } catch (err) {
    console.log(`ERREUR ${label} (${Math.round(performance.now() - t)} ms) : ${(err as Error).message}`);
  }
}

await step("taille de la table chunks et de son index, lignes mortes", async (tx) =>
  (await tx`select pg_size_pretty(pg_relation_size('chunks')) as table_chunks, pg_size_pretty(pg_relation_size('chunks_embedding_idx')) as index_vecteurs, (select n_live_tup from pg_stat_user_tables where relname = 'chunks') as vivantes, (select n_dead_tup from pg_stat_user_tables where relname = 'chunks') as mortes, (select last_autovacuum::text from pg_stat_user_tables where relname = 'chunks') as dernier_nettoyage`)[0],
);

const [first] = await sql`select embedding::text as v from chunks where embedding is not null limit 1`;
const literal: string = first.v;

// La requête exacte de la recherche par le sens du site.
const full = (tx: any) => tx`
  with near as (
    select id, file_id, page, content, embedding <=> ${literal}::vector as dist
    from chunks
    where embedding is not null
    order by embedding <=> ${literal}::vector
    limit 300
  )
  select count(*)::int as n from (
    select n.file_id, f.title, n.page, n.content as snippet, 1 - n.dist as score
    from near n
    join files f on f.id = n.file_id and f.deleted_at is null
    left join categories cat on cat.id = f.category_id
    order by n.dist) z`;

await step("plan de la requête du site (sans l'exécuter)", async (tx) => {
  const plan = await tx`explain
    with near as (select id, file_id, page, content, embedding <=> ${literal}::vector as dist from chunks where embedding is not null order by embedding <=> ${literal}::vector limit 300)
    select n.file_id from near n join files f on f.id = n.file_id and f.deleted_at is null left join categories cat on cat.id = f.category_id order by n.dist`;
  return plan.map((p: Record<string, string>) => String(Object.values(p)[0]).replace(/\[[-0-9.,e]+\]/g, "[vecteur]").slice(0, 150)).slice(0, 14);
});
await step("A. requête du site telle quelle", async (tx) => (await full(tx))[0]);
await step("B. même requête, index des vecteurs désactivé (calcul exact)", async (tx) => {
  await tx`set local enable_indexscan = off`;
  await tx`set local enable_bitmapscan = off`;
  return (await full(tx))[0];
});

// Les mêmes étapes que searchMeaning, une par une, chacune chronométrée (délai maximum 60 s).
async function timed(label: string, run: () => Promise<unknown>) {
  const t = performance.now();
  let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    await Promise.race([run(), new Promise((_, rej) => (timer = setTimeout(() => rej(new Error("BLOQUÉ : pas de réponse après 60 s")), 60000)))]);
    console.log(`OK     ${label} (${Math.round(performance.now() - t)} ms)`);
  } catch (err) {
    console.log(`ERREUR ${label} (${Math.round(performance.now() - t)} ms) : ${(err as Error).message}`);
  } finally {
    clearTimeout(timer);
  }
}
await timed("C. requête du site, hors transaction", async () => full(sql));
await timed("D. état du modèle (semanticState)", semanticState);
const provider = getEmbeddingProvider();
if (provider) {
  await timed("E. calcul d'un vecteur, 1er appel", () => provider.embed(["budget et offrandes"], "query"));
  await timed("F. calcul d'un vecteur, 2e appel", () => provider.embed(["budget et offrandes"], "query"));
  await timed("G. calcul d'un vecteur, 3e appel", () => provider.embed(["les offrandes de la semaine"], "query"));
}
console.log("Fin du diagnostic 3.");
process.exit(0);
