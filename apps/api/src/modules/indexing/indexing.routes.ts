import { Hono } from "hono";
import { DatabaseNotConfiguredError } from "../../core/db";
import { StorageNotConfiguredError } from "../../core/storage";
import { requireAuth, requireRole } from "../auth";
import type { AuthEnv } from "../auth/auth.middleware";
import { EmbeddingError } from "./embeddings";
import { checkModel, indexFile, IndexingError, indexingStatus, listTodo } from "./indexing.service";
import { catalogSearch, type CatalogMode, type SearchFilters } from "./catalog-search";
import { searchKeywords, searchMeaning, SearchError } from "./search.service";

function onError(err: Error, c: { json: (body: unknown, status?: any) => Response }): Response {
  if (err instanceof IndexingError || err instanceof SearchError) return c.json({ error: err.message }, err.status);
  if (err instanceof EmbeddingError) return c.json({ error: err.message }, 503);
  if (err instanceof StorageNotConfiguredError || err instanceof DatabaseNotConfiguredError) return c.json({ error: err.message }, 503);
  console.error(err);
  return c.json({ error: "Erreur inattendue du serveur." }, 500);
}

// /indexing : réservé aux administrateurs (état, liste de travail, lancement, essai du modèle).
export const indexingRoutes = new Hono<AuthEnv>();
indexingRoutes.use("*", requireAuth, requireRole("admin"));
indexingRoutes.onError(onError);

indexingRoutes.get("/", async (c) => c.json(await indexingStatus()));

// Fichiers à traiter (?force=1 : tous les documents).
indexingRoutes.get("/todo", async (c) => {
  const limit = Math.min(Math.max(Number(c.req.query("limit")) || 2000, 1), 5000);
  return c.json({ ids: await listTodo(c.req.query("force") === "1", limit) });
});

// Indexe un fichier (?force=1 : relit le document même s'il est déjà indexé).
indexingRoutes.post("/files/:id", async (c) => c.json({ result: await indexFile(c.req.param("id"), { force: c.req.query("force") === "1" }) }));

// Essai du modèle d'embeddings.
indexingRoutes.post("/check", async (c) => {
  try {
    return c.json(await checkModel());
  } catch (err) {
    if (err instanceof IndexingError) throw err;
    return c.json({ error: (err as Error).message }, 503);
  }
});

// /search : tous les rôles connectés.
// Page Recherche : ?q=…&mode=metadata|content|smart&kind=&categoryId=&eventId=&themeId=&from=&to=&limit=&offset=
// Essai de l'administration : ?q=…&mode=keywords|meaning&limit=&offset=
export const searchRoutes = new Hono<AuthEnv>();
searchRoutes.use("*", requireAuth);
searchRoutes.onError(onError);

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const DAY = /^\d{4}-\d{2}-\d{2}$/;
const KINDS = ["document", "audio", "image"];

function readFilters(query: Record<string, string>): SearchFilters {
  const id = (name: string) => {
    const v = query[name]?.trim();
    if (!v) return undefined;
    if (!UUID.test(v)) throw new SearchError(400, "Un des critères choisis n'est pas valide.");
    return v;
  };
  const day = (name: string) => {
    const v = query[name]?.trim();
    if (!v) return undefined;
    if (!DAY.test(v) || Number.isNaN(Date.parse(v))) throw new SearchError(400, "Une des dates n'est pas valide (AAAA-MM-JJ).");
    return v;
  };
  const kind = query.kind?.trim();
  if (kind && !KINDS.includes(kind)) throw new SearchError(400, "Le type de fichier n'est pas valide.");
  return { kind: (kind as SearchFilters["kind"]) || undefined, categoryId: id("categoryId"), eventId: id("eventId"), themeId: id("themeId"), from: day("from"), to: day("to") };
}

searchRoutes.get("/", async (c) => {
  const q = (c.req.query("q") ?? "").replace(/\s+/g, " ").trim();
  if (q.length < 2) throw new SearchError(400, "Écris au moins 2 caractères.");
  if (q.length > 200) throw new SearchError(400, "La recherche est trop longue (200 caractères maximum).");
  const mode = c.req.query("mode") ?? "keywords";
  const limit = Math.min(Math.max(Number(c.req.query("limit")) || 20, 1), 50);
  const offset = Math.max(Number(c.req.query("offset")) || 0, 0);
  if (mode === "metadata" || mode === "content" || mode === "smart") {
    return c.json(await catalogSearch({ mode: mode as CatalogMode, query: q, filters: readFilters(c.req.query()), limit, offset, userId: c.get("user").id }));
  }
  if (mode !== "keywords" && mode !== "meaning") throw new SearchError(400, "Mode de recherche inconnu (metadata, content, smart, keywords ou meaning).");
  return c.json(mode === "meaning" ? await searchMeaning(q, limit, offset) : await searchKeywords(q, limit, offset));
});
