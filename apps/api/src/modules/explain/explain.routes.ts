import { Hono } from "hono";
import { DatabaseNotConfiguredError } from "../../core/db";
import { requireAuth } from "../auth";
import type { AuthEnv } from "../auth/auth.middleware";
import { explainGemini, geminiStatus } from "./explain.gemini";
import { explainLocal } from "./explain.local";
import { ExplainError, readQuestion } from "./explain.shared";

// /explain : explications des résultats de recherche (tous les rôles connectés pour l'explication locale).
export const explainRoutes = new Hono<AuthEnv>();
explainRoutes.use("*", requireAuth);
explainRoutes.onError((err, c) => {
  if (err instanceof ExplainError) return c.json({ error: err.message }, err.status);
  if (err instanceof DatabaseNotConfiguredError) return c.json({ error: err.message }, 503);
  console.error(err);
  return c.json({ error: "Erreur inattendue du serveur." }, 500);
});

const json = (c: { req: { json: () => Promise<unknown> } }) => c.req.json().catch(() => null);

explainRoutes.get("/status", async (c) => c.json({ gemini: await geminiStatus(c.get("user")) }));
explainRoutes.post("/local", async (c) => {
  const { fileId, q } = readQuestion(await json(c));
  return c.json({ explanation: await explainLocal(fileId, q, c.get("user").id) });
});
explainRoutes.post("/gemini", async (c) => {
  const { fileId, q } = readQuestion(await json(c));
  return c.json({ explanation: await explainGemini(fileId, q, c.get("user")) });
});
