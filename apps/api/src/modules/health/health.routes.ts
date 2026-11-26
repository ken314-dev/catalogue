import { Hono } from "hono";
import { APP_NAME } from "../../core/config";
import { DatabaseNotConfiguredError, getDb } from "../../core/db";

export const healthRoutes = new Hono();

// GET /health : vérifie que l'API répond.
healthRoutes.get("/", (c) =>
  c.json({ status: "ok", app: APP_NAME, time: new Date().toISOString() }),
);

// GET /health/db : vérifie que la base répond et compte les tables du catalogue.
healthRoutes.get("/db", async (c) => {
  try {
    const sql = getDb();
    const [row] = await sql`select count(*)::int as tables from information_schema.tables where table_schema = 'public' and table_name <> 'schema_migrations'`;
    return c.json({ status: "ok", database: "connected", tables: row.tables as number });
  } catch (err) {
    if (err instanceof DatabaseNotConfiguredError) {
      return c.json({ status: "error", database: "not_configured", message: err.message }, 503);
    }
    return c.json({ status: "error", database: "unreachable", message: "La base ne répond pas : vérifie DATABASE_URL et ta connexion internet." }, 503);
  }
});
