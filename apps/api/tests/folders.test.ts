import { afterAll, beforeAll, expect, test } from "bun:test";
import { app } from "../src/app";

const bearer = (token: string) => ({ Authorization: `Bearer ${token}` });
const api = (token: string, method: string, path: string, body?: unknown) =>
  app.request(path, { method, headers: { ...bearer(token), "Content-Type": "application/json" }, body: body === undefined ? undefined : JSON.stringify(body) });

test("GET /folders sans connexion répond 401", async () => {
  expect((await app.request("/folders")).status).toBe(401);
});

const live = !!process.env.DATABASE_URL && !!process.env.JWT_SECRET && process.env.JWT_SECRET.length >= 32;
const tag = crypto.randomUUID().slice(0, 8);
const contribEmail = `test-fold-contrib-${tag}@catalogue.test`;
const readerEmail = `test-fold-reader-${tag}@catalogue.test`;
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
  await sql`delete from folders where name like ${"%" + tag} and parent_id is null`; // les sous-dossiers suivent (suppression en cascade)
  await sql`delete from users where email in (${contribEmail}, ${readerEmail})`;
});

test.skipIf(!live)("un lecteur voit les dossiers mais ne peut pas en créer", async () => {
  expect((await api(readerToken, "GET", "/folders")).status).toBe(200);
  expect((await api(readerToken, "POST", "/folders", { name: `Interdit ${tag}` })).status).toBe(403);
});

test.skipIf(!live)("création de dossiers : racine, sous-dossier, doublon, mêmes noms à des endroits différents", async () => {
  const root = await api(contribToken, "POST", "/folders", { name: `  Rapports   ${tag} ` });
  expect(root.status).toBe(201);
  const a = (await root.json()).folder;
  expect(a.name).toBe(`Rapports ${tag}`);
  expect(a.parentId).toBeNull();
  expect(a.fileCount).toBe(0);

  const dup = await api(contribToken, "POST", "/folders", { name: `RAPPORTS ${tag}` });
  expect(dup.status).toBe(200);
  expect((await dup.json()).folder.id).toBe(a.id);

  const child = await api(contribToken, "POST", "/folders", { name: `2026 ${tag}`, parentId: a.id });
  expect(child.status).toBe(201);
  const b = (await child.json()).folder;
  expect(b.parentId).toBe(a.id);

  // Le même nom est permis sous un autre parent, et à la racine.
  const other = (await (await api(contribToken, "POST", "/folders", { name: `Archives ${tag}` })).json()).folder;
  const sameName = await api(contribToken, "POST", "/folders", { name: `2026 ${tag}`, parentId: other.id });
  expect(sameName.status).toBe(201);

  const list = (await (await api(readerToken, "GET", "/folders")).json()).folders;
  expect(list.filter((f: { name: string }) => f.name.endsWith(tag)).length).toBe(4);
});

test.skipIf(!live)("noms et parents invalides refusés", async () => {
  expect((await api(contribToken, "POST", "/folders", { name: "   " })).status).toBe(400);
  expect((await api(contribToken, "POST", "/folders", {})).status).toBe(400);
  expect((await api(contribToken, "POST", "/folders", { name: "x".repeat(81) })).status).toBe(400);
  expect((await api(contribToken, "POST", "/folders", { name: `Parent faux ${tag}`, parentId: "pas-un-id" })).status).toBe(400);
  expect((await api(contribToken, "POST", "/folders", { name: `Parent absent ${tag}`, parentId: "00000000-0000-4000-8000-000000000000" })).status).toBe(404);
});

test.skipIf(!live)("profondeur limitée à 6 niveaux", async () => {
  let parentId: string | null = null;
  for (let level = 1; level <= 6; level++) {
    const res = await api(contribToken, "POST", "/folders", { name: `Niveau ${level} ${tag}`, parentId });
    expect(res.status).toBe(201);
    parentId = (await res.json()).folder.id;
  }
  const tooDeep = await api(contribToken, "POST", "/folders", { name: `Niveau 7 ${tag}`, parentId });
  expect(tooDeep.status).toBe(400);
});
