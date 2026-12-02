import { Hono } from "hono";
import { DatabaseNotConfiguredError } from "../../core/db";
import { requireAuth, requireRole } from "../auth";
import type { AuthEnv } from "../auth/auth.middleware";
import { CatalogError, createEvent, createTheme, getEvent, getTheme, listCategories, searchEvents, searchThemes, suggestThemes } from "./catalog.service";

export const catalogRoutes = new Hono<AuthEnv>();

catalogRoutes.use("*", requireAuth);

catalogRoutes.onError((err, c) => {
  if (err instanceof CatalogError) return c.json({ error: err.message }, err.status);
  if (err instanceof DatabaseNotConfiguredError) return c.json({ error: err.message }, 503);
  console.error(err);
  return c.json({ error: "Erreur inattendue du serveur." }, 500);
});

const limitOf = (raw: string | undefined, fallback: number) => Math.min(Math.max(Number(raw ?? fallback) || fallback, 1), 50);
const readBody = async (c: { req: { json: () => Promise<unknown> } }): Promise<Record<string, unknown>> => {
  const body = await c.req.json().catch(() => null);
  return body && typeof body === "object" ? (body as Record<string, unknown>) : {};
};

// GET /catalog/categories : toutes les catégories.
catalogRoutes.get("/categories", async (c) => c.json({ categories: await listCategories() }));

// GET /catalog/themes?q=...&limit=8 : recherche de thèmes (sans saisie : les plus utilisés).
catalogRoutes.get("/themes", async (c) => c.json({ themes: await searchThemes(c.req.query("q") ?? "", limitOf(c.req.query("limit"), 8)) }));

// GET /catalog/themes/suggest?text=... : thèmes déjà utilisés qui correspondent au texte (titre + description).
catalogRoutes.get("/themes/suggest", async (c) => c.json({ suggestions: await suggestThemes(c.req.query("text") ?? "", limitOf(c.req.query("limit"), 5)) }));

// GET /catalog/themes/:id : un thème (pour afficher son nom à partir d'une adresse de page).
catalogRoutes.get("/themes/:id", async (c) => c.json({ theme: await getTheme(c.req.param("id")) }));

// POST /catalog/themes { name } : crée un thème (ou renvoie l'existant). Contributeurs et administrateurs.
catalogRoutes.post("/themes", requireRole("admin", "contributor"), async (c) => {
  const body = await readBody(c);
  const { theme, created } = await createTheme(body.name);
  return c.json({ theme, created }, created ? 201 : 200);
});

// GET /catalog/events?q=... : recherche d'événements (sans saisie : les plus récents).
catalogRoutes.get("/events", async (c) => c.json({ events: await searchEvents(c.req.query("q") ?? "", limitOf(c.req.query("limit"), 8)) }));

// GET /catalog/events/:id : un événement.
catalogRoutes.get("/events/:id", async (c) => c.json({ event: await getEvent(c.req.param("id")) }));

// POST /catalog/events { name, eventDate? } : crée un événement (ou renvoie l'existant). Contributeurs et administrateurs.
catalogRoutes.post("/events", requireRole("admin", "contributor"), async (c) => {
  const body = await readBody(c);
  const { event, created } = await createEvent(body.name, body.eventDate);
  return c.json({ event, created }, created ? 201 : 200);
});
