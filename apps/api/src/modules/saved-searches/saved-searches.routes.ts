import { Hono } from "hono";
import { DatabaseNotConfiguredError, getDb } from "../../core/db";
import { requireAuth } from "../auth";
import type { AuthEnv } from "../auth/auth.middleware";

// Recherches enregistrées : propres à chaque personne (chacun ne voit et ne supprime que les siennes).
export const savedSearchRoutes = new Hono<AuthEnv>();
savedSearchRoutes.use("*", requireAuth);
savedSearchRoutes.onError((err, c) => {
  if (err instanceof DatabaseNotConfiguredError) return c.json({ error: err.message }, 503);
  console.error(err);
  return c.json({ error: "Erreur inattendue du serveur." }, 500);
});

const MAX_PER_USER = 50;
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const DAY = /^\d{4}-\d{2}-\d{2}$/;
const MODES = ["metadata", "content", "smart"];
const KINDS = ["document", "audio", "image"];

export type SavedSearchParams = { q: string; mode: string; kind?: string; categoryId?: string; eventId?: string; themeId?: string; from?: string; to?: string };

// Ne garde que les critères connus et valides : on n'enregistre jamais autre chose que ce que la page Recherche sait relire.
function cleanParams(raw: unknown): SavedSearchParams | string {
  if (typeof raw !== "object" || raw === null) return "Les critères de la recherche sont manquants.";
  const r = raw as Record<string, unknown>;
  const q = typeof r.q === "string" ? r.q.replace(/\s+/g, " ").trim() : "";
  if (q.length < 2 || q.length > 200) return "Écris d'abord une recherche d'au moins 2 caractères.";
  if (typeof r.mode !== "string" || !MODES.includes(r.mode)) return "Le mode de recherche n'est pas valide.";
  const out: SavedSearchParams = { q, mode: r.mode };
  for (const key of ["categoryId", "eventId", "themeId"] as const) {
    const v = r[key];
    if (v === undefined || v === null || v === "") continue;
    if (typeof v !== "string" || !UUID.test(v)) return "Un des critères choisis n'est pas valide.";
    out[key] = v;
  }
  for (const key of ["from", "to"] as const) {
    const v = r[key];
    if (v === undefined || v === null || v === "") continue;
    if (typeof v !== "string" || !DAY.test(v)) return "Une des dates n'est pas valide.";
    out[key] = v;
  }
  if (r.kind !== undefined && r.kind !== null && r.kind !== "") {
    if (typeof r.kind !== "string" || !KINDS.includes(r.kind)) return "Le type de fichier n'est pas valide.";
    out.kind = r.kind;
  }
  return out;
}

type Row = { id: string; name: string; params: SavedSearchParams | string; created_at: string | Date };
const toItem = (r: Row) => ({ id: r.id, name: r.name, params: typeof r.params === "string" ? (JSON.parse(r.params) as SavedSearchParams) : r.params, createdAt: new Date(r.created_at).toISOString() });

savedSearchRoutes.get("/", async (c) => {
  const rows = (await getDb()`select id, name, params, created_at from saved_searches where user_id = ${c.get("user").id}::uuid order by created_at desc`) as Row[];
  return c.json({ searches: rows.map(toItem) });
});

savedSearchRoutes.post("/", async (c) => {
  const body = (await c.req.json().catch(() => null)) as { name?: unknown; params?: unknown } | null;
  const name = typeof body?.name === "string" ? body.name.replace(/\s+/g, " ").trim() : "";
  if (name.length < 1 || name.length > 80) return c.json({ error: "Donne un nom à la recherche (80 caractères maximum)." }, 400);
  const params = cleanParams(body?.params);
  if (typeof params === "string") return c.json({ error: params }, 400);
  const userId = c.get("user").id;
  const sql = getDb();
  const saved = await sql.begin(async (tx) => {
    await tx`select pg_advisory_xact_lock(hashtextextended(${userId}, 1))`;
    const [{ n }] = await tx`select count(*)::int as n from saved_searches where user_id = ${userId}::uuid`;
    if (n >= MAX_PER_USER) return null;
    const [row] = (await tx`insert into saved_searches (user_id, name, params) values (${userId}::uuid, ${name}, ${JSON.stringify(params)}::text::jsonb) returning id, name, params, created_at`) as Row[];
    return row;
  });
  if (!saved) return c.json({ error: `Tu as atteint la limite de ${MAX_PER_USER} recherches enregistrées : supprime-en une d'abord.` }, 400);
  return c.json({ search: toItem(saved) }, 201);
});

savedSearchRoutes.delete("/:id", async (c) => {
  const id = c.req.param("id");
  if (!UUID.test(id)) return c.json({ error: "Recherche introuvable." }, 404);
  const rows = await getDb()`delete from saved_searches where id = ${id}::uuid and user_id = ${c.get("user").id}::uuid returning id`;
  if (rows.length === 0) return c.json({ error: "Recherche introuvable." }, 404);
  return c.json({ ok: true });
});
