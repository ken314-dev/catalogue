// Diagnostic 2 : refait pas à pas la recherche par le sens, avec un délai maximum de 30 s par étape. Ne modifie rien.
// Lancer depuis apps/api :  bun scripts/diagnostic-sens.ts
import { getDb } from "../src/core/db";
import { getEmbeddingProvider } from "../src/modules/indexing/embeddings";
import { semanticState } from "../src/modules/indexing/indexing.service";
import { searchMeaning } from "../src/modules/indexing/search.service";

const sql = getDb();

async function step<T>(label: string, run: () => Promise<T>, maxMs = 30000): Promise<T | undefined> {
  const t = performance.now();
  let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    const r = await Promise.race([run(), new Promise<never>((_, rej) => (timer = setTimeout(() => rej(new Error(`BLOQUÉ : pas de réponse après ${maxMs / 1000} s`)), maxMs)))]);
    console.log(`OK     ${label} (${Math.round(performance.now() - t)} ms)`);
    return r;
  } catch (err) {
    console.log(`ERREUR ${label} (${Math.round(performance.now() - t)} ms) : ${(err as Error).message}`);
  } finally {
    clearTimeout(timer);
  }
}

const nearest = (literal: string) => sql`select count(*)::int as n from (select id from chunks where embedding is not null order by embedding <=> ${literal}::vector limit 300) s`;

const state = await step("1. état de la recherche par le sens", semanticState);
if (state) console.log("      ", JSON.stringify({ fournisseur: state.provider, modele: state.model, pret: state.ready, probleme: state.problem }));

const provider = getEmbeddingProvider();
const real = provider ? await step("2. calcul du vecteur de la question (le modèle se charge au premier appel)", () => provider.embed(["budget et offrandes"], "query"), 180000) : undefined;
if (real) console.log("      ", `${real[0].length} dimensions`);

// Vecteur de même forme que ceux des tests : presque tout à zéro.
const sparse = new Array(384).fill(0);
for (const i of [5, 77, 150, 301]) sparse[i] = 0.5;

if (real) await step("3. voisins les plus proches, vecteur réel, sans transaction", async () => (await nearest(JSON.stringify(real[0])))[0]);
await step("4. voisins les plus proches, vecteur creux, sans transaction", async () => (await nearest(JSON.stringify(sparse)))[0]);
await step("5. voisins les plus proches, vecteur creux, dans une transaction", async () => sql.begin(async (tx) => (await tx`select count(*)::int as n from (select id from chunks where embedding is not null order by embedding <=> ${JSON.stringify(sparse)}::vector limit 300) s`)[0]));
await step("6. recherche complète comme dans le site (searchMeaning)", async () => {
  const r = await searchMeaning("budget et offrandes", 5, 0);
  return { total: r.total, premier: r.hits[0]?.title ?? null };
}, 180000);
console.log("Fin du diagnostic 2.");
process.exit(0);
