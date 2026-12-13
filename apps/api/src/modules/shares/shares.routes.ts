import { Hono } from "hono";
import { DatabaseNotConfiguredError } from "../../core/db";
import { StorageNotConfiguredError } from "../../core/storage";
import { requireAuth, requireRole } from "../auth";
import type { AuthEnv } from "../auth/auth.middleware";
import { FileError } from "../files/files.service";
import { safeFileName } from "../files/files.rules";
import { createShare, getShare, isViewable, noteDownload, noteOpen, openStream, parseRange, resolveShare, revokeShare } from "./shares.service";
import { recordShareFailure, ShareError, tooManyFailures } from "./shares.limit";

function toJson(err: unknown, c: { json: (body: unknown, status?: 400 | 403 | 404 | 416 | 429 | 500 | 503) => Response }): Response {
  if (err instanceof FileError) return c.json({ error: err.message }, err.status as 400 | 403 | 404);
  if (err instanceof ShareError) return c.json({ error: err.message }, err.status);
  if (err instanceof StorageNotConfiguredError || err instanceof DatabaseNotConfiguredError) return c.json({ error: err.message }, 503);
  console.error(err);
  return c.json({ error: "Erreur inattendue du serveur." }, 500);
}

// ---- Côté propriétaire (connecté) : /shares/:fileId ----
export const sharesRoutes = new Hono<AuthEnv>();
sharesRoutes.use("*", requireAuth);
sharesRoutes.onError((err, c) => toJson(err, c));

// GET /shares/:fileId : l'état du lien actuel (sans le jeton), ou { share: null }.
sharesRoutes.get("/:fileId", requireRole("admin", "contributor"), async (c) => {
  const u = c.get("user");
  return c.json({ share: await getShare(c.req.param("fileId"), { id: u.id, role: u.role }) });
});

// POST /shares/:fileId { days } : crée (ou remplace) le lien. Le jeton n'est donné que maintenant.
sharesRoutes.post("/:fileId", requireRole("admin", "contributor"), async (c) => {
  const u = c.get("user");
  const body = (await c.req.json().catch(() => ({}))) as { days?: unknown };
  const created = await createShare(c.req.param("fileId"), body?.days, { id: u.id, role: u.role });
  return c.json(created, 201);
});

// DELETE /shares/:fileId : révoque le lien.
sharesRoutes.delete("/:fileId", requireRole("admin", "contributor"), async (c) => {
  const u = c.get("user");
  await revokeShare(c.req.param("fileId"), { id: u.id, role: u.role });
  return c.json({ ok: true });
});

// ---- Côté public (sans compte) : /share/:token ----
export const publicShareRoutes = new Hono();
publicShareRoutes.onError((err, c) => toJson(err, c));

const SECURITY = { "Cache-Control": "no-store", "Referrer-Policy": "no-referrer", "X-Robots-Tag": "noindex, nofollow" };
const INVALID = "Ce lien n'existe pas, a expiré ou a été révoqué.";

publicShareRoutes.use("*", async (c, next) => {
  await next();
  for (const [k, v] of Object.entries(SECURITY)) c.res.headers.set(k, v);
});

const clientKey = (c: { req: { header: (n: string) => string | undefined } }): string => c.req.header("x-forwarded-for")?.split(",")[0]?.trim() || "local";

// Cherche le fichier derrière le jeton, en comptant les échecs par adresse.
async function lookup(c: Parameters<typeof clientKey>[0], token: string) {
  const key = clientKey(c);
  if (tooManyFailures(key)) throw new ShareError(429, "Trop d'essais. Réessaie dans quelques minutes.");
  const shared = await resolveShare(token);
  if (!shared) {
    recordShareFailure(key);
    throw new ShareError(404, INVALID);
  }
  return shared;
}

// GET /share/:token : les informations du fichier partagé (compte une ouverture).
publicShareRoutes.get("/:token", async (c) => {
  const s = await lookup(c, c.req.param("token"));
  await noteOpen(s);
  return c.json({ title: s.title, originalName: s.originalName, kind: s.kind, mimeType: s.mimeType, sizeBytes: s.sizeBytes, viewable: isViewable(s), expiresAt: s.expiresAt });
});

// GET /share/:token/content : le fichier lu dans la page (PDF, audio, photo seulement), avec prise en charge des plages d'octets.
publicShareRoutes.get("/:token/content", async (c) => {
  const s = await lookup(c, c.req.param("token"));
  if (!isViewable(s)) throw new FileError(400, "Ce format s'ouvre après téléchargement.");
  const range = parseRange(c.req.header("range"), s.sizeBytes);
  const base = { "Content-Type": s.mimeType, "Accept-Ranges": "bytes", "Content-Disposition": `inline; filename*=UTF-8''${encodeURIComponent(s.originalName)}`, ...SECURITY };
  if (range === "invalid") return new Response(null, { status: 416, headers: { ...base, "Content-Range": `bytes */${s.sizeBytes}` } });
  if (range) {
    return new Response(openStream(s, range), { status: 206, headers: { ...base, "Content-Length": String(range.end - range.start + 1), "Content-Range": `bytes ${range.start}-${range.end}/${s.sizeBytes}` } });
  }
  return new Response(openStream(s), { headers: { ...base, "Content-Length": String(s.sizeBytes) } });
});

// GET /share/:token/download : téléchargement, pour tous les formats.
publicShareRoutes.get("/:token/download", async (c) => {
  const s = await lookup(c, c.req.param("token"));
  await noteDownload(s);
  const name = safeFileName(s.originalName);
  return new Response(openStream(s), {
    headers: { "Content-Type": s.mimeType, "Content-Length": String(s.sizeBytes), "Content-Disposition": `attachment; filename="${name.replace(/[^\x20-\x7e]/g, "_").replace(/"/g, "")}"; filename*=UTF-8''${encodeURIComponent(s.originalName)}`, ...SECURITY },
  });
});
