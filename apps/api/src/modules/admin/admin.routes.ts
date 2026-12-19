import { Hono } from "hono";
import { DatabaseNotConfiguredError } from "../../core/db";
import { requireAuth, requireRole } from "../auth";
import type { AuthEnv } from "../auth/auth.middleware";
import { listActivity, listMissingThumbnails } from "./admin.activity";
import { createCategory, deleteCategory, deleteEvent, deleteTheme, listCategories, listEvents, listThemes, mergeEvent, mergeTheme, renameTheme, updateCategory, updateEvent } from "./admin.catalog";
import { aiAdminState, setGeminiEnabled } from "../explain";
import { AdminError, logAdmin } from "./admin.shared";
import { createUser, listUsers, updateUser } from "./admin.users";

// Tout ce qui est sous /admin est réservé aux administrateurs.
export const adminRoutes = new Hono<AuthEnv>();
adminRoutes.use("*", requireAuth, requireRole("admin"));

adminRoutes.onError((err, c) => {
  if (err instanceof AdminError) return c.json({ error: err.message }, err.status);
  if (err instanceof DatabaseNotConfiguredError) return c.json({ error: err.message }, 503);
  console.error(err);
  return c.json({ error: "Erreur inattendue du serveur." }, 500);
});

const json = async (c: { req: { json: () => Promise<unknown> } }) => c.req.json().catch(() => null);
const actor = (c: { get: (k: "user") => { id: string } }) => ({ id: c.get("user").id });

// Utilisateurs
adminRoutes.get("/users", async (c) => c.json({ users: await listUsers() }));
adminRoutes.post("/users", async (c) => c.json({ user: await createUser(await json(c), actor(c)) }, 201));
adminRoutes.patch("/users/:id", async (c) => c.json({ user: await updateUser(c.req.param("id"), await json(c), actor(c)) }));

// Assistant IA : interrupteur de l'explication par Gemini (éteint par défaut) et chiffres d'usage
adminRoutes.get("/ai", async (c) => c.json({ ai: await aiAdminState() }));
adminRoutes.put("/ai", async (c) => {
  const b = (await json(c)) as { enabled?: unknown } | null;
  if (typeof b?.enabled !== "boolean") throw new AdminError(400, "Indique si l'explication par Gemini doit être activée ou non.");
  await setGeminiEnabled(b.enabled, c.get("user").id);
  await logAdmin(actor(c), b.enabled ? "ai_enable" : "ai_disable", { provider: "gemini" });
  return c.json({ ai: await aiAdminState() });
});

// Catégories
adminRoutes.get("/categories", async (c) => c.json({ categories: await listCategories() }));
adminRoutes.post("/categories", async (c) => c.json({ category: await createCategory(await json(c), actor(c)) }, 201));
adminRoutes.patch("/categories/:id", async (c) => c.json({ category: await updateCategory(c.req.param("id"), await json(c), actor(c)) }));
adminRoutes.delete("/categories/:id", async (c) => {
  await deleteCategory(c.req.param("id"), actor(c));
  return c.json({ ok: true });
});

// Thèmes
adminRoutes.get("/themes", async (c) => c.json({ themes: await listThemes() }));
adminRoutes.patch("/themes/:id", async (c) => c.json({ theme: await renameTheme(c.req.param("id"), await json(c), actor(c)) }));
adminRoutes.post("/themes/:id/merge", async (c) => c.json({ theme: await mergeTheme(c.req.param("id"), await json(c), actor(c)) }));
adminRoutes.delete("/themes/:id", async (c) => {
  await deleteTheme(c.req.param("id"), actor(c));
  return c.json({ ok: true });
});

// Événements
adminRoutes.get("/events", async (c) => c.json({ events: await listEvents() }));
adminRoutes.patch("/events/:id", async (c) => c.json({ event: await updateEvent(c.req.param("id"), await json(c), actor(c)) }));
adminRoutes.post("/events/:id/merge", async (c) => c.json({ event: await mergeEvent(c.req.param("id"), await json(c), actor(c)) }));
adminRoutes.delete("/events/:id", async (c) => {
  await deleteEvent(c.req.param("id"), actor(c));
  return c.json({ ok: true });
});

// Journal d'activité (50 lignes par page)
adminRoutes.get("/activity", async (c) => {
  const limit = Math.min(Math.max(Number(c.req.query("limit")) || 50, 1), 200);
  const beforeRaw = Number(c.req.query("before"));
  return c.json(await listActivity(limit, Number.isInteger(beforeRaw) && beforeRaw > 0 ? beforeRaw : null, c.req.query("scope") === "actions"));
});

// Miniatures manquantes (PDF et photos)
adminRoutes.get("/thumbnails", async (c) => c.json(await listMissingThumbnails(Math.min(Math.max(Number(c.req.query("limit")) || 500, 1), 1000))));
