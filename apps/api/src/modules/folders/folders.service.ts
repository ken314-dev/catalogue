import { getDb } from "../../core/db";

export type Folder = { id: string; parentId: string | null; name: string; fileCount: number };

export const MAX_FOLDER_DEPTH = 6;

// Erreur "attendue" : son message est destiné à la personne qui utilise le site.
export class FolderError extends Error {
  constructor(
    public status: 400 | 404,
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
