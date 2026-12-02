import { Hono } from "hono";
import { APP_NAME } from "../../core/config";
import { DatabaseNotConfiguredError, getDb } from "../../core/db";
import { getStorage, StorageNotConfiguredError } from "../../core/storage";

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

// GET /health/storage : vérifie que le stockage répond et que les clés sont valides.
healthRoutes.get("/storage", async (c) => {
  try {
    // Demander l'existence d'une clé quelconque échoue si le bucket ou les clés sont faux.
    await getStorage().exists("healthcheck");
    return c.json({ status: "ok", storage: "connected" });
  } catch (err) {
    if (err instanceof StorageNotConfiguredError) {
      return c.json({ status: "error", storage: "not_configured", message: err.message }, 503);
    }
    return c.json({ status: "error", storage: "unreachable", message: "Le stockage ne répond pas : vérifie les variables S3_* et ta connexion internet." }, 503);
  }
});
