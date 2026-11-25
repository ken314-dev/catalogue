import { Hono } from "hono";
import { APP_NAME } from "../../core/config";

export const healthRoutes = new Hono();

// GET /health : vérifie que l'API répond.
healthRoutes.get("/", (c) =>
  c.json({ status: "ok", app: APP_NAME, time: new Date().toISOString() }),
);
