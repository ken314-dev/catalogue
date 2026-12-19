import { getDb } from "../../core/db";
import { excerpt, getEmbeddingProvider, highlight, levelFor, plain, queryWords, semanticState, thresholdsFor, EmbeddingError, type Relevance } from "../indexing";

export type Passage = { page: number; content: string; via: "keywords" | "meaning" | "both"; score: number | null };

export type PassageSearch = {
  passages: Passage[]; // au plus 3, les plus utiles d'abord
  bestScore: number | null; // meilleure similarité (sens), si disponible
  level: Relevance | null;
  semantic: { available: boolean; notice: string | null };
};

// Les passages d'UN fichier qui expliquent le mieux pourquoi il répond à la question : mots trouvés et proximité de sens.
export async function bestPassages(fileId: string, q: string): Promise<PassageSearch> {
  const sql = getDb();
  const byId = new Map<string, Passage & { rank: number }>();

  // Mots : n'importe lequel des mots (on explique aussi les correspondances partielles).
  const words = queryWords(q).map((w) => w.replace(/[^a-z0-9]/g, "")).filter((w) => w.length >= 3);
  if (words.length > 0) {
    const tsquery = words.map((w) => `${w}:*`).join(" | ");
    const rows = await sql`
      select c.id, c.page, c.content, ts_rank_cd(c.tsv, to_tsquery('public.fr_unaccent', ${tsquery})) as rank
      from chunks c
      where c.file_id = ${fileId}::uuid and c.tsv @@ to_tsquery('public.fr_unaccent', ${tsquery})
      order by rank desc, c.position
      limit 3`;
    for (const r of rows) byId.set(r.id as string, { page: Number(r.page), content: r.content as string, via: "keywords", score: null, rank: Number(r.rank) });
  }

  // Sens : les passages du fichier les plus proches de la question.
  const state = await semanticState();
  let notice: string | null = null;
  let best: number | null = null;
  if (!state.enabled) notice = "La recherche par le sens est désactivée : explication fondée sur les mots seulement.";
  else if (!state.ready) notice = "La recherche par le sens n'est pas prête : explication fondée sur les mots seulement.";
  else {
    try {
      const vector = (await getEmbeddingProvider()!.embed([q], "query"))[0];
      const literal = JSON.stringify(vector);
      const rows = await sql`
        select c.id, c.page, c.content, 1 - (c.embedding <=> ${literal}::vector) as score
        from chunks c
        where c.file_id = ${fileId}::uuid and c.embedding is not null
        order by (c.embedding <=> ${literal}::vector) + 0
        limit 3`;
      const floor = thresholdsFor(state.provider ?? "local").min; // en dessous, comme dans la recherche : trop éloigné pour compter
      for (const r of rows) {
        const score = Number(r.score);
        if (!(score >= floor)) continue;
        best = best === null ? score : Math.max(best, score);
        const seen = byId.get(r.id as string);
        if (seen) {
          seen.via = "both";
          seen.score = score;
        } else byId.set(r.id as string, { page: Number(r.page), content: r.content as string, via: "meaning", score, rank: 0 });
      }
    } catch (err) {
      if (!(err instanceof EmbeddingError)) throw err;
      notice = `La recherche par le sens est indisponible (${err.message}) : explication fondée sur les mots seulement.`;
    }
  }

  const rank = (p: Passage & { rank: number }) => (p.via === "both" ? 2 : 0) + (p.score ?? 0) + Math.min(p.rank, 1) * 0.5;
  const passages = [...byId.values()].sort((a, b) => rank(b) - rank(a)).slice(0, 3).map(({ rank: _r, ...p }) => p);
  const level: Relevance | null = best !== null ? levelFor(best, thresholdsFor(state.provider ?? "local")) : passages.length > 0 ? "words" : null;
  return { passages, bestScore: best, level, semantic: { available: state.ready && notice === null, notice } };
}

// Extrait court, avec les mots de la question surlignés (repères privés, voir Highlighted côté site).
export const showable = (content: string, q: string) => highlight(excerpt(content, q, 320), q);
export { plain, queryWords };
