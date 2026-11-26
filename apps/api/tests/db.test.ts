import { expect, test } from "bun:test";
import { app } from "../src/app";

// Ce test ne s'exécute que si DATABASE_URL est renseignée (apps/api/.env).
test.skipIf(!process.env.DATABASE_URL)("GET /health/db confirme la connexion à la base", async () => {
  const res = await app.request("/health/db");
  expect(res.status).toBe(200);
  const body = await res.json();
  expect(body.database).toBe("connected");
});
