import { sign, verify } from "hono/jwt";
import { env } from "../../core/env";
import { getDb } from "../../core/db";
import type { AuthUser, Role } from "./auth.types";

const TOKEN_LIFETIME_SECONDS = 60 * 60 * 24 * 7; // une connexion dure 7 jours

export class AuthNotConfiguredError extends Error {
  constructor() {
    super("JWT_SECRET est absente : renseigne-la dans apps/api/.env (commande : bun run secret)");
    this.name = "AuthNotConfiguredError";
  }
}

function secret(): string {
  if (!env.JWT_SECRET || env.JWT_SECRET.length < 32) throw new AuthNotConfiguredError();
  return env.JWT_SECRET;
}

export async function createToken(userId: string): Promise<string> {
  const exp = Math.floor(Date.now() / 1000) + TOKEN_LIFETIME_SECONDS;
  return sign({ sub: userId, exp }, secret(), "HS256");
}

// Renvoie l'identifiant de l'utilisateur si le jeton est valide, sinon null.
export async function readToken(token: string): Promise<string | null> {
  try {
    const payload = await verify(token, secret(), "HS256");
    return typeof payload.sub === "string" ? payload.sub : null;
  } catch (err) {
    if (err instanceof AuthNotConfiguredError) throw err;
    return null;
  }
}

type UserRow = { id: string; email: string; name: string; role: Role; password_hash: string; disabled_at: Date | string | null };

export async function findUserByEmail(email: string): Promise<UserRow | null> {
  const sql = getDb();
  const rows = await sql`select id, email, name, role, password_hash, disabled_at from users where lower(email) = lower(${email}) limit 1`;
  return (rows[0] as UserRow | undefined) ?? null;
}

// L'utilisateur est relu en base à chaque requête : un changement de rôle, une désactivation ou une suppression prend effet tout de suite.
export async function findUserById(id: string): Promise<AuthUser | null> {
  const sql = getDb();
  const rows = await sql`select id, email, name, role from users where id::text = ${id} and disabled_at is null limit 1`;
  return (rows[0] as AuthUser | undefined) ?? null;
}

// Empreinte factice : on vérifie quand même un mot de passe quand l'e-mail n'existe pas,
// pour que le temps de réponse ne révèle pas si un compte existe.
const dummyHash = await Bun.password.hash("mot-de-passe-factice");

export async function checkCredentials(email: string, password: string): Promise<AuthUser | null> {
  const user = await findUserByEmail(email);
  const ok = await Bun.password.verify(password, user?.password_hash ?? dummyHash);
  if (!user || !ok || user.disabled_at) return null; // un compte désactivé reçoit le même refus qu'un mauvais mot de passe
  return { id: user.id, email: user.email, name: user.name, role: user.role };
}
