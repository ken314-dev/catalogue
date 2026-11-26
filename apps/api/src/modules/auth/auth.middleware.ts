import { createMiddleware } from "hono/factory";
import { DatabaseNotConfiguredError } from "../../core/db";
import { AuthNotConfiguredError, findUserById, readToken } from "./auth.service";
import type { AuthUser, Role } from "./auth.types";

export type AuthEnv = { Variables: { user: AuthUser } };

// À placer devant une route qui demande d'être connecté. L'utilisateur est ensuite disponible via c.get("user").
export const requireAuth = createMiddleware<AuthEnv>(async (c, next) => {
  const header = c.req.header("Authorization") ?? "";
  const token = header.startsWith("Bearer ") ? header.slice(7) : "";
  if (!token) return c.json({ error: "Connexion requise." }, 401);

  try {
    const userId = await readToken(token);
    const user = userId ? await findUserById(userId) : null;
    if (!user) return c.json({ error: "Session expirée : reconnecte-toi." }, 401);
    c.set("user", user);
  } catch (err) {
    if (err instanceof AuthNotConfiguredError || err instanceof DatabaseNotConfiguredError) {
      return c.json({ error: err.message }, 503);
    }
    throw err;
  }
  await next();
});

// À placer après requireAuth : n'autorise que les rôles listés.
export function requireRole(...roles: Role[]) {
  return createMiddleware<AuthEnv>(async (c, next) => {
    if (!roles.includes(c.get("user").role)) return c.json({ error: "Tu n'as pas le droit d'effectuer cette action." }, 403);
    await next();
  });
}
