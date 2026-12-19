import { getDb } from "../../core/db";
import { getStorage } from "../../core/storage";
import { isValidDate } from "../catalog";
import { FileError, getFile, type FileRecord } from "./files.service";

// Qui agit : l'administrateur gère tous les fichiers, le contributeur seulement ceux qu'il a ajoutés, le lecteur aucun.
export type Actor = { id: string; role: "admin" | "contributor" | "reader" };

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
export const MAX_BULK = 200;

export const canManage = (actor: Actor, uploadedBy: string | null): boolean => actor.role === "admin" || (actor.role === "contributor" && uploadedBy === actor.id);

const FORBIDDEN = "Tu ne peux modifier que les fichiers que tu as ajoutés.";

// Écrit une ligne dans le journal des actions (une panne du journal ne doit jamais empêcher l'action elle-même).
async function logAction(actor: Actor, action: string, fileId: string | null, detail: Record<string, unknown>): Promise<void> {
  await getDb()`insert into activity_log (user_id, action, file_id, detail) values (${actor.id}::uuid, ${action}, ${fileId}::uuid, ${JSON.stringify(detail)}::jsonb)`.catch((err: unknown) => console.error("journal :", err));
}

type Owned = { id: string; title: string; uploaded_by: string | null; folder_id: string | null };

// Lit un fichier (hors corbeille, ou seulement dans la corbeille) et vérifie que l'acteur a le droit d'y toucher.
async function readOwned(id: string, actor: Actor, inTrash: boolean): Promise<Owned> {
  if (!UUID.test(id)) throw new FileError(404, "Fichier introuvable.");
  const rows = await getDb()`select id, title, uploaded_by, folder_id from files where id = ${id}::uuid and (deleted_at is not null) = ${inTrash}`;
  if (rows.length === 0) throw new FileError(404, inTrash ? "Ce fichier n'est plus dans la corbeille." : "Fichier introuvable.");
  const row = rows[0] as Owned;
  if (!canManage(actor, row.uploaded_by)) throw new FileError(403, FORBIDDEN);
  return row;
}

async function checkFolder(folderId: string | null): Promise<void> {
  if (folderId === null) return;
  if (!UUID.test(folderId) || (await getDb()`select 1 from folders where id = ${folderId}::uuid`).length === 0) throw new FileError(400, "Le dossier de destination n'existe plus.");
}

export const MAX_THEMES = 10;
const EDITABLE = ["title", "folderId", "description", "categoryId", "eventId", "themeIds", "docDate", "confidential"] as const;

// Modifie un fichier : titre, dossier (null : sans dossier), description, catégorie, événement, thèmes, date du document.
// Seuls les champs présents dans `patch` changent ; un champ présent avec null (ou "") se vide quand c'est permis (tout sauf le titre et la catégorie).
export async function updateFile(id: string, patch: Record<string, unknown>, actor: Actor): Promise<FileRecord> {
  if (!EDITABLE.some((k) => k in patch)) throw new FileError(400, "Rien à modifier.");
  const current = await readOwned(id, actor, false);
  const sql = getDb();
  const has = (k: (typeof EDITABLE)[number]) => k in patch && patch[k] !== undefined;
  const str = (v: unknown) => (typeof v === "string" ? v.trim() : "");

  let title = current.title;
  if (has("title")) {
    title = typeof patch.title === "string" ? patch.title.replace(/\s+/g, " ").trim() : "";
    if (!title) throw new FileError(400, "Donne un titre au fichier.");
    if (title.length > 200) throw new FileError(400, "Le titre est trop long (200 caractères maximum).");
  }
  let folderId = current.folder_id;
  if (has("folderId")) {
    folderId = str(patch.folderId) || null;
    await checkFolder(folderId);
  }
  const extra: Record<string, unknown> = {}; // champs « fiche » modifiés, pour le journal
  let description: string | null | undefined;
  if (has("description")) {
    if (patch.description !== null && typeof patch.description !== "string") throw new FileError(400, "La description n'est pas valide.");
    description = str(patch.description) || null;
    if (description && description.length > 2000) throw new FileError(400, "La description est trop longue (2000 caractères maximum).");
    extra.description = true;
  }
  let categoryId: string | undefined;
  if (has("categoryId")) {
    categoryId = str(patch.categoryId);
    if (!UUID.test(categoryId) || (await sql`select 1 from categories where id = ${categoryId}::uuid`).length === 0) throw new FileError(400, "Choisis une catégorie valide.");
    extra.categoryId = categoryId;
  }
  let eventId: string | null | undefined;
  if (has("eventId")) {
    eventId = str(patch.eventId) || null;
    if (eventId && (!UUID.test(eventId) || (await sql`select 1 from events where id = ${eventId}::uuid`).length === 0)) throw new FileError(400, "L'événement choisi n'existe plus.");
    extra.eventId = eventId;
  }
  let docDate: string | null | undefined;
  if (has("docDate")) {
    docDate = str(patch.docDate) || null;
    if (docDate && !isValidDate(docDate)) throw new FileError(400, "La date du document n'est pas valide.");
    extra.docDate = docDate;
  }
  let confidential: boolean | undefined;
  if (has("confidential")) {
    if (typeof patch.confidential !== "boolean") throw new FileError(400, "Le réglage « confidentiel » n'est pas valide.");
    confidential = patch.confidential;
    extra.confidential = confidential;
  }
  let themeIds: string[] | undefined;
  if (has("themeIds")) {
    if (!Array.isArray(patch.themeIds) || patch.themeIds.some((x) => typeof x !== "string")) throw new FileError(400, "La liste des thèmes n'est pas valide.");
    themeIds = [...new Set(patch.themeIds as string[])];
    if (themeIds.length > MAX_THEMES) throw new FileError(400, `Tu peux choisir ${MAX_THEMES} thèmes au maximum.`);
    for (const t of themeIds) if (!UUID.test(t) || (await sql`select 1 from themes where id = ${t}::uuid`).length === 0) throw new FileError(400, "Un des thèmes choisis n'existe plus.");
    extra.themes = themeIds.length;
  }

  await sql.begin(async (tx) => {
    await tx`update files set title = ${title}, folder_id = ${folderId}::uuid where id = ${id}::uuid`;
    if (description !== undefined) await tx`update files set description = ${description} where id = ${id}::uuid`;
    if (categoryId !== undefined) await tx`update files set category_id = ${categoryId}::uuid where id = ${id}::uuid`;
    if (eventId !== undefined) await tx`update files set event_id = ${eventId}::uuid where id = ${id}::uuid`;
    if (confidential !== undefined) await tx`update files set confidential = ${confidential} where id = ${id}::uuid`;
    if (docDate !== undefined) await tx`update files set doc_date = ${docDate}::date where id = ${id}::uuid`;
    if (themeIds !== undefined) {
      await tx`delete from file_themes where file_id = ${id}::uuid`;
      for (const t of themeIds) await tx`insert into file_themes (file_id, theme_id) values (${id}::uuid, ${t}::uuid)`;
    }
  });
  if (title !== current.title) await logAction(actor, "file_rename", id, { from: current.title, to: title });
  if (folderId !== current.folder_id) await logAction(actor, "file_move", id, { from: current.folder_id, to: folderId });
  if (Object.keys(extra).length > 0) await logAction(actor, "file_edit", id, extra);
  const record = await getFile(id, actor.id);
  if (!record) throw new FileError(404, "Fichier introuvable.");
  return record;
}

// Met un fichier à la corbeille (il disparaît de la bibliothèque mais reste récupérable).
export async function trashFile(id: string, actor: Actor): Promise<void> {
  const current = await readOwned(id, actor, false);
  await getDb()`update files set deleted_at = now(), deleted_by = ${actor.id}::uuid where id = ${id}::uuid`;
  await logAction(actor, "file_trash", id, { title: current.title });
}

// Action sur plusieurs fichiers à la fois : déplacer ou mettre à la corbeille. Les fichiers que l'acteur n'a pas le droit de toucher sont ignorés (skipped).
export async function bulkFiles(input: { ids: unknown; action: unknown; folderId?: unknown }, actor: Actor): Promise<{ done: number; skipped: number }> {
  const ids = Array.isArray(input.ids) ? [...new Set(input.ids.filter((x): x is string => typeof x === "string"))] : [];
  if (ids.length === 0) throw new FileError(400, "Aucun fichier sélectionné.");
  if (ids.length > MAX_BULK) throw new FileError(400, `Tu peux traiter ${MAX_BULK} fichiers à la fois au maximum.`);
  if (ids.some((x) => !UUID.test(x))) throw new FileError(400, "Un des fichiers sélectionnés n'est pas valide.");
  if (input.action !== "move" && input.action !== "trash") throw new FileError(400, "Action inconnue.");

  const sql = getDb();
  const rows = (await sql`select id, uploaded_by from files where id = any(${ids}::uuid[]) and deleted_at is null`) as { id: string; uploaded_by: string | null }[];
  const allowed = rows.filter((r) => canManage(actor, r.uploaded_by)).map((r) => r.id);

  if (input.action === "move") {
    const folderId = typeof input.folderId === "string" && input.folderId ? input.folderId : null;
    await checkFolder(folderId);
    if (allowed.length > 0) await sql`update files set folder_id = ${folderId}::uuid where id = any(${allowed}::uuid[])`;
    await logAction(actor, "files_move", null, { count: allowed.length, to: folderId });
  } else {
    if (allowed.length > 0) await sql`update files set deleted_at = now(), deleted_by = ${actor.id}::uuid where id = any(${allowed}::uuid[])`;
    await logAction(actor, "files_trash", null, { count: allowed.length });
  }
  return { done: allowed.length, skipped: ids.length - allowed.length };
}

// ---------- Corbeille ----------

export type TrashRecord = {
  id: string;
  title: string;
  kind: "document" | "audio" | "image";
  mimeType: string;
  sizeBytes: number;
  originalName: string;
  folderName: string | null;
  deletedAt: string;
  deletedBy: string | null;
};

// Les fichiers de la corbeille, du plus récent au plus ancien : tous pour l'administrateur, les siens pour le contributeur.
export async function listTrash(actor: Actor): Promise<TrashRecord[]> {
  const rows = await getDb()`
    select f.id, f.title, f.kind, f.mime_type, f.size_bytes, f.original_name, fo.name as folder_name, f.deleted_at, u.name as deleted_by
    from files f
    left join folders fo on fo.id = f.folder_id
    left join users u on u.id = f.deleted_by
    where f.deleted_at is not null and (${actor.role}::text = 'admin' or f.uploaded_by = ${actor.id}::uuid)
    order by f.deleted_at desc`;
  return (rows as { id: string; title: string; kind: TrashRecord["kind"]; mime_type: string; size_bytes: string | number; original_name: string; folder_name: string | null; deleted_at: Date | string; deleted_by: string | null }[]).map((r) => ({
    id: r.id,
    title: r.title,
    kind: r.kind,
    mimeType: r.mime_type,
    sizeBytes: Number(r.size_bytes),
    originalName: r.original_name,
    folderName: r.folder_name,
    deletedAt: new Date(r.deleted_at).toISOString(),
    deletedBy: r.deleted_by,
  }));
}

// Sort un fichier de la corbeille. Il retrouve son dossier s'il existe encore, sinon il revient « sans dossier ».
// Refusé si un fichier identique a été ajouté depuis (le catalogue n'accepte pas les doublons).
export async function restoreFile(id: string, actor: Actor): Promise<FileRecord> {
  const current = await readOwned(id, actor, true);
  const sql = getDb();
  const twin = await sql`select b.title from files a join files b on b.sha256 = a.sha256 and b.deleted_at is null and b.id <> a.id where a.id = ${id}::uuid limit 1`;
  if (twin.length > 0) throw new FileError(409, `Un fichier identique existe déjà dans le catalogue : « ${twin[0].title} ». Supprime-le définitivement ou garde celui-là.`);
  await sql`update files set deleted_at = null, deleted_by = null where id = ${id}::uuid`;
  await logAction(actor, "file_restore", id, { title: current.title });
  const record = await getFile(id, actor.id);
  if (!record) throw new FileError(404, "Fichier introuvable.");
  return record;
}

// Efface définitivement des fichiers de la corbeille : d'abord le fichier lui-même (stockage), puis sa fiche. Irréversible.
async function purge(rows: { id: string; storage_key: string; thumb_key: string | null; title: string }[], actor: Actor): Promise<number> {
  const sql = getDb();
  const storage = getStorage();
  let n = 0;
  for (const row of rows) {
    await storage.delete(row.storage_key);
    if (row.thumb_key) await storage.delete(row.thumb_key).catch(() => {});
    await sql`delete from files where id = ${row.id}::uuid and deleted_at is not null`;
    await logAction(actor, "file_purge", row.id, { title: row.title });
    n++;
  }
  return n;
}

export async function purgeFile(id: string, actor: Actor): Promise<void> {
  await readOwned(id, actor, true);
  const rows = (await getDb()`select id, storage_key, thumb_key, title from files where id = ${id}::uuid and deleted_at is not null`) as { id: string; storage_key: string; thumb_key: string | null; title: string }[];
  await purge(rows, actor);
}

// Vide toute la corbeille (administrateur). Renvoie le nombre de fichiers effacés.
export async function emptyTrash(actor: Actor): Promise<number> {
  if (actor.role !== "admin") throw new FileError(403, "Seul l'administrateur peut vider la corbeille.");
  const rows = (await getDb()`select id, storage_key, thumb_key, title from files where deleted_at is not null`) as { id: string; storage_key: string; thumb_key: string | null; title: string }[];
  return purge(rows, actor);
}
