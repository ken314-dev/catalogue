import { afterAll, beforeAll, expect, test } from "bun:test";
import { app } from "../src/app";

const bearer = (token: string) => ({ Authorization: `Bearer ${token}` });
const json = (token: string, method: string, path: string, body?: unknown) =>
  app.request(path, { method, headers: { ...bearer(token), "Content-Type": "application/json" }, body: body === undefined ? undefined : JSON.stringify(body) });

// Ce test n'a besoin ni de base ni de stockage.
test("GET /catalog/categories sans connexion répond 401", async () => {
  expect((await app.request("/catalog/categories")).status).toBe(401);
});

// Les tests suivants utilisent la vraie base : ils ne tournent que si elle est configurée.
const live = !!process.env.DATABASE_URL && !!process.env.JWT_SECRET && process.env.JWT_SECRET.length >= 32;
const tag = crypto.randomUUID().slice(0, 8);
const contribEmail = `test-cat-contrib-${tag}@catalogue.test`;
const readerEmail = `test-cat-reader-${tag}@catalogue.test`;
const password = "Mot-de-passe-de-test-1";
let contribToken = "";
let readerToken = "";

async function login(email: string): Promise<string> {
  const res = await app.request("/auth/login", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ email, password }) });
  return (await res.json()).token;
}

beforeAll(async () => {
  if (!live) return;
  const { getDb } = await import("../src/core/db");
  const hash = await Bun.password.hash(password);
  await getDb()`insert into users (email, name, password_hash, role) values (${contribEmail}, 'Contributeur test', ${hash}, 'contributor'), (${readerEmail}, 'Lecteur test', ${hash}, 'reader')`;
  contribToken = await login(contribEmail);
  readerToken = await login(readerEmail);
});

afterAll(async () => {
  if (!live) return;
  const { getDb } = await import("../src/core/db");
  const sql = getDb();
  await sql`delete from themes where name like ${"%" + tag}`;
  await sql`delete from events where name like ${"%" + tag}`;
  await sql`delete from users where email in (${contribEmail}, ${readerEmail})`;
});

test.skipIf(!live)("les catégories de départ sont présentes, « Autre » en dernier", async () => {
  const { categories } = await (await app.request("/catalog/categories", { headers: bearer(readerToken) })).json();
  const names = categories.map((c: { name: string }) => c.name);
  for (const n of ["Rapport", "Compte rendu", "Enseignement", "Prédication", "Programme", "Document administratif", "Autre"]) expect(names).toContain(n);
  expect(names[names.length - 1]).toBe("Autre");
});

test.skipIf(!live)("un lecteur peut chercher mais pas créer de thème ni d'événement", async () => {
  expect((await json(readerToken, "GET", "/catalog/themes")).status).toBe(200);
  expect((await json(readerToken, "POST", "/catalog/themes", { name: `Interdit ${tag}` })).status).toBe(403);
  expect((await json(readerToken, "POST", "/catalog/events", { name: `Interdit ${tag}` })).status).toBe(403);
});

test.skipIf(!live)("création de thème : doublon (majuscules, espaces) renvoie l'existant, nom trop court refusé", async () => {
  const first = await json(contribToken, "POST", "/catalog/themes", { name: `  Prière   de foi ${tag} ` });
  expect(first.status).toBe(201);
  const a = await first.json();
  expect(a.created).toBe(true);
  expect(a.theme.name).toBe(`Prière de foi ${tag}`);

  const second = await json(contribToken, "POST", "/catalog/themes", { name: `PRIÈRE DE FOI ${tag}` });
  expect(second.status).toBe(200);
  const b = await second.json();
  expect(b.created).toBe(false);
  expect(b.theme.id).toBe(a.theme.id);

  expect((await json(contribToken, "POST", "/catalog/themes", { name: "a" })).status).toBe(400);
  expect((await json(contribToken, "POST", "/catalog/themes", {})).status).toBe(400);
});

test.skipIf(!live)("« jeûne » et « jeune » restent deux thèmes distincts", async () => {
  const a = await (await json(contribToken, "POST", "/catalog/themes", { name: `Jeûne ${tag}` })).json();
  const b = await (await json(contribToken, "POST", "/catalog/themes", { name: `Jeune ${tag}` })).json();
  expect(a.created).toBe(true);
  expect(b.created).toBe(true);
  expect(a.theme.id).not.toBe(b.theme.id);
});

test.skipIf(!live)("la recherche de thèmes ignore accents et majuscules", async () => {
  const res = await (await json(readerToken, "GET", `/catalog/themes?q=${encodeURIComponent(`PRIERE de foi ${tag}`)}`)).json();
  expect(res.themes.map((t: { name: string }) => t.name)).toContain(`Prière de foi ${tag}`);
  const none = await (await json(readerToken, "GET", `/catalog/themes?q=${encodeURIComponent("xqwzkvj")}`)).json();
  expect(none.themes).toEqual([]);
});

test.skipIf(!live)("suggestions : un thème connu est proposé quand son nom apparaît dans le texte", async () => {
  const text = `Enseignement sur la prière de foi ${tag} et la persévérance`;
  const res = await (await json(readerToken, "GET", `/catalog/themes/suggest?text=${encodeURIComponent(text)}`)).json();
  const names = res.suggestions.map((s: { name: string }) => s.name);
  expect(names).toContain(`Prière de foi ${tag}`);

  const unrelated = await (await json(readerToken, "GET", `/catalog/themes/suggest?text=${encodeURIComponent("Budget annuel de la comptabilité")}`)).json();
  expect(unrelated.suggestions.map((s: { name: string }) => s.name)).not.toContain(`Prière de foi ${tag}`);

  expect((await (await json(readerToken, "GET", "/catalog/themes/suggest?text=ab")).json()).suggestions).toEqual([]);
});

test.skipIf(!live)("événements : création avec date, doublon, date invalide, recherche", async () => {
  const created = await json(contribToken, "POST", "/catalog/events", { name: `Retraite de Pâques ${tag}`, eventDate: "2026-04-05" });
  expect(created.status).toBe(201);
  const a = await created.json();
  expect(a.event.eventDate).toBe("2026-04-05");

  const again = await (await json(contribToken, "POST", "/catalog/events", { name: `retraite de pâques ${tag}`, eventDate: "2027-01-01" })).json();
  expect(again.created).toBe(false);
  expect(again.event.id).toBe(a.event.id);

  expect((await json(contribToken, "POST", "/catalog/events", { name: `Mauvaise date ${tag}`, eventDate: "2026-02-31" })).status).toBe(400);
  expect((await json(contribToken, "POST", "/catalog/events", { name: `Sans date ${tag}` })).status).toBe(201);

  const found = await (await json(readerToken, "GET", `/catalog/events?q=${encodeURIComponent(`paques ${tag}`)}`)).json();
  expect(found.events.map((e: { id: string }) => e.id)).toContain(a.event.id);
});
