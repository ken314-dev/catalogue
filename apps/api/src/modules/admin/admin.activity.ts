import { getDb } from "../../core/db";

export type ActivityEntry = { id: number; createdAt: string; action: string; userName: string | null; fileId: string | null; fileTitle: string | null; detail: Record<string, unknown> | null };
// Le détail est stocké en jsonb mais peut être revenu sous forme de texte JSON : on accepte les deux.
function parseDetail(raw: unknown): Record<string, unknown> | null {
  let value = raw;
  if (typeof value === "string") {
    try { value = JSON.parse(value); } catch { return null; }
  }
  return value && typeof value === "object" && !Array.isArray(value) ? (value as Record<string, unknown>) : null;
}

type Row = { id: string | number; created_at: Date | string; action: string; user_name: string | null; file_id: string | null; file_title: string | null; detail: Record<string, unknown> | null };

// Les dernières actions, les plus récentes d'abord (`onlyActions` : sans les simples consultations et téléchargements). `before` (identifiant de la dernière ligne vue) demande la page suivante.
export async function listActivity(limit: number, before: number | null, onlyActions = false): Promise<{ entries: ActivityEntry[]; next: number | null }> {
  const rows = (await getDb()`
    select a.id, a.created_at, a.action, u.name as user_name, a.file_id, f.title as file_title, a.detail
    from activity_log a
    left join users u on u.id = a.user_id
    left join files f on f.id = a.file_id
    where (${before}::bigint is null or a.id < ${before}::bigint)
      and (${onlyActions} = false or a.action not in ('open', 'download'))
    order by a.id desc
    limit ${limit + 1}`) as Row[];
  const page = rows.slice(0, limit);
  const entries = page.map((r) => ({ id: Number(r.id), createdAt: new Date(r.created_at).toISOString(), action: r.action, userName: r.user_name, fileId: r.file_id, fileTitle: r.file_title, detail: parseDetail(r.detail) }));
  return { entries, next: rows.length > limit ? entries[entries.length - 1].id : null };
}

// Fichiers (hors corbeille) dont la miniature manque : PDF et photos, les seuls qui en ont une.
// Le site les crée dans le navigateur, un par un, puis les envoie (PUT /files/:id/thumbnail).
export type MissingThumb = { id: string; title: string; mimeType: string; kind: "document" | "image" };
export async function listMissingThumbnails(limit: number): Promise<{ total: number; files: MissingThumb[] }> {
  const sql = getDb();
  const total = (await sql`select count(*)::int as n from files where deleted_at is null and thumb_key is null and (mime_type = 'application/pdf' or kind = 'image')`)[0].n as number;
  const files = (await sql`
    select id, title, mime_type, kind::text as kind from files
    where deleted_at is null and thumb_key is null and (mime_type = 'application/pdf' or kind = 'image')
    order by created_at desc limit ${limit}`) as { id: string; title: string; mime_type: string; kind: "document" | "image" }[];
  return { total, files: files.map((f) => ({ id: f.id, title: f.title, mimeType: f.mime_type, kind: f.kind })) };
}
