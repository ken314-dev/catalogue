import { Hono } from "hono";
import { DatabaseNotConfiguredError } from "../../core/db";
import { requireAuth, type AuthEnv } from "./auth.middleware";
import { clearFailures, isBlocked, recordFailure } from "./rate-limit";
import { AuthNotConfiguredError, checkCredentials, createToken } from "./auth.service";

export const authRoutes = new Hono<AuthEnv>();

// POST /auth/login { email, password } : renvoie le jeton de connexion et l'utilisateur.
authRoutes.post("/login", async (c) => {
  const body = await c.req.json().catch(() => null);
  const email = typeof body?.email === "string" ? body.email.trim() : "";
  const password = typeof body?.password === "string" ? body.password : "";
  if (!email || !password) return c.json({ error: "Renseigne ton e-mail et ton mot de passe." }, 400);

  const ip = c.req.header("x-forwarded-for")?.split(",")[0]?.trim() ?? "local";
  const key = `${ip}|${email.toLowerCase()}`;
  if (isBlocked(key)) return c.json({ error: "Trop de tentatives. Réessaie dans 10 minutes." }, 429);

  try {
    const user = await checkCredentials(email, password);
    if (!user) {
      recordFailure(key);
      return c.json({ error: "E-mail ou mot de passe incorrect." }, 401);
    }
    clearFailures(key);
    return c.json({ token: await createToken(user.id), user });
  } catch (err) {
    if (err instanceof AuthNotConfiguredError || err instanceof DatabaseNotConfiguredError) {
      return c.json({ error: err.message }, 503);
    }
    throw err;
  }
});

// GET /auth/me : renvoie l'utilisateur de la session en cours.
authRoutes.get("/me", requireAuth, (c) => c.json({ user: c.get("user") }));
