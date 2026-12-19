// Indexation du texte des documents (extraction, passages, vecteurs de sens) et état d'avancement.
import { getDb } from "../../core/db";
import { env } from "../../core/env";
import { getStorage } from "../../core/storage";
import { chunkPages } from "./chunk";
import { EmbeddingError, getEmbeddingProvider, modelTag, type EmbeddingProvider } from "./embeddings";
import { extensionOf, extractPages, READABLE_EXTENSIONS } from "./extract";

export class IndexingError extends Error {
  constructor(public status: 400 | 404 | 409, message: string) {
    super(message);
    this.name = "IndexingError";
  }
}

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
// Au-delà, le fichier n'est pas lu (mémoire du serveur gratuit).
const MAX_INDEX_BYTES = 40 * 1024 * 1024;

export type TextStatus = "done" | "empty" | "unsupported" | "failed";
export type IndexResult = {
  fileId: string;
  status: TextStatus | "ignored" | "missing";
  chunks: number;
  note: string | null;
  // Vecteurs de sens : done (calculés), skipped (désactivés ou impossibles), failed (erreur, le texte reste cherchable par mots).
  semantic: "done" | "skipped" | "failed";
  semanticNote: string | null;
};

// --- Colonne des vecteurs et état de la recherche par le sens

// La structure de la colonne ne change qu'avec une migration : on la garde 60 s en mémoire (un aller-retour de moins par recherche).
let columnCache: { at: number; value: { available: boolean; dimension: number | null } } | null = null;
export const forgetEmbeddingColumn = (): void => {
  columnCache = null;
};

export async function embeddingColumn(): Promise<{ available: boolean; dimension: number | null }> {
  if (columnCache && Date.now() - columnCache.at < 60_000) return columnCache.value;
  const value = await readEmbeddingColumn();
  columnCache = { at: Date.now(), value };
  return value;
}

async function readEmbeddingColumn(): Promise<{ available: boolean; dimension: number | null }> {
  const rows = await getDb()`
    select format_type(a.atttypid, a.atttypmod) as t
    from pg_attribute a
    where a.attrelid = 'public.chunks'::regclass and a.attname = 'embedding' and not a.attisdropped`;
  const m = /^vector\((\d+)\)$/.exec(String(rows[0]?.t ?? ""));
  return m ? { available: true, dimension: Number(m[1]) } : { available: false, dimension: null };
}

export type SemanticState = { enabled: boolean; provider: string | null; model: string | null; dimension: number | null; columnDimension: number | null; ready: boolean; problem: string | null; tag: string | null };

export async function semanticState(): Promise<SemanticState> {
  let provider: EmbeddingProvider | null;
  try {
    provider = getEmbeddingProvider();
  } catch (err) {
    return { enabled: false, provider: env.EMBEDDING_PROVIDER, model: null, dimension: null, columnDimension: null, ready: false, problem: (err as Error).message, tag: null };
  }
  if (!provider) return { enabled: false, provider: null, model: null, dimension: null, columnDimension: null, ready: false, problem: null, tag: null };
  const col = await embeddingColumn();
  let problem: string | null = null;
  if (!col.available) problem = "L'extension pgvector n'est pas active sur la base (colonne chunks.embedding absente ou de mauvais type).";
  else if (col.dimension !== provider.dimension) problem = `La base attend des vecteurs de ${col.dimension} dimensions, le modèle « ${provider.model} » en produit ${provider.dimension} : voir le guide (changer de fournisseur).`;
  return { enabled: true, provider: provider.name, model: provider.model, dimension: provider.dimension, columnDimension: col.dimension, ready: problem === null, problem, tag: modelTag(provider) };
}

// --- Indexation d'un fichier

type FileRow = { id: string; kind: string; original_name: string; storage_key: string; size_bytes: string | number; text_status: TextStatus | null; embedded_model: string | null };

async function setStatus(id: string, status: TextStatus, note: string | null): Promise<void> {
  await getDb()`update files set text_status = ${status}, text_note = ${note}, text_indexed_at = now(), embedded_model = null, embedded_at = null where id = ${id}::uuid`;
}

async function storeChunks(id: string, chunks: { page: number; position: number; content: string }[]): Promise<void> {
  await getDb().begin(async (tx) => {
    await tx`select pg_advisory_xact_lock(hashtextextended(${id}, 0))`;
    await tx`delete from chunks where file_id = ${id}::uuid`;
    await tx`delete from explanations where file_id = ${id}::uuid`; // le texte change : les explications enregistrées ne valent plus
    for (let i = 0; i < chunks.length; i += 200) {
      const batch = JSON.stringify(chunks.slice(i, i + 200));
      await tx`
        insert into chunks (file_id, page, position, content)
        select ${id}::uuid, v.page, v.position, v.content
        from jsonb_to_recordset(${batch}::text::jsonb) as v(page int, position int, content text)`;
    }
    await tx`update files set text_status = 'done', text_note = null, text_indexed_at = now(), embedded_model = null, embedded_at = null where id = ${id}::uuid`;
  });
}

// Calcule les vecteurs des passages qui n'en ont pas encore. Renvoie le nombre de passages traités.
async function embedMissing(id: string, provider: EmbeddingProvider): Promise<number> {
  const sql = getDb();
  const rows = (await sql`select id, content from chunks where file_id = ${id}::uuid and embedding is null order by position`) as { id: string | number; content: string }[];
  for (let i = 0; i < rows.length; i += 32) {
    const batch = rows.slice(i, i + 32);
    const vectors = await provider.embed(batch.map((r) => r.content), "passage");
    if (vectors.length !== batch.length || vectors.some((v) => v.length !== provider.dimension)) throw new EmbeddingError("Le modèle a renvoyé des vecteurs de taille inattendue.");
    const payload = JSON.stringify(batch.map((r, k) => ({ id: Number(r.id), e: JSON.stringify(vectors[k]) })));
    await sql`
      update chunks c set embedding = v.e::vector
      from jsonb_to_recordset(${payload}::text::jsonb) as v(id bigint, e text)
      where c.id = v.id`;
  }
  await sql`update files set embedded_model = ${modelTag(provider)}, embedded_at = now() where id = ${id}::uuid`;
  return rows.length;
}

const running = new Map<string, Promise<IndexResult>>();

// Indexe un fichier : texte (sauf s'il l'est déjà et que `force` est faux), puis vecteurs si le modèle est prêt.
export function indexFile(id: string, opts: { force?: boolean } = {}): Promise<IndexResult> {
  if (!UUID.test(id)) throw new IndexingError(404, "Fichier introuvable.");
  const current = running.get(id);
  if (current) return current;
  const job = doIndex(id, opts.force === true).finally(() => running.delete(id));
  running.set(id, job);
  return job;
}

async function doIndex(id: string, force: boolean): Promise<IndexResult> {
  const sql = getDb();
  const result: IndexResult = { fileId: id, status: "done", chunks: 0, note: null, semantic: "skipped", semanticNote: null };
  const rows = (await sql`select id, kind, original_name, storage_key, size_bytes, text_status, embedded_model from files where id = ${id}::uuid and deleted_at is null limit 1`) as FileRow[];
  if (rows.length === 0) return { ...result, status: "missing" };
  const file = rows[0];
  if (file.kind !== "document") return { ...result, status: "ignored" };

  // 1. Le texte
  if (force || file.text_status !== "done") {
    if (!READABLE_EXTENSIONS.has(extensionOf(file.original_name))) {
      await sql`delete from chunks where file_id = ${id}::uuid`;
      await setStatus(id, "unsupported", "Format binaire ancien (doc, xls, ppt) : le texte n'est pas lu. Recherche par titre, catégorie et thèmes seulement.");
      return { ...result, status: "unsupported", note: "Format non lu." };
    }
    if (Number(file.size_bytes) > MAX_INDEX_BYTES) {
      await sql`delete from chunks where file_id = ${id}::uuid`;
      await setStatus(id, "unsupported", "Fichier trop volumineux pour être lu (plus de 40 Mo).");
      return { ...result, status: "unsupported", note: "Fichier trop volumineux." };
    }
    let pages;
    try {
      const bytes = new Uint8Array(await getStorage().file(file.storage_key).arrayBuffer());
      pages = await extractPages(bytes, file.original_name);
    } catch (err) {
      const note = `Lecture impossible : ${(err as Error).message}`.slice(0, 300);
      await setStatus(id, "failed", note);
      return { ...result, status: "failed", note };
    }
    const chunks = pages ? chunkPages(pages) : [];
    if (chunks.length === 0) {
      await sql`delete from chunks where file_id = ${id}::uuid`;
      const note = "Aucun texte trouvé (document scanné, image ou vide) : le texte n'est pas cherchable.";
      await setStatus(id, "empty", note);
      return { ...result, status: "empty", note };
    }
    await storeChunks(id, chunks);
    result.chunks = chunks.length;
    file.embedded_model = null;
  }

  // 2. Les vecteurs (facultatifs : une panne ici n'enlève rien à la recherche par mots)
  const state = await semanticState();
  if (!state.ready) {
    result.semanticNote = state.enabled ? state.problem : "Recherche par le sens désactivée.";
    return result;
  }
  try {
    const provider = getEmbeddingProvider()!;
    if (file.embedded_model !== null && file.embedded_model !== state.tag) await sql`update chunks set embedding = null where file_id = ${id}::uuid`;
    result.chunks = await embedMissing(id, provider).then((n) => n || result.chunks);
    result.semantic = "done";
  } catch (err) {
    result.semantic = "failed";
    result.semanticNote = (err as Error).message.slice(0, 300);
  }
  return result;
}

// File d'attente pour l'indexation automatique après un ajout : un fichier à la fois, sans bloquer la réponse à l'envoi.
let queue: Promise<unknown> = Promise.resolve();
export function scheduleIndexing(id: string): void {
  if (process.env.NODE_ENV === "test" && process.env.AUTO_INDEX !== "1") return;
  queue = queue.then(() => indexFile(id)).catch((err) => console.error("indexation :", err));
}

// --- État et liste de travail

export type IndexingStatus = {
  semantic: SemanticState;
  documents: { total: number; done: number; empty: number; unsupported: number; failed: number; pending: number };
  chunks: number;
  embeddedFiles: number;
  toDo: number;
};

// Fichiers à traiter : jamais lus, en échec, ou (si le modèle est prêt) dont les vecteurs viennent d'un autre modèle.
async function todoCondition(): Promise<{ tag: string | null }> {
  const state = await semanticState();
  return { tag: state.ready ? state.tag : null };
}

export async function indexingStatus(): Promise<IndexingStatus> {
  const sql = getDb();
  const semantic = await semanticState();
  const tag = semantic.ready ? semantic.tag : null;
  const [c] = await sql`
    select count(*)::int total,
           count(*) filter (where text_status = 'done')::int done,
           count(*) filter (where text_status = 'empty')::int empty,
           count(*) filter (where text_status = 'unsupported')::int unsupported,
           count(*) filter (where text_status = 'failed')::int failed,
           count(*) filter (where text_status is null)::int pending,
           count(*) filter (where embedded_model is not distinct from ${tag} and ${tag}::text is not null)::int embedded,
           count(*) filter (where text_status is null or text_status = 'failed' or (text_status = 'done' and ${tag}::text is not null and embedded_model is distinct from ${tag}))::int todo
    from files where kind = 'document' and deleted_at is null`;
  const [n] = await sql`select count(*)::int n from chunks ch join files f on f.id = ch.file_id where f.deleted_at is null`;
  return {
    semantic,
    documents: { total: c.total, done: c.done, empty: c.empty, unsupported: c.unsupported, failed: c.failed, pending: c.pending },
    chunks: n.n,
    embeddedFiles: c.embedded,
    toDo: c.todo,
  };
}

// Identifiants des fichiers à indexer (force : tous les documents).
export async function listTodo(force: boolean, limit: number): Promise<string[]> {
  const sql = getDb();
  const { tag } = await todoCondition();
  const rows = await sql`
    select id from files
    where kind = 'document' and deleted_at is null
      and (${force} = true or text_status is null or text_status = 'failed' or (text_status = 'done' and ${tag}::text is not null and embedded_model is distinct from ${tag}))
    order by created_at
    limit ${limit}`;
  return rows.map((r: { id: string }) => r.id);
}

// Essai du modèle : vérifie qu'il se charge et que deux phrases proches se ressemblent plus que deux phrases éloignées.
export async function checkModel(): Promise<{ provider: string; model: string; dimension: number; ms: number; similar: number; different: number; columnOk: boolean; problem: string | null }> {
  const provider = getEmbeddingProvider();
  if (!provider) throw new IndexingError(400, "La recherche par le sens est désactivée (EMBEDDING_PROVIDER=none).");
  const started = Date.now();
  const [a, b, c] = await provider.embed(["Le culte de dimanche commence à neuf heures.", "La messe dominicale débute à 9 h.", "Recette du gâteau au chocolat et à la banane."], "passage");
  const dot = (x: number[], y: number[]) => x.reduce((s, v, i) => s + v * y[i], 0);
  const state = await semanticState();
  return { provider: provider.name, model: provider.model, dimension: a.length, ms: Date.now() - started, similar: dot(a, b), different: dot(a, c), columnOk: state.ready, problem: state.problem };
}
