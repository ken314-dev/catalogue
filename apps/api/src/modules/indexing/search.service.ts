// Recherche dans le contenu des documents : par mots-clés (texte) ou par le sens (vecteurs).
import { getDb } from "../../core/db";
import { EmbeddingError, getEmbeddingProvider } from "./embeddings";
import { semanticState } from "./indexing.service";

export class SearchError extends Error {
  constructor(public status: 400 | 503, message: string) {
    super(message);
    this.name = "SearchError";
  }
}

// Repères de surlignage dans les extraits (caractères privés Unicode, absents des vrais textes).
export const MARK_START = "";
export const MARK_END = "";

export type SearchHit = {
  fileId: string;
  title: string;
  originalName: string;
  kind: string;
  mimeType: string;
  categoryName: string | null;
  docDate: string | null;
  createdAt: string;
  page: number;
  // Extrait du meilleur passage ; les mots trouvés sont entourés de MARK_START et MARK_END (mots-clés seulement).
  snippet: string;
  // Mots-clés : pertinence (plus grand = mieux). Sens : similarité de 0 à 1.
  score: number;
  // Nombre de passages du fichier qui correspondent.
  matches: number;
};

export type SearchResult = { mode: "keywords" | "meaning"; query: string; total: number; hits: SearchHit[] };

type Row = { file_id: string; title: string; original_name: string; kind: string; mime_type: string; category_name: string | null; doc_date: string | Date | null; created_at: string | Date; page: number; snippet: string; score: number | string; matches: number | string; total?: number | string };

const toDate = (v: string | Date | null): string | null => (v === null ? null : v instanceof Date ? v.toISOString().slice(0, 10) : String(v).slice(0, 10));

function toHit(r: Row): SearchHit {
  return {
    fileId: r.file_id,
    title: r.title,
    originalName: r.original_name,
    kind: r.kind,
    mimeType: r.mime_type,
    categoryName: r.category_name,
    docDate: toDate(r.doc_date),
    createdAt: new Date(r.created_at).toISOString(),
    page: Number(r.page),
    snippet: r.snippet,
    score: Number(r.score),
    matches: Number(r.matches),
  };
}

export async function searchKeywords(query: string, limit: number, offset: number): Promise<SearchResult> {
  const rows = (await getDb()`
    with q as (select websearch_to_tsquery('public.fr_unaccent', ${query}) as tq),
    hits as (
      select c.file_id, c.page, c.content, c.position,
             ts_rank_cd(c.tsv, q.tq) as rank,
             row_number() over (partition by c.file_id order by ts_rank_cd(c.tsv, q.tq) desc, c.position) as rn,
             count(*) over (partition by c.file_id) as matches
      from chunks c
      join files f on f.id = c.file_id and f.deleted_at is null, q
      where numnode(q.tq) > 0 and c.tsv @@ q.tq
    ),
    best as (select * from hits where rn = 1)
    select b.file_id, f.title, f.original_name, f.kind, f.mime_type, cat.name as category_name, f.doc_date, f.created_at,
           b.page, b.rank as score, b.matches,
           ts_headline('public.fr_unaccent', b.content, q.tq, ${`StartSel=${MARK_START}, StopSel=${MARK_END}, MaxFragments=1, MaxWords=35, MinWords=12`}) as snippet,
           count(*) over () as total
    from best b
    join files f on f.id = b.file_id
    left join categories cat on cat.id = f.category_id, q
    order by b.rank desc, f.created_at desc
    limit ${limit} offset ${offset}`) as Row[];
  return { mode: "keywords", query, total: rows.length > 0 ? Number(rows[0].total) : 0, hits: rows.map(toHit) };
}

function shorten(text: string, max = 240): string {
  const flat = text.replace(/\s+/g, " ").trim();
  if (flat.length <= max) return flat;
  const cut = flat.lastIndexOf(" ", max);
  return flat.slice(0, cut > max * 0.6 ? cut : max) + "…";
}

// Les passages les plus proches du sens de la question (300 passages examinés), regroupés par fichier.
export async function searchMeaning(query: string, limit: number, offset: number): Promise<SearchResult> {
  const state = await semanticState();
  if (!state.enabled) throw new SearchError(503, "La recherche par le sens est désactivée.");
  if (!state.ready) throw new SearchError(503, state.problem ?? "La recherche par le sens n'est pas prête.");
  const provider = getEmbeddingProvider()!;
  let vector: number[];
  try {
    vector = (await provider.embed([query], "query"))[0];
  } catch (err) {
    if (err instanceof EmbeddingError) throw new SearchError(503, err.message);
    throw err;
  }
  const literal = JSON.stringify(vector);
  const rows = (await getDb()`
    with near as (
      select id, file_id, page, content, embedding <=> ${literal}::vector as dist
      from chunks
      where embedding is not null
      order by embedding <=> ${literal}::vector
      limit 300
    )
    select n.file_id, f.title, f.original_name, f.kind, f.mime_type, cat.name as category_name, f.doc_date, f.created_at,
           n.page, n.content as snippet, 1 - n.dist as score
    from near n
    join files f on f.id = n.file_id and f.deleted_at is null
    left join categories cat on cat.id = f.category_id
    order by n.dist`) as Row[];
  const byFile = new Map<string, { row: Row; matches: number }>();
  for (const r of rows) {
    const seen = byFile.get(r.file_id);
    if (seen) seen.matches++;
    else byFile.set(r.file_id, { row: r, matches: 1 });
  }
  const all = [...byFile.values()].map(({ row, matches }) => toHit({ ...row, snippet: shorten(row.snippet), matches }));
  return { mode: "meaning", query, total: all.length, hits: all.slice(offset, offset + limit) };
}
