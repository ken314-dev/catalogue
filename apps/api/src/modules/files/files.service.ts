import type { SQL } from "bun";
import { getDb } from "../../core/db";
import { getStorage } from "../../core/storage";
import { thumbPath, saveThumbnailBytes } from "./files.thumbs";
import { contentMatches, detectKind, isViewableInBrowser, safeFileName, type FileKind } from "./files.rules";

export type FileRecord = {
  id: string;
  title: string;
  description: string | null;
  kind: FileKind;
  mimeType: string;
  sizeBytes: number;
  originalName: string;
  docDate: string | null;
  folder: { id: string; name: string } | null;
  category: { id: string; name: string; color: string } | null;
  event: { id: string; name: string; eventDate: string | null } | null;
  themes: { id: string; name: string }[];
  uploadedBy: string | null;
  uploadedByName: string | null; // nom de la personne qui a ajouté le fichier
  favorite: boolean; // dans les favoris de la personne qui consulte
  confidential: boolean; // jamais envoyé à une IA externe : par le fichier lui-même ou par sa catégorie
  confidentialSelf: boolean; // réglage du fichier seul (sans sa catégorie)
  thumbUrl: string | null; // chemin signé de la miniature (valable environ une heure), ou null s'il n'y en a pas
  createdAt: string;
};

// Informations demandées dans le formulaire d'ajout.
export type FileMetadata = {
  categoryId: string;
  themeIds: string[];
  eventId: string | null;
  docDate: string | null;
  folderId: string | null;
};

// Critères de la bibliothèque. Tous facultatifs et cumulables.
export type FileFilters = {
  q?: string;
  kind?: FileKind;
  categoryId?: string;
  eventId?: string;
  themeId?: string;
  folder?: "root" | string; // "root" : fichiers sans dossier ; sinon l'identifiant d'un dossier
  from?: string; // AAAA-MM-JJ, sur la date du document (à défaut, la date d'ajout)
  to?: string;
  favorite?: boolean; // seulement les favoris de la personne qui consulte
  ids?: string[]; // seulement ces fichiers (usage interne : la page Recherche relit les fiches des résultats)
};
export type FileSort = "recent" | "title" | "date";

// Erreur "attendue" : son message est destiné à la personne qui utilise le site.
export class FileError extends Error {
  constructor(
    public status: 400 | 403 | 404 | 409 | 413,
    message: string,
  ) {
    super(message);
    this.name = "FileError";
  }
}

type Row = {
  id: string;
  title: string;
  description: string | null;
  kind: FileKind;
  mime_type: string;
  size_bytes: string | number;
  original_name: string;
  doc_date: string | null;
  folder_id: string | null;
  folder_name: string | null;
  category_id: string | null;
  category_name: string | null;
  category_color: string | null;
  event_id: string | null;
  event_name: string | null;
  event_date: string | null;
  themes: { id: string; name: string }[] | string;
  uploaded_by: string | null;
  uploaded_by_name: string | null;
  favorite: boolean;
  confidential: boolean;
  confidential_self: boolean;
  has_thumb: boolean;
  created_at: Date | string;
};

const toRecord = (r: Row): FileRecord => ({
  id: r.id,
  title: r.title,
  description: r.description,
  kind: r.kind,
  mimeType: r.mime_type,
  sizeBytes: Number(r.size_bytes),
  originalName: r.original_name,
  docDate: r.doc_date,
  folder: r.folder_id ? { id: r.folder_id, name: r.folder_name ?? "" } : null,
  category: r.category_id ? { id: r.category_id, name: r.category_name ?? "", color: r.category_color ?? "#6366f1" } : null,
  event: r.event_id ? { id: r.event_id, name: r.event_name ?? "", eventDate: r.event_date } : null,
  themes: typeof r.themes === "string" ? JSON.parse(r.themes) : (r.themes ?? []),
  uploadedBy: r.uploaded_by,
  uploadedByName: r.uploaded_by_name,
  favorite: r.favorite,
  confidential: r.confidential,
  confidentialSelf: r.confidential_self,
  thumbUrl: r.has_thumb ? thumbPath(r.id) : null,
  createdAt: new Date(r.created_at).toISOString(),
});

// Mots saisis par la personne, rendus inoffensifs pour une recherche "contient" (les % et _ sont des jokers en SQL).
const likeEscape = (s: string) => s.replace(/[\\%_]/g, (m) => `\\${m}`);

// Nombre de fichiers par type pour les critères en cours (hors critère de type : les onglets "Tous, Documents, Audios, Photos").
export type KindCounts = { all: number; document: number; audio: number; image: number };

// Lit des fichiers avec leur dossier, leur catégorie, leur événement et leurs thèmes.
// `id` : un seul fichier ; sinon la liste filtrée et triée, par pages (avec `withCounts` : le nombre de fichiers de chaque type).
// Un dossier choisi comprend aussi ses sous-dossiers ; "root" désigne les fichiers sans dossier.
async function selectFiles(sql: SQL, opts: { id?: string; userId?: string; limit: number; offset?: number; filters?: FileFilters; sort?: FileSort; withCounts?: boolean }): Promise<{ files: FileRecord[]; total: number; counts?: KindCounts }> {
  const f = opts.filters ?? {};
  const id = opts.id ?? null;
  const userId = opts.userId ?? null;
  const q = f.q?.trim() || null;
  const scope = f.folder === undefined ? "all" : f.folder === "root" ? "root" : "folder";
  const folderId = scope === "folder" ? (f.folder as string) : null;
  const common = sql`
    f.deleted_at is null
      and (${id}::uuid is null or f.id = ${id}::uuid)
      and (${f.ids ? JSON.stringify(f.ids) : null}::text is null or f.id in (select jsonb_array_elements_text(${f.ids ? JSON.stringify(f.ids) : null}::text::jsonb)::uuid))
      and (${f.favorite ? true : false}::boolean = false or exists (select 1 from favorites fv where fv.file_id = f.id and fv.user_id = ${userId}::uuid))
      and (${f.categoryId ?? null}::uuid is null or f.category_id = ${f.categoryId ?? null}::uuid)
      and (${f.eventId ?? null}::uuid is null or f.event_id = ${f.eventId ?? null}::uuid)
      and (${f.themeId ?? null}::uuid is null or exists (select 1 from file_themes ft where ft.file_id = f.id and ft.theme_id = ${f.themeId ?? null}::uuid))
      and (${scope}::text = 'all' or (${scope}::text = 'root' and f.folder_id is null)
           or (${scope}::text = 'folder' and f.folder_id in (
                with recursive d as (select fo2.id from folders fo2 where fo2.id = ${folderId}::uuid
                                     union all select c2.id from folders c2 join d on c2.parent_id = d.id)
                select id from d)))
      and (${f.from ?? null}::date is null or coalesce(f.doc_date, (f.created_at at time zone 'Africa/Douala')::date) >= ${f.from ?? null}::date)
      and (${f.to ?? null}::date is null or coalesce(f.doc_date, (f.created_at at time zone 'Africa/Douala')::date) <= ${f.to ?? null}::date)
      and (${q}::text is null
           or f.meta_tsv @@ websearch_to_tsquery('public.fr_unaccent'::regconfig, ${q}::text)
           or lower(public.f_unaccent(f.title)) like '%' || lower(public.f_unaccent(${q ? likeEscape(q) : null}::text)) || '%'
           or e.name_norm like '%' || lower(public.f_unaccent(${q ? likeEscape(q) : null}::text)) || '%'
           or lower(public.f_unaccent(c.name)) like '%' || lower(public.f_unaccent(${q ? likeEscape(q) : null}::text)) || '%'
           or exists (select 1 from file_themes ft join themes t on t.id = ft.theme_id
                      where ft.file_id = f.id and t.name_norm like '%' || lower(public.f_unaccent(${q ? likeEscape(q) : null}::text)) || '%'))`;
  const rows = await sql`
    select f.id, f.title, f.description, f.kind, f.mime_type, f.size_bytes, f.original_name, f.doc_date::text as doc_date, f.created_at, f.uploaded_by, (select u.name from users u where u.id = f.uploaded_by) as uploaded_by_name,
           exists (select 1 from favorites fv where fv.file_id = f.id and fv.user_id = ${userId}::uuid) as favorite, (f.thumb_key is not null) as has_thumb,
           (f.confidential or coalesce(c.confidential, false)) as confidential, f.confidential as confidential_self,
           f.folder_id, fo.name as folder_name,
           f.category_id, c.name as category_name, c.color as category_color,
           f.event_id, e.name as event_name, e.event_date::text as event_date,
           coalesce((select json_agg(json_build_object('id', t.id, 'name', t.name) order by t.name)
                     from file_themes ft join themes t on t.id = ft.theme_id where ft.file_id = f.id), '[]'::json) as themes,
           count(*) over()::int as total
    from files f
    left join folders fo on fo.id = f.folder_id
    left join categories c on c.id = f.category_id
    left join events e on e.id = f.event_id
    where ${common}
      and (${f.kind ?? null}::text is null or f.kind::text = ${f.kind ?? null}::text)
    order by (case when ${opts.sort ?? "recent"}::text = 'title' then lower(f.title) end) asc nulls last,
             (case when ${opts.sort ?? "recent"}::text = 'date' then coalesce(f.doc_date, (f.created_at at time zone 'Africa/Douala')::date) end) desc nulls last,
             f.created_at desc
    limit ${opts.limit} offset ${opts.offset ?? 0}`;
  const list = rows as (Row & { total: number })[];
  let counts: KindCounts | undefined;
  if (opts.withCounts) {
    const perKind = (await sql`
      select f.kind::text as kind, count(*)::int as n
      from files f left join events e on e.id = f.event_id left join categories c on c.id = f.category_id
      where ${common}
      group by f.kind`) as { kind: string; n: number }[];
    const n = (kind: string) => perKind.find((r) => r.kind === kind)?.n ?? 0;
    counts = { all: perKind.reduce((sum, r) => sum + r.n, 0), document: n("document"), audio: n("audio"), image: n("image") };
  }
  return { files: list.map(toRecord), total: list[0]?.total ?? 0, counts };
}

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
export const MAX_THEMES_PER_FILE = 10;

// Vérifie que la catégorie, l'événement et les thèmes choisis existent bien (avant d'écrire dans le stockage).
async function checkMetadata(sql: SQL, meta: FileMetadata): Promise<void> {
  if (!UUID.test(meta.categoryId) || (await sql`select 1 from categories where id = ${meta.categoryId}::uuid`).length === 0) {
    throw new FileError(400, "Choisis une catégorie valide.");
  }
  if (meta.eventId && (!UUID.test(meta.eventId) || (await sql`select 1 from events where id = ${meta.eventId}::uuid`).length === 0)) {
    throw new FileError(400, "L'événement choisi n'existe plus.");
  }
  if (meta.folderId && (!UUID.test(meta.folderId) || (await sql`select 1 from folders where id = ${meta.folderId}::uuid`).length === 0)) {
    throw new FileError(400, "Le dossier choisi n'existe plus.");
  }
  if (meta.themeIds.length > MAX_THEMES_PER_FILE) throw new FileError(400, `Tu peux choisir ${MAX_THEMES_PER_FILE} thèmes au maximum.`);
  for (const id of meta.themeIds) {
    if (!UUID.test(id) || (await sql`select 1 from themes where id = ${id}::uuid`).length === 0) throw new FileError(400, "Un des thèmes choisis n'existe plus.");
  }
}

async function sha256Hex(bytes: Uint8Array): Promise<string> {
  const hasher = new Bun.CryptoHasher("sha256");
  hasher.update(bytes);
  return hasher.digest("hex");
}

export async function createFile(input: { file: File; thumbnail?: File | null; title: string; description: string | null; meta: FileMetadata; userId: string; maxBytes: number }): Promise<FileRecord> {
  const { file, thumbnail, title, description, meta, userId, maxBytes } = input;
  if (file.size === 0) throw new FileError(400, "Le fichier est vide.");
  if (file.size > maxBytes) throw new FileError(413, `Le fichier dépasse la taille maximale (${Math.round(maxBytes / 1024 / 1024)} Mo).`);

  const detected = detectKind(file.name, file.type);
  if (!detected) throw new FileError(400, "Format non accepté. Formats acceptés : documents (PDF, Word, Excel, PowerPoint, texte, OpenDocument), audio (mp3, m4a, wav, ogg, aac) et images (jpg, png, webp, gif).");

  const bytes = new Uint8Array(await file.arrayBuffer());
  if (!contentMatches(detected.kind, detected.mime, bytes)) throw new FileError(400, "Le contenu du fichier ne correspond pas à son type.");

  const sql = getDb();
  await checkMetadata(sql, meta);
  const hash = await sha256Hex(bytes);
  const existing = await sql`select title from files where sha256 = ${hash} and deleted_at is null limit 1`;
  if (existing.length > 0) throw new FileError(409, `Ce fichier existe déjà dans le catalogue : « ${existing[0].title} ».`);

  const key = `files/${new Date().getUTCFullYear()}/${crypto.randomUUID()}-${safeFileName(file.name)}`;
  const storage = getStorage();
  await storage.write(key, bytes, { type: detected.mime });

  try {
    const id = await sql.begin(async (tx) => {
      const rows = await tx`
        insert into files (title, description, kind, mime_type, size_bytes, sha256, storage_key, original_name, category_id, event_id, doc_date, folder_id, uploaded_by)
        values (${title}, ${description}, ${detected.kind}::file_kind, ${detected.mime}, ${file.size}, ${hash}, ${key}, ${file.name},
                ${meta.categoryId}::uuid, ${meta.eventId}::uuid, ${meta.docDate}::date, ${meta.folderId}::uuid, ${userId}::uuid)
        returning id`;
      const fileId = rows[0].id as string;
      for (const themeId of meta.themeIds) {
        await tx`insert into file_themes (file_id, theme_id) values (${fileId}::uuid, ${themeId}::uuid) on conflict do nothing`;
      }
      return fileId;
    });
    // La miniature est un plus : si elle est refusée ou si son enregistrement échoue, le fichier est quand même ajouté.
    if (thumbnail && (detected.kind === "image" || detected.mime === "application/pdf")) {
      await saveThumbnailBytes(id, new Uint8Array(await thumbnail.arrayBuffer())).catch(() => {});
    }
    return (await selectFiles(sql, { id, userId, limit: 1 })).files[0];
  } catch (err) {
    // La base a refusé : on retire le fichier du stockage pour ne pas laisser d'orphelin.
    await storage.delete(key).catch(() => {});
    throw err;
  }
}

export async function listFiles(opts: { userId: string; limit: number; offset: number; filters: FileFilters; sort: FileSort }): Promise<{ files: FileRecord[]; total: number; counts: KindCounts }> {
  const r = await selectFiles(getDb(), { ...opts, withCounts: true });
  return { files: r.files, total: r.total, counts: r.counts as KindCounts };
}

// Plusieurs fichiers d'un coup (hors corbeille), dans l'ordre demandé.
export async function getFilesByIds(ids: string[], userId: string): Promise<FileRecord[]> {
  const valid = ids.filter((i) => UUID.test(i));
  if (valid.length === 0) return [];
  const { files } = await selectFiles(getDb(), { userId, limit: valid.length, filters: { ids: valid } });
  const byId = new Map(files.map((f) => [f.id, f]));
  return valid.map((i) => byId.get(i)).filter((f): f is FileRecord => !!f);
}

// Un seul fichier (hors corbeille), ou undefined.
export async function getFile(id: string, userId?: string): Promise<FileRecord | undefined> {
  if (!UUID.test(id)) return undefined;
  return (await selectFiles(getDb(), { id, userId, limit: 1 })).files[0];
}

// Ajoute (ou retire) un fichier des favoris de la personne. Chacun a ses propres favoris. Renvoie false si le fichier n'existe pas (ou est à la corbeille).
export async function setFavorite(fileId: string, userId: string, on: boolean): Promise<boolean> {
  if (!UUID.test(fileId)) return false;
  const sql = getDb();
  if ((await sql`select 1 from files where id = ${fileId}::uuid and deleted_at is null`).length === 0) return false;
  if (on) await sql`insert into favorites (user_id, file_id) values (${userId}::uuid, ${fileId}::uuid) on conflict do nothing`;
  else await sql`delete from favorites where user_id = ${userId}::uuid and file_id = ${fileId}::uuid`;
  return true;
}

const URL_LIFETIME_SECONDS = 300;

// Lien temporaire (5 minutes) vers le fichier : le navigateur le télécharge directement depuis le stockage.
export async function createFileUrl(id: string, download: boolean, userId: string): Promise<{ url: string; expiresIn: number }> {
  const sql = getDb();
  const rows = await sql`select storage_key, original_name, mime_type from files where id::text = ${id} and deleted_at is null limit 1`;
  if (rows.length === 0) throw new FileError(404, "Fichier introuvable.");
  const { storage_key, original_name, mime_type } = rows[0] as { storage_key: string; original_name: string; mime_type: string };

  const inline = !download && isViewableInBrowser(mime_type);
  const disposition = `${inline ? "inline" : "attachment"}; filename*=UTF-8''${encodeURIComponent(original_name)}`;
  const url = getStorage().presign(storage_key, { expiresIn: URL_LIFETIME_SECONDS, method: "GET", contentDisposition: disposition });
  // Chaque lien demandé est une consultation (alimente le graphique de l'accueil). Une panne du journal ne doit pas empêcher d'ouvrir le fichier.
  await sql`insert into activity_log (user_id, action, file_id, detail) values (${userId}::uuid, ${download ? "download" : "open"}, ${id}::uuid, null)`.catch((err: unknown) => console.error("journal :", err));
  return { url, expiresIn: URL_LIFETIME_SECONDS };
}

// Le contenu d'un fichier affichable (PDF, image, audio), relayé par l'API pour que la visionneuse PDF du site puisse le lire sans réglage CORS du stockage.
// Chaque lecture compte comme une consultation.
export async function readFileContent(id: string, userId: string, log = true): Promise<{ stream: ReadableStream<Uint8Array>; mimeType: string; sizeBytes: number; originalName: string }> {
  if (!UUID.test(id)) throw new FileError(404, "Fichier introuvable.");
  const sql = getDb();
  const rows = await sql`select storage_key, original_name, mime_type, size_bytes from files where id = ${id}::uuid and deleted_at is null limit 1`;
  if (rows.length === 0) throw new FileError(404, "Fichier introuvable.");
  const r = rows[0] as { storage_key: string; original_name: string; mime_type: string; size_bytes: string | number };
  if (!isViewableInBrowser(r.mime_type)) throw new FileError(400, "Ce type de fichier ne s'affiche pas dans le navigateur : télécharge-le.");
  if (log) await sql`insert into activity_log (user_id, action, file_id, detail) values (${userId}::uuid, 'open', ${id}::uuid, null)`.catch((err: unknown) => console.error("journal :", err));
  return { stream: getStorage().file(r.storage_key).stream(), mimeType: r.mime_type, sizeBytes: Number(r.size_bytes), originalName: r.original_name };
}
