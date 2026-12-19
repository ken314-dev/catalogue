import { afterAll, beforeAll, expect, test } from "bun:test";
import { strToU8, zipSync } from "fflate";
import { app } from "../src/app";
import { excerpt, highlight, queryWords, thresholdsFor } from "../src/modules/indexing/catalog-search";
import { normalize, setEmbeddingProviderForTests, type EmbeddingProvider } from "../src/modules/indexing/embeddings";
import { MARK_END, MARK_START } from "../src/modules/indexing/search.service";

const call = (token: string, method: string, path: string, body?: unknown) =>
  app.request(path, { method, headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" }, body: body === undefined ? undefined : JSON.stringify(body) });

const docx = (paragraphs: string[]) =>
  zipSync({
    "[Content_Types].xml": strToU8("<Types/>"),
    "word/document.xml": strToU8(`<?xml version="1.0"?><w:document><w:body>${paragraphs.map((p) => `<w:p><w:r><w:t xml:space="preserve">${p}</w:t></w:r></w:p>`).join("")}</w:body></w:document>`),
  });
const DOCX_TYPE = "application/vnd.openxmlformats-officedocument.wordprocessingml.document";

// Même fournisseur factice que pour l'indexation : chaque mot pèse sur une case du vecteur.
const DIM = 384;
const words = (t: string) => t.toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "").match(/[a-z0-9]{3,}/g) ?? [];
const fakeProvider: EmbeddingProvider = {
  name: "fake",
  model: "bag-of-words",
  dimension: DIM,
  async embed(texts) {
    return texts.map((t) => {
      const v = new Array(DIM).fill(0);
      for (const w of words(t.replace(/^(query|passage): /, ""))) {
        let h = 0;
        for (const ch of w) h = (h * 31 + ch.charCodeAt(0)) % DIM;
        v[h] += 1;
      }
      return normalize(v);
    });
  },
};

// --- Essais sans base de données

test("surlignage : sans tenir compte des accents ni de la casse, début de mot, texte d'origine conservé", () => {
  expect(queryWords("Le jeûne des Étudiants")).toEqual(["jeune", "etudiants"]);
  const out = highlight("Le Jeûne et la prière des étudiantes", "jeune etudiant");
  expect(out).toBe(`Le ${MARK_START}Jeûne${MARK_END} et la prière des ${MARK_START}étudiantes${MARK_END}`);
  expect(highlight("Rien à voir", "budget")).toBe("Rien à voir");
  expect(highlight("texte", "à")).toBe("texte");
});

test("extrait : court tel quel, long centré sur le premier mot trouvé", () => {
  expect(excerpt("  Un  texte\ncourt ", "texte")).toBe("Un texte courant".replace("courant", "court"));
  const long = "début ".repeat(80) + "le mot trésorerie apparaît ici " + "suite ".repeat(80);
  const ex = excerpt(long, "tresorerie");
  expect(ex.length).toBeLessThan(300);
  expect(ex).toContain("trésorerie");
  expect(ex.startsWith("…")).toBe(true);
  expect(ex.endsWith("…")).toBe(true);
});

test("seuils de pertinence : un jeu par fournisseur, local par défaut", () => {
  expect(thresholdsFor("local").min).toBeGreaterThan(thresholdsFor("gemini").min);
  expect(thresholdsFor("inconnu")).toEqual(thresholdsFor("local"));
});

test("recherche et recherches enregistrées sans connexion : 401", async () => {
  expect((await app.request("/search?q=prière&mode=smart")).status).toBe(401);
  expect((await app.request("/saved-searches")).status).toBe(401);
  expect((await app.request("/saved-searches", { method: "POST" })).status).toBe(401);
  expect((await app.request("/saved-searches/x", { method: "DELETE" })).status).toBe(401);
});

// --- Essais avec la base et le stockage

const live = !!process.env.DATABASE_URL && !!process.env.JWT_SECRET && process.env.JWT_SECRET.length >= 32 && !!process.env.S3_ENDPOINT && !!process.env.S3_BUCKET && !!process.env.S3_ACCESS_KEY_ID && !!process.env.S3_SECRET_ACCESS_KEY;
const tag = crypto.randomUUID().slice(0, 8);
const mail = (k: string) => `test-srch-${k}-${tag}@catalogue.test`;
const password = "Mot-de-passe-de-test-1";
const tok: Record<string, string> = {};
let catId = "";
let catName = "";
let eventId = "";
let themeId = "";
const x = tag.replace(/[^a-z0-9]/g, "x");
const rare = `zorglub${x}`;
const second = `${rare}bis`;
const third = `${rare}ter`;

async function login(email: string): Promise<string> {
  const res = await app.request("/auth/login", { method: "POST", headers: { "Content-Type": "application/json", "x-forwarded-for": `10.9.${Math.floor(Math.random() * 250)}.${Math.floor(Math.random() * 250)}` }, body: JSON.stringify({ email, password }) });
  return (await res.json()).token;
}

beforeAll(async () => {
  if (!live) return;
  setEmbeddingProviderForTests(fakeProvider);
  const { getDb } = await import("../src/core/db");
  const hash = await Bun.password.hash(password);
  await getDb()`insert into users (email, name, password_hash, role) values
    (${mail("admin")}, 'Admin srch', ${hash}, 'admin'), (${mail("contrib")}, 'Contributeur srch', ${hash}, 'contributor'), (${mail("reader")}, 'Lecteur srch', ${hash}, 'reader')`;
  for (const k of ["admin", "contrib", "reader"]) tok[k] = await login(mail(k));
  const cat = (await (await call(tok.reader, "GET", "/catalog/categories")).json()).categories[0];
  catId = cat.id;
  catName = cat.name;
  eventId = (await (await call(tok.contrib, "POST", "/catalog/events", { name: `Convention ${rare}`, eventDate: "2026-02-14" })).json()).event.id;
  themeId = (await (await call(tok.contrib, "POST", "/catalog/themes", { name: `Unité ${rare}` })).json()).theme.id;
});

afterAll(async () => {
  setEmbeddingProviderForTests(undefined);
  if (!live) return;
  const { getDb } = await import("../src/core/db");
  const { getStorage } = await import("../src/core/storage");
  const sql = getDb();
  const who = sql`select id from users where email like ${"test-srch-%-" + tag + "@catalogue.test"}`;
  for (const f of await sql`select storage_key from files where uploaded_by in (${who})`) await getStorage().delete(f.storage_key as string).catch(() => {});
  await sql`delete from files where uploaded_by in (${who})`;
  await sql`delete from saved_searches where user_id in (${who})`;
  await sql`delete from activity_log where user_id in (${who})`;
  await sql`delete from users where email like ${"test-srch-%-" + tag + "@catalogue.test"}`;
  await sql`delete from events where name like ${"%" + rare}`;
  await sql`delete from themes where name like ${"%" + rare}`;
});

async function upload(title: string, bytes: Uint8Array, fields: Record<string, string> = {}): Promise<string> {
  const form = new FormData();
  form.append("file", new File([bytes as BlobPart], "doc.docx", { type: DOCX_TYPE }));
  form.append("title", title);
  form.append("categoryId", catId);
  for (const [k, v] of Object.entries(fields)) form.append(k, v);
  const res = await app.request("/files", { method: "POST", headers: { Authorization: `Bearer ${tok.contrib}` }, body: form });
  expect(res.status).toBe(201);
  return (await res.json()).file.id;
}
const find = async (params: Record<string, string>, token = tok.reader) => {
  const res = await call(token, "GET", `/search?${new URLSearchParams(params)}`);
  return { status: res.status, body: (await res.json()) as any };
};

let docA = "";
let docB = "";

test.skipIf(!live)("préparation : deux documents indexés (mots exacts et vecteurs)", async () => {
  docA = await upload(`Rapport de la convention ${rare}`, docx([`Le budget de la convention ${rare} et la trésorerie.`, `${rare} ${second}`]), { eventId, docDate: "2026-02-14", themeIds: JSON.stringify([themeId]) });
  docB = await upload(`Note interne ${x}`, docx([`${rare} ${second}`]), { docDate: "2025-06-01" });
  for (const id of [docA, docB]) {
    const r = await call(tok.admin, "POST", `/indexing/files/${id}`);
    expect((await r.json()).result.status).toBe("done");
  }
});

test.skipIf(!live)("mode contenu : mots exacts, page, extrait surlignant les mots, accents ignorés", async () => {
  const r = await find({ q: "Trésorerie convention " + rare, mode: "content" });
  expect(r.status).toBe(200);
  expect(r.body.mode).toBe("content");
  expect(r.body.total).toBe(1);
  const it = r.body.items[0];
  expect(it.file.id).toBe(docA);
  expect(it.page).toBe(1);
  expect(it.via).toBe("keywords");
  expect(it.relevance).toBe("words");
  expect(it.snippet).toContain(MARK_START);
  expect(it.snippet.replaceAll(MARK_START, "").replaceAll(MARK_END, "")).toContain("trésorerie");
  expect(r.body.counts.document).toBe(1);
  // sans accent et en majuscules : même résultat
  expect((await find({ q: "TRESORERIE " + rare, mode: "content" })).body.total).toBe(1);
});

test.skipIf(!live)("filtres : événement, thème, période, type, valeurs invalides", async () => {
  const base = { q: rare, mode: "content" };
  expect((await find(base)).body.total).toBe(2);
  expect((await find({ ...base, eventId })).body.items.map((i: any) => i.file.id)).toEqual([docA]);
  expect((await find({ ...base, themeId })).body.items.map((i: any) => i.file.id)).toEqual([docA]);
  expect((await find({ ...base, categoryId: catId })).body.total).toBe(2);
  expect((await find({ ...base, from: "2026-01-01" })).body.items.map((i: any) => i.file.id)).toEqual([docA]);
  expect((await find({ ...base, to: "2025-12-31" })).body.items.map((i: any) => i.file.id)).toEqual([docB]);
  expect((await find({ ...base, kind: "audio" })).body.total).toBe(0);
  expect((await find({ ...base, kind: "document" })).body.total).toBe(2);
  expect((await find({ ...base, eventId: "pas-un-id" })).status).toBe(400);
  expect((await find({ ...base, from: "demain" })).status).toBe(400);
  expect((await find({ ...base, kind: "video" })).status).toBe(400);
  expect((await find({ q: "a", mode: "smart" })).status).toBe(400);
  expect((await find({ q: rare, mode: "autre" })).status).toBe(400);
});

test.skipIf(!live)("mode intelligent : mots + sens fusionnés, étiquette, trouvé uniquement par le sens, repli sans modèle", async () => {
  // Les mots exacts et le sens trouvent le même document : « les deux ».
  const both = await find({ q: `${rare} ${second}`, mode: "smart" });
  expect(both.status).toBe(200);
  expect(both.body.notice).toBeNull();
  const top = both.body.items.find((i: any) => i.file.id === docB);
  expect(top.via).toBe("both");
  expect(top.relevance).toBe("very");
  expect(top.score).toBeGreaterThan(0.9);
  expect(top.snippet).toContain(MARK_START);

  // Un mot absent du texte : les mots exacts échouent (tous les mots sont requis), le sens retrouve quand même le passage.
  const meaning = await find({ q: `${rare} ${second} ${third}`, mode: "smart" });
  const m = meaning.body.items.find((i: any) => i.file.id === docB);
  expect(m.via).toBe("meaning");
  expect(["very", "good", "low"]).toContain(m.relevance);
  expect(m.snippet).toContain(MARK_START);
  expect(m.page).toBe(1);

  // Critères pris en compte aussi par le sens.
  const filtered = await find({ q: `${rare} ${second} ${third}`, mode: "smart", eventId });
  expect(filtered.body.items.some((i: any) => i.file.id === docB)).toBe(false);
  expect((await find({ q: `${rare} ${second} ${third}`, mode: "smart", to: "2025-12-31" })).body.items.map((i: any) => i.file.id)).toEqual([docB]);
  expect((await find({ q: `${rare} ${second}`, mode: "smart", to: "2025-12-31" })).body.items.map((i: any) => i.file.id)).toEqual([docB]);

  // Sans modèle : repli sur les mots exacts avec un message.
  setEmbeddingProviderForTests(null);
  try {
    const off = await find({ q: `${rare} ${second}`, mode: "smart" });
    expect(off.status).toBe(200);
    expect(off.body.notice).toContain("désactivée");
    expect(off.body.items.length).toBe(2);
    expect(off.body.items.every((i: any) => i.via === "keywords" && i.relevance === "words")).toBe(true);
  } finally {
    setEmbeddingProviderForTests(fakeProvider);
  }
});

test.skipIf(!live)("mode métadonnées : où le mot a été trouvé, catégorie comprise, filtres et compteurs par type", async () => {
  const byEvent = await find({ q: `Convention ${rare}`, mode: "metadata" });
  expect(byEvent.body.total).toBe(1);
  expect(byEvent.body.items[0].file.id).toBe(docA);
  expect(byEvent.body.items[0].foundIn).toContain("événement");
  expect(byEvent.body.items[0].page).toBeNull();
  expect(byEvent.body.counts.document).toBe(1);

  const byTitle = await find({ q: `Note interne ${x}`, mode: "metadata" });
  expect(byTitle.body.items[0].file.id).toBe(docB);
  expect(byTitle.body.items[0].foundIn).toContain("titre");

  const byTheme = await find({ q: `Unité ${rare}`, mode: "metadata" });
  expect(byTheme.body.items[0].foundIn).toContain("thème");

  const byCat = await find({ q: catName, mode: "metadata", eventId });
  expect(byCat.body.items.map((i: any) => i.file.id)).toEqual([docA]);
  expect(byCat.body.items[0].foundIn).toContain("catégorie");

  expect((await find({ q: `Convention ${rare}`, mode: "metadata", kind: "audio" })).body.total).toBe(0);
});

test.skipIf(!live)("recherches enregistrées : propres à chacun, critères contrôlés, suppression, limite", async () => {
  const params = { q: "trésorerie", mode: "content", categoryId: catId, from: "2026-01-01", inconnu: "x" };
  const created = await call(tok.reader, "POST", "/saved-searches", { name: "  Trésorerie   2026 ", params });
  expect(created.status).toBe(201);
  const saved = (await created.json()).search;
  expect(saved.name).toBe("Trésorerie 2026");
  expect(saved.params).toEqual({ q: "trésorerie", mode: "content", categoryId: catId, from: "2026-01-01" });

  const mine = (await (await call(tok.reader, "GET", "/saved-searches")).json()).searches;
  expect(mine.map((s: any) => s.id)).toEqual([saved.id]);
  expect(mine[0].params.q).toBe("trésorerie");
  expect((await (await call(tok.contrib, "GET", "/saved-searches")).json()).searches).toEqual([]);

  expect((await call(tok.reader, "POST", "/saved-searches", { name: "", params })).status).toBe(400);
  expect((await call(tok.reader, "POST", "/saved-searches", { name: "x", params: { q: "a", mode: "content" } })).status).toBe(400);
  expect((await call(tok.reader, "POST", "/saved-searches", { name: "x", params: { q: "abc", mode: "magie" } })).status).toBe(400);
  expect((await call(tok.reader, "POST", "/saved-searches", { name: "x", params: { q: "abc", mode: "smart", eventId: "zzz" } })).status).toBe(400);
  expect((await call(tok.reader, "POST", "/saved-searches", { name: "x" })).status).toBe(400);

  expect((await call(tok.contrib, "DELETE", `/saved-searches/${saved.id}`)).status).toBe(404);
  expect((await call(tok.reader, "DELETE", "/saved-searches/pas-un-id")).status).toBe(404);
  expect((await call(tok.reader, "DELETE", `/saved-searches/${saved.id}`)).status).toBe(200);
  expect((await call(tok.reader, "DELETE", `/saved-searches/${saved.id}`)).status).toBe(404);

  const { getDb } = await import("../src/core/db");
  const sql = getDb();
  const uid = (await sql`select id from users where email = ${mail("reader")}`)[0].id as string;
  await sql`insert into saved_searches (user_id, name, params) select ${uid}::uuid, 'n' || g, '{"q":"abc","mode":"smart"}'::jsonb from generate_series(1, 50) g`;
  const over = await call(tok.reader, "POST", "/saved-searches", { name: "de trop", params: { q: "abc", mode: "smart" } });
  expect(over.status).toBe(400);
  expect((await over.json()).error).toContain("50");
});
