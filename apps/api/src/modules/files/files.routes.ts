import { Hono } from "hono";
import { DatabaseNotConfiguredError } from "../../core/db";
import { env } from "../../core/env";
import { StorageNotConfiguredError } from "../../core/storage";
import { requireAuth, requireRole } from "../auth";
import { isValidDate } from "../catalog";
import { scheduleIndexing } from "../indexing";
import type { AuthEnv } from "../auth/auth.middleware";
import { createFile, createFileUrl, FileError, getFile, listFiles, readFileContent, setFavorite, MAX_THEMES_PER_FILE, type FileFilters, type FileMetadata, type FileSort } from "./files.service";
import { bulkFiles, trashFile, updateFile } from "./files.manage";
import { getHomeStats } from "./files.stats";
import { saveThumbnailBytes } from "./files.thumbs";

export const filesRoutes = new Hono<AuthEnv>();

filesRoutes.use("*", requireAuth);

// Transforme les erreurs attendues en réponses claires ; les autres remontent (erreur 500).
filesRoutes.onError((err, c) => {
  if (err instanceof FileError) return c.json({ error: err.message }, err.status);
  if (err instanceof StorageNotConfiguredError || err instanceof DatabaseNotConfiguredError) return c.json({ error: err.message }, 503);
  console.error(err);
  return c.json({ error: "Erreur inattendue du serveur." }, 500);
});

const text = (v: unknown): string => (typeof v === "string" ? v.trim() : "");

// Lit les champs du formulaire : categoryId (obligatoire), themeIds (liste JSON), eventId, docDate et folderId (facultatifs).
function readMetadata(form: Record<string, unknown> | null): FileMetadata {
  const categoryId = text(form?.categoryId);
  if (!categoryId) throw new FileError(400, "Choisis une catégorie.");

  let themeIds: string[] = [];
  const rawThemes = text(form?.themeIds);
  if (rawThemes) {
    let parsed: unknown;
    try {
      parsed = JSON.parse(rawThemes);
    } catch {
      throw new FileError(400, "La liste des thèmes n'est pas valide.");
    }
    if (!Array.isArray(parsed) || parsed.some((x) => typeof x !== "string")) throw new FileError(400, "La liste des thèmes n'est pas valide.");
    themeIds = [...new Set(parsed as string[])];
    if (themeIds.length > MAX_THEMES_PER_FILE) throw new FileError(400, `Tu peux choisir ${MAX_THEMES_PER_FILE} thèmes au maximum.`);
  }

  const docDate = text(form?.docDate) || null;
  if (docDate && !isValidDate(docDate)) throw new FileError(400, "La date du document n'est pas valide.");

  return { categoryId, themeIds, eventId: text(form?.eventId) || null, docDate, folderId: text(form?.folderId) || null };
}

// POST /files (multipart : file, title, description, categoryId, themeIds, eventId, docDate) : ajoute un fichier. Réservé aux contributeurs et administrateurs.
filesRoutes.post("/", requireRole("admin", "contributor"), async (c) => {
  const maxBytes = env.MAX_UPLOAD_MB * 1024 * 1024;
  const declared = Number(c.req.header("content-length") ?? 0);
  if (declared > maxBytes + 1024 * 1024) throw new FileError(413, `Le fichier dépasse la taille maximale (${env.MAX_UPLOAD_MB} Mo).`);

  const form = await c.req.parseBody().catch(() => null);
  const file = form?.file;
  if (!(file instanceof File)) throw new FileError(400, "Aucun fichier reçu.");

  const rawTitle = typeof form?.title === "string" ? form.title.trim() : "";
  const title = rawTitle || file.name.replace(/\.[^.]+$/, "");
  if (title.length > 200) throw new FileError(400, "Le titre est trop long (200 caractères maximum).");
  const description = typeof form?.description === "string" && form.description.trim() ? form.description.trim().slice(0, 2000) : null;

  const meta = readMetadata(form);
  const thumbnail = form?.thumbnail instanceof File ? form.thumbnail : null;
  const record = await createFile({ file, thumbnail, title, description, meta, userId: c.get("user").id, maxBytes });
  // Le texte du document est lu en arrière-plan : la réponse n'attend pas.
  if (record.kind === "document") scheduleIndexing(record.id);
  return c.json({ file: record }, 201);
});

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const DATE = /^\d{4}-\d{2}-\d{2}$/;
const KINDS = ["document", "audio", "image"] as const;
const SORTS: FileSort[] = ["recent", "title", "date"];

// Lit les critères de la bibliothèque dans l'adresse ; une valeur incorrecte est refusée (400) plutôt qu'ignorée.
function readFilters(query: Record<string, string>): FileFilters {
  const uuid = (key: string): string | undefined => {
    const v = query[key]?.trim();
    if (!v) return undefined;
    if (!UUID.test(v)) throw new FileError(400, "Un des filtres n'est pas valide.");
    return v;
  };
  const date = (key: string): string | undefined => {
    const v = query[key]?.trim();
    if (!v) return undefined;
    if (!DATE.test(v) || !isValidDate(v)) throw new FileError(400, "Une des dates n'est pas valide.");
    return v;
  };
  const kind = query.kind?.trim();
  if (kind && !(KINDS as readonly string[]).includes(kind)) throw new FileError(400, "Le type de fichier n'est pas valide.");
  const folder = query.folder?.trim();
  if (folder && folder !== "root" && !UUID.test(folder)) throw new FileError(400, "Le dossier n'est pas valide.");
  return {
    q: query.q?.trim().slice(0, 200) || undefined,
    kind: (kind as FileFilters["kind"]) || undefined,
    categoryId: uuid("categoryId"),
    eventId: uuid("eventId"),
    themeId: uuid("themeId"),
    folder: folder || undefined,
    from: date("from"),
    to: date("to"),
    favorite: query.favorite === "1" || undefined,
  };
}

// GET /files : la bibliothèque, par pages, avec le nombre de fichiers de chaque type (counts) pour les critères en cours, type exclu.
// Critères (tous facultatifs) : favorite=1 (mes favoris), q, kind, categoryId, eventId, themeId, folder (identifiant, avec ses sous-dossiers, ou "root" pour les fichiers sans dossier), from, to ; tri : sort=recent|title|date.
filesRoutes.get("/", async (c) => {
  const query = c.req.query();
  const limit = Math.min(Math.max(Number(query.limit ?? 24) || 24, 1), 100);
  const offset = Math.max(Number(query.offset ?? 0) || 0, 0);
  const sort = (query.sort as FileSort) ?? "recent";
  if (!SORTS.includes(sort)) throw new FileError(400, "Le tri demandé n'existe pas.");
  const { files, total, counts } = await listFiles({ userId: c.get("user").id, limit, offset, filters: readFilters(query), sort });
  return c.json({ files, total, counts });
});

// GET /files/stats : chiffres de l'accueil (fichiers par type, activité de la semaine, événements récents).
filesRoutes.get("/stats", async (c) => c.json(await getHomeStats()));

// GET /files/:id/url?download=1 : lien temporaire pour ouvrir (ou télécharger) un fichier.
filesRoutes.get("/:id/url", async (c) => {
  const id = c.req.param("id");
  if (!/^[0-9a-f-]{36}$/i.test(id)) throw new FileError(404, "Fichier introuvable.");
  return c.json(await createFileUrl(id, c.req.query("download") === "1", c.get("user").id));
});

// GET /files/:id : la fiche d'un fichier (page Aperçu).
filesRoutes.get("/:id", async (c) => {
  const file = await getFile(c.req.param("id"), c.get("user").id);
  if (!file) throw new FileError(404, "Ce fichier n'existe plus ou a été mis à la corbeille.");
  return c.json({ file });
});

// GET /files/:id/content (?log=0 : sans compter de consultation) : le contenu d'un PDF, d'une image ou d'un audio, relayé par l'API (pour la visionneuse PDF du site).
filesRoutes.get("/:id/content", async (c) => {
  const f = await readFileContent(c.req.param("id"), c.get("user").id, c.req.query("log") !== "0");
  return new Response(f.stream, { headers: { "Content-Type": f.mimeType, "Content-Length": String(f.sizeBytes), "Content-Disposition": `inline; filename*=UTF-8''${encodeURIComponent(f.originalName)}`, "Cache-Control": "private, no-store" } });
});

// PUT /files/:id/favorite et DELETE /files/:id/favorite : ajoute ou retire le fichier des favoris de la personne connectée (tous les rôles).
filesRoutes.put("/:id/favorite", async (c) => {
  if (!(await setFavorite(c.req.param("id"), c.get("user").id, true))) throw new FileError(404, "Ce fichier n'existe plus ou a été mis à la corbeille.");
  return c.json({ favorite: true });
});
filesRoutes.delete("/:id/favorite", async (c) => {
  if (!(await setFavorite(c.req.param("id"), c.get("user").id, false))) throw new FileError(404, "Ce fichier n'existe plus ou a été mis à la corbeille.");
  return c.json({ favorite: false });
});

// PUT /files/:id/thumbnail (multipart : thumbnail, un JPEG de 300 Ko au plus) : enregistre la miniature d'un PDF ou d'une photo.
// Le site l'envoie à l'ouverture d'un ancien fichier qui n'en a pas encore.
filesRoutes.put("/:id/thumbnail", requireRole("admin", "contributor"), async (c) => {
  const id = c.req.param("id");
  if (!/^[0-9a-f-]{36}$/i.test(id)) throw new FileError(404, "Fichier introuvable.");
  const form = await c.req.parseBody().catch(() => null);
  const thumb = form?.thumbnail;
  if (!(thumb instanceof File)) throw new FileError(400, "Aucune miniature reçue.");
  await saveThumbnailBytes(id, new Uint8Array(await thumb.arrayBuffer()));
  return c.json({ ok: true });
});

const actorOf = (c: { get(key: "user"): { id: string; role: "admin" | "contributor" | "reader" } }) => {
  const { id, role } = c.get("user");
  return { id, role };
};

// POST /files/bulk { ids, action: "move" | "trash", folderId? } : déplace ou met à la corbeille plusieurs fichiers (200 au maximum).
// Les fichiers que la personne n'a pas le droit de toucher sont ignorés : la réponse indique combien (skipped).
filesRoutes.post("/bulk", requireRole("admin", "contributor"), async (c) => {
  const body = await c.req.json().catch(() => null);
  const data = body && typeof body === "object" ? (body as Record<string, unknown>) : {};
  return c.json(await bulkFiles({ ids: data.ids, action: data.action, folderId: data.folderId }, actorOf(c)));
});

// PATCH /files/:id : modifie un fichier. Champs (tous facultatifs, seuls ceux fournis changent) : title, folderId (null : sans dossier), description,
// categoryId, eventId (null : aucun), themeIds (liste), docDate (null : aucune). Le contributeur ne touche qu'à ses fichiers.
filesRoutes.patch("/:id", requireRole("admin", "contributor"), async (c) => {
  const body = await c.req.json().catch(() => null);
  const patch = body && typeof body === "object" && !Array.isArray(body) ? (body as Record<string, unknown>) : {};
  return c.json({ file: await updateFile(c.req.param("id"), patch, actorOf(c)) });
});

// DELETE /files/:id : met le fichier à la corbeille (récupérable). Le contributeur ne touche qu'à ses fichiers.
filesRoutes.delete("/:id", requireRole("admin", "contributor"), async (c) => {
  await trashFile(c.req.param("id"), actorOf(c));
  return c.json({ ok: true });
});
