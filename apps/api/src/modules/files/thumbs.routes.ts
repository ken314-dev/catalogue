import { Hono } from "hono";
import { readThumbnail } from "./files.thumbs";

// GET /thumbs/:id?exp=...&sig=... : une miniature, sans connexion mais avec une adresse signée par le serveur (voir files.thumbs.ts).
// C'est ce qui permet à une balise <img> de l'afficher. L'adresse change toutes les heures ; le navigateur peut la garder en cache.
export const thumbRoutes = new Hono();

thumbRoutes.get("/:id", async (c) => {
  const stream = await readThumbnail(c.req.param("id"), Number(c.req.query("exp")), c.req.query("sig") ?? "").catch(() => undefined);
  if (!stream) return c.json({ error: "Miniature introuvable ou lien expiré." }, 404);
  return new Response(stream, { headers: { "Content-Type": "image/jpeg", "Cache-Control": "private, max-age=3600" } });
});
