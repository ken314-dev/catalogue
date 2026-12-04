import { getDb } from "../../core/db";

export type Folder = { id: string; parentId: string | null; name: string; fileCount: number };

export const MAX_FOLDER_DEPTH = 6;

// Erreur "attendue" : son message est destiné à la personne qui utilise le site.
export class FolderError extends Error {
  constructor(
    public status: 400 | 403 | 404 | 409,
    message: string,
  ) {
    super(message);
    this.name = "FolderError";
  }
}

type Row = { id: string; parent_id: string | null; name: string; file_count: number };
const toFolder = (r: Row): Folder => ({ id: r.id, parentId: r.parent_id, name: r.name, fileCount: r.file_count });

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

// Tous les dossiers, à plat : le site reconstruit l'arbre. fileCount = fichiers placés directement dans le dossier.
export async function listFolders(): Promise<Folder[]> {
  const rows = await getDb()`
    select fo.id, fo.parent_id, fo.name,
           (select count(*) from files f where f.folder_id = fo.id and f.deleted_at is null)::int as file_count
    from folders fo order by lower(fo.name)`;
  return (rows as Row[]).map(toFolder);
}

// Nombre de fichiers qui ne sont dans aucun dossier.
export async function countUnfiled(): Promise<number> {
  const rows = await getDb()`select count(*)::int as n from files where folder_id is null and deleted_at is null`;
  return (rows[0] as { n: number }).n;
}

// Crée un dossier (à la racine ou dans un autre), ou renvoie celui qui existe déjà au même endroit avec ce nom.
export async function createFolder(rawName: unknown, rawParentId: unknown): Promise<{ folder: Folder; created: boolean }> {
  const name = typeof rawName === "string" ? rawName.replace(/\s+/g, " ").trim() : "";
  if (name.length < 1) throw new FolderError(400, "Donne un nom au dossier.");
  if (name.length > 80) throw new FolderError(400, "Le nom du dossier est trop long (80 caractères maximum).");

  const parentId = typeof rawParentId === "string" && rawParentId ? rawParentId : null;
  const sql = getDb();
  if (parentId) {
    if (!UUID.test(parentId)) throw new FolderError(400, "Le dossier parent n'est pas valide.");
    const depth = await sql`
      with recursive chain as (
        select id, parent_id, 1 as depth from folders where id = ${parentId}::uuid
        union all
        select p.id, p.parent_id, c.depth + 1 from folders p join chain c on p.id = c.parent_id
      ) select max(depth)::int as depth from chain`;
    if (!depth[0]?.depth) throw new FolderError(404, "Le dossier parent n'existe plus.");
    if (depth[0].depth >= MAX_FOLDER_DEPTH) throw new FolderError(400, `Les dossiers ne peuvent pas dépasser ${MAX_FOLDER_DEPTH} niveaux.`);
  }

  const inserted = await sql`insert into folders (name, parent_id) values (${name}, ${parentId}::uuid) on conflict do nothing returning id, parent_id, name, 0 as file_count`;
  if (inserted.length > 0) return { folder: toFolder(inserted[0] as Row), created: true };
  const existing = await sql`
    select fo.id, fo.parent_id, fo.name, (select count(*) from files f where f.folder_id = fo.id and f.deleted_at is null)::int as file_count
    from folders fo where lower(btrim(fo.name)) = lower(${name}) and fo.parent_id is not distinct from ${parentId}::uuid limit 1`;
  if (existing.length === 0) throw new FolderError(400, "Ce dossier n'a pas pu être créé.");
  return { folder: toFolder(existing[0] as Row), created: false };
}

// Écrit une ligne dans le journal des actions (une panne du journal ne doit jamais empêcher l'action elle-même).
async function logAction(userId: string, action: string, detail: Record<string, unknown>): Promise<void> {
  await getDb()`insert into activity_log (user_id, action, file_id, detail) values (${userId}::uuid, ${action}, null, ${JSON.stringify(detail)}::jsonb)`.catch((err: unknown) => console.error("journal :", err));
}

function cleanName(rawName: unknown): string {
  const name = typeof rawName === "string" ? rawName.replace(/\s+/g, " ").trim() : "";
  if (name.length < 1) throw new FolderError(400, "Donne un nom au dossier.");
  if (name.length > 80) throw new FolderError(400, "Le nom du dossier est trop long (80 caractères maximum).");
  return name;
}

async function readFolder(id: string): Promise<Folder> {
  if (!UUID.test(id)) throw new FolderError(404, "Dossier introuvable.");
  const rows = await getDb()`
    select fo.id, fo.parent_id, fo.name, (select count(*) from files f where f.folder_id = fo.id and f.deleted_at is null)::int as file_count
    from folders fo where fo.id = ${id}::uuid`;
  if (rows.length === 0) throw new FolderError(404, "Ce dossier n'existe plus.");
  return toFolder(rows[0] as Row);
}

// Renomme un dossier et/ou le déplace dans un autre (parentId null : à la racine). Seuls les champs fournis changent.
// Refusé : dans lui-même ou l'un de ses sous-dossiers, au-delà de MAX_FOLDER_DEPTH niveaux, ou si le nom existe déjà à l'arrivée.
export async function updateFolder(id: string, input: { name?: unknown; parentId?: unknown; moves: boolean }, userId: string): Promise<Folder> {
  const current = await readFolder(id);
  const sql = getDb();
  const name = input.name === undefined ? current.name : cleanName(input.name);
  let parentId = current.parentId;
  if (input.moves) {
    parentId = typeof input.parentId === "string" && input.parentId ? input.parentId : null;
    if (parentId && !UUID.test(parentId)) throw new FolderError(400, "Le dossier de destination n'est pas valide.");
  }
  if (name === current.name && parentId === current.parentId) return current;

  if (parentId !== current.parentId && parentId) {
    const inside = await sql`
      with recursive d as (
        select id from folders where id = ${id}::uuid
        union all select c.id from folders c join d on c.parent_id = d.id
      ) select 1 from d where id = ${parentId}::uuid`;
    if (inside.length > 0) throw new FolderError(400, "Impossible de déplacer un dossier dans lui-même ou dans l'un de ses sous-dossiers.");

    const depths = await sql`
      with recursive up as (
        select id, parent_id, 1 as depth from folders where id = ${parentId}::uuid
        union all select p.id, p.parent_id, u.depth + 1 from folders p join up u on p.id = u.parent_id
      ), down as (
        select id, 1 as height from folders where id = ${id}::uuid
        union all select c.id, d.height + 1 from folders c join down d on c.parent_id = d.id
      ) select (select max(depth) from up)::int as above, (select max(height) from down)::int as below`;
    const { above, below } = depths[0] as { above: number | null; below: number };
    if (!above) throw new FolderError(404, "Le dossier de destination n'existe plus.");
    if (above + below > MAX_FOLDER_DEPTH) throw new FolderError(400, `Les dossiers ne peuvent pas dépasser ${MAX_FOLDER_DEPTH} niveaux.`);
  }

  const clash = await sql`select 1 from folders where id <> ${id}::uuid and parent_id is not distinct from ${parentId}::uuid and lower(btrim(name)) = lower(${name})`;
  if (clash.length > 0) throw new FolderError(409, `Un dossier « ${name} » existe déjà à cet endroit.`);

  try {
    await sql`update folders set name = ${name}, parent_id = ${parentId}::uuid where id = ${id}::uuid`;
  } catch {
    throw new FolderError(409, `Un dossier « ${name} » existe déjà à cet endroit.`);
  }
  if (name !== current.name) await logAction(userId, "folder_rename", { id, from: current.name, to: name });
  if (parentId !== current.parentId) await logAction(userId, "folder_move", { id, name, from: current.parentId, to: parentId });
  return readFolder(id);
}

// Ce qu'une suppression emporterait : sous-dossiers et fichiers (hors corbeille) du dossier et de tous ses sous-dossiers.
export async function folderImpact(id: string): Promise<{ name: string; subfolders: number; files: number }> {
  const folder = await readFolder(id);
  const rows = await getDb()`
    with recursive d as (
      select id from folders where id = ${id}::uuid
      union all select c.id from folders c join d on c.parent_id = d.id
    ) select (select count(*) from d)::int - 1 as subfolders,
             (select count(*) from files f where f.folder_id in (select id from d) and f.deleted_at is null)::int as files`;
  const r = rows[0] as { subfolders: number; files: number };
  return { name: folder.name, subfolders: r.subfolders, files: r.files };
}

// Supprime un dossier et ses sous-dossiers. Les fichiers qu'ils contenaient vont à la corbeille (restaurables, à la racine).
export async function deleteFolder(id: string, userId: string): Promise<{ deletedFolders: number; trashedFiles: number }> {
  const folder = await readFolder(id);
  const result = await getDb().begin(async (tx) => {
    const trashed = await tx`
      with recursive d as (
        select id from folders where id = ${id}::uuid
        union all select c.id from folders c join d on c.parent_id = d.id
      ) update files set deleted_at = now(), deleted_by = ${userId}::uuid
        where folder_id in (select id from d) and deleted_at is null returning id`;
    const gone = await tx`
      with recursive d as (
        select id from folders where id = ${id}::uuid
        union all select c.id from folders c join d on c.parent_id = d.id
      ) select count(*)::int as n from d`;
    await tx`delete from folders where id = ${id}::uuid`;
    return { deletedFolders: (gone[0] as { n: number }).n, trashedFiles: trashed.length };
  });
  await logAction(userId, "folder_delete", { id, name: folder.name, ...result });
  return result;
}
