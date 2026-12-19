// Page Recherche : trois modes (métadonnées, contenu des documents, intelligente), avec filtres, extraits surlignés et niveau de pertinence.
import type { SQL } from "bun";
import { getDb } from "../../core/db";
import { getFilesByIds, listFiles, type FileFilters, type FileRecord, type KindCounts } from "../files";
import { EmbeddingError, getEmbeddingProvider } from "./embeddings";
import { semanticState } from "./indexing.service";
import { MARK_END, MARK_START, SearchError } from "./search.service";

export type CatalogMode = "metadata" | "content" | "smart";
export type Relevance = "very" | "good" | "low" | "words";
export type SearchFilters = Pick<FileFilters, "kind" | "categoryId" | "eventId" | "themeId" | "from" | "to">;

export type CatalogItem = {
  file: FileRecord;
  page: number | null;
  // Extrait avec les mots trouvés entre MARK_START et MARK_END ; null si rien à montrer.
  snippet: string | null;
  relevance: Relevance | null;
  // Similarité de 0 à 1 (recherche par le sens seulement), pour régler les seuils avec de vrais documents.
  score: number | null;
  matches: number;
  via: "metadata" | "keywords" | "meaning" | "both";
  // Mode métadonnées : où le mot a été trouvé (titre, événement, catégorie…).
  foundIn: string[];
};

export type CatalogResult = {
  mode: CatalogMode;
  query: string;
  total: number;
  items: CatalogItem[];
  counts: KindCounts;
  // Message à afficher au-dessus des résultats (ex. : la recherche par le sens n'est pas disponible).
  notice: string | null;
};

// Seuils de similarité selon le modèle : en dessous de `min`, un résultat par le sens est écarté.
// Valeurs d'origine à ajuster avec de vrais documents (le score est affiché en petit sur chaque résultat).
const THRESHOLDS: Record<string, { min: number; good: number; very: number }> = {
  local: { min: 0.78, good: 0.82, very: 0.86 },
  gemini: { min: 0.55, good: 0.62, very: 0.7 },
  cloudflare: { min: 0.5, good: 0.58, very: 0.68 },
};
export const thresholdsFor = (provider: string) => THRESHOLDS[provider] ?? THRESHOLDS.local;

// --- Texte : sans accents, en minuscules, avec la même longueur (pour retrouver les positions dans le texte d'origine)
const fold = (s: string): string => Array.from(s, (ch) => ch.normalize("NFD").replace(/\p{M}/gu, "")[0]?.toLowerCase() ?? ch).join("");
export const plain = (s: string): string => s.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase();

const STOP = new Set(["les", "des", "une", "dans", "que", "qui", "pour", "par", "sur", "avec", "est", "sont", "aux", "mon", "ton", "son", "nos", "vos", "leur", "leurs", "pas", "plus", "comment", "quel", "quelle", "quels", "quelles", "the", "and"]);
export const queryWords = (q: string): string[] => [...new Set(plain(q).split(/[^\p{L}\p{N}]+/u).filter((w) => w.length >= 3 && !STOP.has(w)))];

// Entoure de repères les mots de la question retrouvés dans le texte (début de mot ; sans tenir compte des accents).
export function highlight(text: string, query: string): string {
  const words = queryWords(query);
  if (words.length === 0) return text;
  const folded = fold(text);
  const spans: [number, number][] = [];
  const re = /[\p{L}\p{N}]+/gu;
  for (let m = re.exec(folded); m; m = re.exec(folded)) {
    const tok = m[0];
    if (words.some((w) => tok === w || (w.length >= 4 && tok.startsWith(w.slice(0, Math.max(4, w.length - 2)))))) spans.push([m.index, m.index + tok.length]);
  }
  let out = "";
  let last = 0;
  for (const [a, b] of spans) {
    out += text.slice(last, a) + MARK_START + text.slice(a, b) + MARK_END;
    last = b;
  }
  return out + text.slice(last);
}

// Court extrait centré sur le premier mot trouvé (ou le début du passage).
export function excerpt(content: string, query: string, max = 240): string {
  const flat = content.replace(/\s+/g, " ").trim();
  if (flat.length <= max) return flat;
  const words = queryWords(query);
  const folded = fold(flat);
  let first = -1;
  const re = /[\p{L}\p{N}]+/gu;
  for (let m = re.exec(folded); m && first < 0; m = re.exec(folded)) {
    const tok = m[0];
    if (words.some((w) => tok === w || (w.length >= 4 && tok.startsWith(w.slice(0, Math.max(4, w.length - 2)))))) first = m.index;
  }
  let start = first > 70 ? first - 70 : 0;
  if (start > 0) start = flat.indexOf(" ", start) + 1 || start;
  let end = Math.min(flat.length, start + max);
  if (end < flat.length) end = flat.lastIndexOf(" ", end) > start + max * 0.6 ? flat.lastIndexOf(" ", end) : end;
  return (start > 0 ? "…" : "") + flat.slice(start, end) + (end < flat.length ? "…" : "");
}

// --- Critères communs (sur l'alias f de la table files)
function filterSql(sql: SQL, f: SearchFilters) {
  return sql`
    f.deleted_at is null
    and (${f.categoryId ?? null}::uuid is null or f.category_id = ${f.categoryId ?? null}::uuid)
    and (${f.eventId ?? null}::uuid is null or f.event_id = ${f.eventId ?? null}::uuid)
    and (${f.themeId ?? null}::uuid is null or exists (select 1 from file_themes ft where ft.file_id = f.id and ft.theme_id = ${f.themeId ?? null}::uuid))
    and (${f.from ?? null}::date is null or coalesce(f.doc_date, (f.created_at at time zone 'Africa/Douala')::date) >= ${f.from ?? null}::date)
    and (${f.to ?? null}::date is null or coalesce(f.doc_date, (f.created_at at time zone 'Africa/Douala')::date) <= ${f.to ?? null}::date)`;
}

type Ranked = { fileId: string; page: number; snippet: string; score: number; matches: number };

// Mots-clés dans le contenu : meilleur passage de chaque fichier, classés par pertinence.
async function rankKeywords(query: string, f: SearchFilters, limit: number, offset: number): Promise<{ total: number; rows: Ranked[] }> {
  const sql = getDb();
  const rows = (await sql`
    with q as (select websearch_to_tsquery('public.fr_unaccent', ${query}) as tq),
    hits as (
      select c.file_id, c.page, c.content, c.position, ts_rank_cd(c.tsv, q.tq) as rank,
             row_number() over (partition by c.file_id order by ts_rank_cd(c.tsv, q.tq) desc, c.position) as rn,
             count(*) over (partition by c.file_id) as matches
      from chunks c
      join files f on f.id = c.file_id and ${filterSql(sql, f)}, q
      where numnode(q.tq) > 0 and c.tsv @@ q.tq
    ),
    best as (select * from hits where rn = 1)
    select b.file_id, b.page, b.rank as score, b.matches,
           ts_headline('public.fr_unaccent', b.content, q.tq, ${`StartSel=${MARK_START}, StopSel=${MARK_END}, MaxFragments=1, MaxWords=35, MinWords=12`}) as snippet,
           count(*) over () as total
    from best b join files f on f.id = b.file_id, q
    order by b.rank desc, f.created_at desc
    limit ${limit} offset ${offset}`) as { file_id: string; page: number; score: number | string; matches: number | string; snippet: string; total: number | string }[];
  return {
    total: rows.length > 0 ? Number(rows[0].total) : 0,
    rows: rows.map((r) => ({ fileId: r.file_id, page: Number(r.page), snippet: r.snippet, score: Number(r.score), matches: Number(r.matches) })),
  };
}

const hasFilters = (f: SearchFilters) => !!(f.categoryId || f.eventId || f.themeId || f.from || f.to);

// Les derniers vecteurs de questions sont gardés en mémoire : la même question (page suivante, filtre ajouté) ne refait pas le calcul.
const vectorCache = new Map<string, number[]>();
async function queryVector(provider: NonNullable<ReturnType<typeof getEmbeddingProvider>>, query: string): Promise<number[]> {
  const key = `${provider.name}:${provider.model}:${query.trim().toLowerCase()}`;
  const hit = vectorCache.get(key);
  if (hit) return hit;
  const vector = (await provider.embed([query], "query"))[0];
  vectorCache.set(key, vector);
  if (vectorCache.size > 100) vectorCache.delete(vectorCache.keys().next().value!);
  return vector;
}

// Par le sens : les 300 passages les plus proches, regroupés par fichier (similarité de 0 à 1).
async function rankMeaning(query: string, f: SearchFilters): Promise<Ranked[]> {
  const provider = getEmbeddingProvider()!;
  let vector: number[];
  try {
    vector = await queryVector(provider, query);
  } catch (err) {
    if (err instanceof EmbeddingError) throw new SearchError(503, err.message);
    throw err;
  }
  const literal = JSON.stringify(vector);
  const rows = await getDb().begin(async (tx) => {
    // Sans critères : l'index de proximité, avec plus de candidats que par défaut (40). Avec critères : calcul exact sur les fichiers retenus.
    await tx`select set_config('hnsw.ef_search', '400', true)`.catch(() => {});
    const filtered = hasFilters(f);
    return (await tx`
      with ok as materialized (select f.id from files f where ${filterSql(tx, f)}),
      near as (
        select c.file_id, c.page, c.content, c.embedding <=> ${literal}::vector as dist
        from chunks c
        where c.embedding is not null and c.file_id in (select id from ok)
        order by ${filtered ? tx`(c.embedding <=> ${literal}::vector) + 0` : tx`c.embedding <=> ${literal}::vector`}
        limit 300
      )
      select file_id, page, content, 1 - dist as score from near order by dist`) as { file_id: string; page: number; content: string; score: number | string }[];
  });
  const byFile = new Map<string, Ranked>();
  for (const r of rows) {
    const seen = byFile.get(r.file_id);
    if (seen) seen.matches++;
    else byFile.set(r.file_id, { fileId: r.file_id, page: Number(r.page), snippet: r.content, score: Number(r.score), matches: 1 });
  }
  return [...byFile.values()];
}

export function levelFor(score: number, t: { good: number; very: number }): Relevance {
  return score >= t.very ? "very" : score >= t.good ? "good" : "low";
}

const emptyCounts = (n: number): KindCounts => ({ all: n, document: n, audio: 0, image: 0 });

// Mode contenu : mots exacts dans les documents.
async function contentSearch(query: string, f: SearchFilters, limit: number, offset: number, userId: string): Promise<CatalogResult> {
  if (f.kind && f.kind !== "document") return { mode: "content", query, total: 0, items: [], counts: emptyCounts(0), notice: null };
  const { total, rows } = await rankKeywords(query, f, limit, offset);
  const files = new Map((await getFilesByIds(rows.map((r) => r.fileId), userId)).map((x) => [x.id, x]));
  const items: CatalogItem[] = rows.flatMap((r) => {
    const file = files.get(r.fileId);
    return file ? [{ file, page: r.page, snippet: r.snippet, relevance: "words" as const, score: null, matches: r.matches, via: "keywords" as const, foundIn: [] }] : [];
  });
  return { mode: "content", query, total, items, counts: emptyCounts(total), notice: null };
}

// Mode intelligent : mots-clés + sens, fusionnés (un résultat trouvé des deux façons passe devant).
async function smartSearch(query: string, f: SearchFilters, limit: number, offset: number, userId: string): Promise<CatalogResult> {
  if (f.kind && f.kind !== "document") return { mode: "smart", query, total: 0, items: [], counts: emptyCounts(0), notice: null };
  const started = performance.now();
  const state = await semanticState();
  const pool = 60;
  let notice: string | null = null;
  let meaning: Ranked[] = [];
  let tWords = 0;
  let tMeaning = 0;
  // Les mots et le sens se cherchent en même temps : les deux attentes (base distante, calcul du vecteur) se recouvrent.
  const wordsJob = rankKeywords(query, f, pool, 0).then((r) => {
    tWords = performance.now() - started;
    return r.rows;
  });
  const meaningJob: Promise<Ranked[]> = !state.ready
    ? Promise.resolve([])
    : rankMeaning(query, f).then(
        (m) => {
          tMeaning = performance.now() - started;
          return m;
        },
        (err) => {
          if (!(err instanceof SearchError)) throw err;
          notice = `La recherche par le sens est indisponible (${err.message}) : seuls les mots exacts sont cherchés.`;
          return [];
        },
      );
  if (!state.ready) {
    notice = state.enabled
      ? "La recherche par le sens n'est pas prête : seuls les mots exacts sont cherchés. (" + (state.problem ?? "") + ")"
      : "La recherche par le sens est désactivée : seuls les mots exacts sont cherchés.";
  }
  const [kw, found] = await Promise.all([wordsJob, meaningJob]);
  meaning = found;
  if (process.env.NODE_ENV !== "test") console.log(`[recherche intelligente] ${Math.round(performance.now() - started)} ms au total (mots ${Math.round(tWords)} ms, sens ${Math.round(tMeaning)} ms)`);
  const t = thresholdsFor(state.provider ?? "local");
  const sem = new Map(meaning.slice(0, pool).filter((m) => m.score >= t.min).map((m) => [m.fileId, m]));
  const words = new Map(kw.map((k) => [k.fileId, k]));
  const ids = new Set([...sem.keys(), ...words.keys()]);
  // Fusion par rang (RRF) : un fichier bien classé dans les deux listes passe devant.
  const semRank = new Map([...sem.values()].sort((a, b) => b.score - a.score).map((m, i) => [m.fileId, i]));
  const wordRank = new Map(kw.map((k, i) => [k.fileId, i]));
  const fused = [...ids]
    .map((id) => ({ id, rrf: (semRank.has(id) ? 1 / (60 + semRank.get(id)!) : 0) + (wordRank.has(id) ? 1 / (60 + wordRank.get(id)!) : 0) }))
    .sort((a, b) => b.rrf - a.rrf);
  const page = fused.slice(offset, offset + limit);
  const files = new Map((await getFilesByIds(page.map((p) => p.id), userId)).map((x) => [x.id, x]));
  const items: CatalogItem[] = page.flatMap(({ id }) => {
    const file = files.get(id);
    if (!file) return [];
    const s = sem.get(id);
    const w = words.get(id);
    let relevance: Relevance;
    if (s) {
      relevance = levelFor(s.score, t);
      if (w && relevance === "good") relevance = "very";
      else if (w && relevance === "low") relevance = "good";
    } else relevance = "words";
    const via = s && w ? "both" : s ? "meaning" : "keywords";
    const best = w ?? s!;
    // Passage montré : celui des mots exacts s'il existe (déjà surligné), sinon le passage le plus proche du sens.
    const snippet = w ? w.snippet : highlight(excerpt(s!.snippet, query), query);
    return [{ file, page: best.page, snippet, relevance, score: s ? s.score : null, matches: Math.max(s?.matches ?? 0, w?.matches ?? 0), via, foundIn: [] } as CatalogItem];
  });
  return { mode: "smart", query, total: fused.length, items, counts: emptyCounts(fused.length), notice };
}

// Où les mots de la recherche se retrouvent dans la fiche d'un fichier (titre, événement, catégorie, thème, description, nom du fichier).
export function metadataFoundIn(file: FileRecord, query: string): string[] {
  const words = queryWords(query);
  const whole = plain(query).trim();
  const has = (field: string | null | undefined) => {
    if (!field) return false;
    const p = plain(field);
    return p.includes(whole) || (words.length > 0 && words.every((w) => p.includes(w)));
  };
  const foundIn: string[] = [];
  if (has(file.title)) foundIn.push("titre");
  if (has(file.event?.name)) foundIn.push("événement");
  if (has(file.category?.name)) foundIn.push("catégorie");
  if (file.themes.some((th) => has(th.name))) foundIn.push("thème");
  if (has(file.description)) foundIn.push("description");
  if (has(file.originalName)) foundIn.push("nom du fichier");
  return foundIn;
}

// Mode métadonnées : noms, dates, événements, thèmes, catégories ; le seul mode qui retrouve les audios et les photos.
async function metadataSearch(query: string, f: SearchFilters, limit: number, offset: number, userId: string): Promise<CatalogResult> {
  const { files, total, counts } = await listFiles({ userId, limit, offset, filters: { ...f, q: query }, sort: "recent" });
  const items: CatalogItem[] = files.map((file) => {
    const foundIn = metadataFoundIn(file, query);
    return {
      file,
      page: null,
      snippet: file.description && foundIn.includes("description") ? highlight(excerpt(file.description, query), query) : null,
      relevance: null,
      score: null,
      matches: 1,
      via: "metadata" as const,
      foundIn: foundIn.length > 0 ? foundIn : ["métadonnées"],
    };
  });
  return { mode: "metadata", query, total, items, counts, notice: null };
}

export async function catalogSearch(opts: { mode: CatalogMode; query: string; filters: SearchFilters; limit: number; offset: number; userId: string }): Promise<CatalogResult> {
  const { mode, query, filters, limit, offset, userId } = opts;
  if (mode === "content") return contentSearch(query, filters, limit, offset, userId);
  if (mode === "smart") return smartSearch(query, filters, limit, offset, userId);
  return metadataSearch(query, filters, limit, offset, userId);
}
