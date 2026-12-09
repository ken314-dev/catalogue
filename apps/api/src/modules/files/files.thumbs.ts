import { timingSafeEqual } from "node:crypto";
import { getDb } from "../../core/db";
import { env } from "../../core/env";
import { getStorage } from "../../core/storage";
import { FileError } from "./files.service";

// Miniatures : une petite image JPEG par PDF ou photo, créée par le navigateur au moment de l'ajout (ou à la première ouverture pour les
// fichiers plus anciens) puis stockée à côté des fichiers. Une miniature s'affiche dans une balise <img>, qui ne peut pas envoyer
// l'en-tête de connexion : son adresse est donc signée (HMAC). L'adresse reste identique pendant une heure, pour que le navigateur la garde en cache.

export const MAX_THUMB_BYTES = 300 * 1024;
const HOUR = 3600;

function sign(id: string, exp: number): string {
  if (!env.JWT_SECRET) throw new FileError(400, "La clé secrète du serveur est absente.");
  return new Bun.CryptoHasher("sha256", env.JWT_SECRET).update(`thumb:${id}:${exp}`).digest("hex");
}

// Adresse (relative à l'API) de la miniature d'un fichier. Valable entre 1 h et 2 h, identique pendant toute l'heure en cours.
export function thumbPath(id: string): string {
  const exp = (Math.floor(Date.now() / 1000 / HOUR) + 2) * HOUR;
  return `/thumbs/${id}?exp=${exp}&sig=${sign(id, exp)}`;
}

export function thumbLinkValid(id: string, exp: number, sig: string): boolean {
  if (!Number.isFinite(exp) || exp * 1000 < Date.now()) return false;
  const expected = Buffer.from(sign(id, exp));
  const given = Buffer.from(sig);
  return expected.length === given.length && timingSafeEqual(expected, given);
}

const isJpeg = (b: Uint8Array) => b.length > 4 && b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff;

// Enregistre (ou remplace) la miniature d'un fichier : JPEG de 300 Ko au plus, pour un PDF ou une photo.
export async function saveThumbnailBytes(fileId: string, bytes: Uint8Array): Promise<void> {
  if (bytes.length > MAX_THUMB_BYTES) throw new FileError(413, "La miniature est trop lourde (300 Ko maximum).");
  if (!isJpeg(bytes)) throw new FileError(400, "La miniature doit être une image JPEG.");
  const sql = getDb();
  const rows = (await sql`select kind::text as kind, mime_type from files where id = ${fileId}::uuid and deleted_at is null`) as { kind: string; mime_type: string }[];
  if (rows.length === 0) throw new FileError(404, "Fichier introuvable.");
  if (rows[0].kind !== "image" && rows[0].mime_type !== "application/pdf") throw new FileError(400, "Seuls les PDF et les photos ont une miniature.");
  const key = `thumbs/${fileId}.jpg`;
  await getStorage().write(key, bytes, { type: "image/jpeg" });
  await sql`update files set thumb_key = ${key} where id = ${fileId}::uuid`;
}

// Lit une miniature d'après son adresse signée. Renvoie undefined si le lien est faux, périmé, ou s'il n'y a pas de miniature.
export async function readThumbnail(id: string, exp: number, sig: string): Promise<ReadableStream<Uint8Array> | undefined> {
  if (!/^[0-9a-f-]{36}$/i.test(id) || !thumbLinkValid(id, exp, sig)) return undefined;
  const rows = (await getDb()`select thumb_key from files where id = ${id}::uuid and deleted_at is null and thumb_key is not null`) as { thumb_key: string }[];
  if (rows.length === 0) return undefined;
  return getStorage().file(rows[0].thumb_key).stream();
}
