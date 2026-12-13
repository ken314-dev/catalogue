import { randomBytes } from "node:crypto";
import { getDb } from "../../core/db";
import { getStorage } from "../../core/storage";
import { canManage, type Actor } from "../files/files.manage";
import { isViewableInBrowser } from "../files/files.rules";
import { FileError, getFile } from "../files/files.service";

// Partage par lien : une adresse publique, sans compte, en lecture seule, qui expire et qui peut être révoquée à tout moment.
// Le fichier est relayé par notre API (jamais un lien direct vers le stockage) : expiration et révocation agissent tout de suite.

export const SHARE_DAYS = [1, 7, 30, 90] as const;
export const DEFAULT_SHARE_DAYS = 7;
const TOKEN_FORMAT = /^[A-Za-z0-9_-]{43}$/;
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const FORBIDDEN = "Tu ne peux partager que les fichiers que tu as ajoutés.";

export const hashToken = (token: string): string => new Bun.CryptoHasher("sha256").update(token).digest("hex");

async function log(userId: string | null, action: string, fileId: string, detail: Record<string, unknown>): Promise<void> {
  await getDb()`insert into activity_log (user_id, action, file_id, detail) values (${userId}::uuid, ${action}, ${fileId}::uuid, ${JSON.stringify(detail)}::jsonb)`.catch((err: unknown) => console.error("journal :", err));
}

// Le fichier doit exister (hors corbeille) et l'acteur doit pouvoir le gérer (administrateur, ou contributeur propriétaire).
async function manageable(fileId: string, actor: Actor): Promise<{ id: string }> {
  const file = UUID.test(fileId) ? await getFile(fileId) : undefined;
  if (!file) throw new FileError(404, "Ce fichier n'existe plus ou a été mis à la corbeille.");
  if (!canManage(actor, file.uploadedBy)) throw new FileError(403, FORBIDDEN);
  return file;
}

export type ShareInfo = { createdAt: string; expiresAt: string; expired: boolean; opens: number; lastOpenedAt: string | null };

// Crée le lien d'un fichier (ou remplace l'ancien : l'ancienne adresse cesse de marcher). Le jeton n'est renvoyé que cette fois-là.
export async function createShare(fileId: string, days: unknown, actor: Actor): Promise<{ token: string; expiresAt: string }> {
  const nb = days === undefined ? DEFAULT_SHARE_DAYS : Number(days);
  if (!(SHARE_DAYS as readonly number[]).includes(nb)) throw new FileError(400, `Durée de validité : ${SHARE_DAYS.join(", ")} jours.`);
  await manageable(fileId, actor);
  const token = randomBytes(32).toString("base64url");
  const rows = (await getDb()`
    insert into share_links (file_id, token_hash, expires_at, created_by)
    values (${fileId}::uuid, ${hashToken(token)}, now() + make_interval(days => ${nb}::int), ${actor.id}::uuid)
    on conflict (file_id) do update set token_hash = excluded.token_hash, expires_at = excluded.expires_at, revoked_at = null,
      opens = 0, last_opened_at = null, created_by = excluded.created_by, created_at = now()
    returning expires_at`) as { expires_at: Date | string }[];
  await log(actor.id, "share_create", fileId, { days: nb });
  return { token, expiresAt: new Date(rows[0].expires_at).toISOString() };
}

// Le lien actuel d'un fichier (sans le jeton, qu'on ne peut plus retrouver), ou null s'il n'y en a pas ou s'il a été révoqué.
export async function getShare(fileId: string, actor: Actor): Promise<ShareInfo | null> {
  await manageable(fileId, actor);
  const rows = (await getDb()`select created_at, expires_at, opens, last_opened_at from share_links where file_id = ${fileId}::uuid and revoked_at is null`) as { created_at: Date | string; expires_at: Date | string; opens: number; last_opened_at: Date | string | null }[];
  if (rows.length === 0) return null;
  const r = rows[0];
  return { createdAt: new Date(r.created_at).toISOString(), expiresAt: new Date(r.expires_at).toISOString(), expired: new Date(r.expires_at).getTime() <= Date.now(), opens: r.opens, lastOpenedAt: r.last_opened_at ? new Date(r.last_opened_at).toISOString() : null };
}

export async function revokeShare(fileId: string, actor: Actor): Promise<void> {
  await manageable(fileId, actor);
  const done = await getDb()`update share_links set revoked_at = now() where file_id = ${fileId}::uuid and revoked_at is null returning id`;
  if (done.length === 0) throw new FileError(404, "Ce fichier n'a pas de lien de partage actif.");
  await log(actor.id, "share_revoke", fileId, {});
}

type Shared = { shareId: string; fileId: string; storageKey: string; title: string; originalName: string; mimeType: string; sizeBytes: number; kind: string; expiresAt: string };

// Retrouve le fichier derrière un jeton : undefined si le jeton est mal formé, inconnu, révoqué, expiré, ou si le fichier est à la corbeille.
// Les cas d'échec sont volontairement indiscernables pour l'appelant.
export async function resolveShare(token: string): Promise<Shared | undefined> {
  if (!TOKEN_FORMAT.test(token)) return undefined;
  const rows = (await getDb()`
    select s.id as share_id, s.expires_at, f.id as file_id, f.storage_key, f.title, f.original_name, f.mime_type, f.size_bytes, f.kind::text as kind
    from share_links s join files f on f.id = s.file_id
    where s.token_hash = ${hashToken(token)} and s.revoked_at is null and s.expires_at > now() and f.deleted_at is null`) as {
    share_id: string; expires_at: Date | string; file_id: string; storage_key: string; title: string; original_name: string; mime_type: string; size_bytes: string | number; kind: string;
  }[];
  if (rows.length === 0) return undefined;
  const r = rows[0];
  return { shareId: r.share_id, fileId: r.file_id, storageKey: r.storage_key, title: r.title, originalName: r.original_name, mimeType: r.mime_type, sizeBytes: Number(r.size_bytes), kind: r.kind, expiresAt: new Date(r.expires_at).toISOString() };
}

// Ouverture de la page partagée : compte l'ouverture et la note dans le journal (sans nom : la personne n'a pas de compte).
export async function noteOpen(s: Shared): Promise<void> {
  await getDb()`update share_links set opens = opens + 1, last_opened_at = now() where id = ${s.shareId}::uuid`.catch((err: unknown) => console.error("partage :", err));
  await log(null, "share_open", s.fileId, { shareId: s.shareId });
}

export const noteDownload = (s: Shared) => log(null, "share_download", s.fileId, { shareId: s.shareId });

export const isViewable = (s: Shared) => isViewableInBrowser(s.mimeType);

// Une plage d'octets demandée par le navigateur (lecture audio, avance rapide) : « bytes=0-99 », « bytes=500- » ou « bytes=-200 ».
export function parseRange(header: string | undefined, size: number): { start: number; end: number } | "invalid" | null {
  if (!header) return null;
  const m = /^bytes=(\d*)-(\d*)$/.exec(header.trim());
  if (!m || (m[1] === "" && m[2] === "")) return "invalid";
  let start: number;
  let end: number;
  if (m[1] === "") {
    const last = Number(m[2]);
    if (last === 0) return "invalid";
    start = Math.max(size - last, 0);
    end = size - 1;
  } else {
    start = Number(m[1]);
    end = m[2] === "" ? size - 1 : Math.min(Number(m[2]), size - 1);
  }
  if (start >= size || start > end) return "invalid";
  return { start, end };
}

export const openStream = (s: Shared, range?: { start: number; end: number }) => {
  const file = getStorage().file(s.storageKey);
  return (range ? file.slice(range.start, range.end + 1) : file).stream();
};
