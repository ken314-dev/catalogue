import { afterAll, beforeAll, expect, test } from "bun:test";
import { app } from "../src/app";

const json = (body: unknown) => ({ method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });

// Ces tests n'ont besoin ni de base ni de clé.
test("POST /auth/login sans identifiants répond 400", async () => {
  const res = await app.request("/auth/login", json({}));
  expect(res.status).toBe(400);
});

test("GET /auth/me sans jeton répond 401", async () => {
  const res = await app.request("/auth/me");
  expect(res.status).toBe(401);
});

test("GET /auth/me avec un faux jeton répond 401 ou 503", async () => {
  const res = await app.request("/auth/me", { headers: { Authorization: "Bearer faux.jeton.ici" } });
  expect([401, 503]).toContain(res.status);
});

// Les tests suivants utilisent la vraie base : ils ne tournent que si DATABASE_URL et JWT_SECRET sont renseignées.
const live = !!process.env.DATABASE_URL && !!process.env.JWT_SECRET && process.env.JWT_SECRET.length >= 32;
const email = `test-${crypto.randomUUID().slice(0, 8)}@catalogue.test`;
const password = "Mot-de-passe-de-test-1";

beforeAll(async () => {
  if (!live) return;
  const { getDb } = await import("../src/core/db");
  await getDb()`insert into users (email, name, password_hash, role) values (${email}, 'Compte de test', ${await Bun.password.hash(password)}, 'reader')`;
});

afterAll(async () => {
  if (!live) return;
  const { getDb } = await import("../src/core/db");
  await getDb()`delete from users where email = ${email}`;
});

test.skipIf(!live)("connexion, lecture de la session, mauvais mot de passe", async () => {
  const bad = await app.request("/auth/login", json({ email, password: "mauvais-mot-de-passe" }));
  expect(bad.status).toBe(401);

  const ok = await app.request("/auth/login", json({ email: email.toUpperCase(), password }));
  expect(ok.status).toBe(200);
  const { token, user } = await ok.json();
  expect(user.email).toBe(email);
  expect(user.role).toBe("reader");
  expect(user.password_hash).toBeUndefined();

  const me = await app.request("/auth/me", { headers: { Authorization: `Bearer ${token}` } });
  expect(me.status).toBe(200);
  expect((await me.json()).user.email).toBe(email);
});
