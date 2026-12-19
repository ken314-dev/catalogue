import { afterAll, beforeAll, expect, test } from "bun:test";
import { strToU8, zipSync } from "fflate";
import { app } from "../src/app";
import { env } from "../src/core/env";
import { normalize, setEmbeddingProviderForTests, type EmbeddingProvider } from "../src/modules/indexing/embeddings";
import { MARK_START } from "../src/modules/indexing/search.service";

const call = (token: string, method: string, path: string, body?: unknown) =>
  app.request(path, { method, headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" }, body: body === undefined ? undefined : JSON.stringify(body) });

const docx = (paragraphs: string[]) =>
  zipSync({
    "[Content_Types].xml": strToU8("<Types/>"),
    "word/document.xml": strToU8(`<?xml version="1.0"?><w:document><w:body>${paragraphs.map((p) => `<w:p><w:r><w:t xml:space="preserve">${p}</w:t></w:r></w:p>`).join("")}</w:body></w:document>`),
  });
const DOCX_TYPE = "application/vnd.openxmlformats-officedocument.wordprocessingml.document";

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

const live = !!process.env.DATABASE_URL && !!process.env.JWT_SECRET && process.env.JWT_SECRET.length >= 32 && !!process.env.S3_ENDPOINT && !!process.env.S3_BUCKET && !!process.env.S3_ACCESS_KEY_ID && !!process.env.S3_SECRET_ACCESS_KEY;
const tag = crypto.randomUUID().slice(0, 8);
const mail = (k: string) => `test-expl-${k}-${tag}@catalogue.test`;
const password = "Mot-de-passe-de-test-1";
const tok: Record<string, string> = {};
const x = tag.replace(/[^a-z0-9]/g, "x");
const rare = `zorglub${x}`;
let catId = "";
let secretCatId = "";
let docId = "";
let secretId = "";
let inheritedId = "";

async function login(email: string): Promise<string> {
  const res = await app.request("/auth/login", { method: "POST", headers: { "Content-Type": "application/json", "x-forwarded-for": `10.7.${Math.floor(Math.random() * 250)}.${Math.floor(Math.random() * 250)}` }, body: JSON.stringify({ email, password }) });
  return (await res.json()).token;
}

const saved = { key: env.GEMINI_API_KEY, fetch: globalThis.fetch };
// Réglage « Gemini allumé » de la vraie base : mis de côté pendant les essais, remis ensuite tel quel.
let previousSwitch: string | null = null;
type Sent = { url: string; key: string | null; body: string };
let sent: Sent[] = [];
let geminiAnswer: { status: number; text?: string } = { status: 200, text: "Ce document présente le budget de la convention." };

beforeAll(async () => {
  if (!live) return;
  setEmbeddingProviderForTests(fakeProvider);
  const { getDb } = await import("../src/core/db");
  previousSwitch = ((await getDb()`select value::text as v from app_settings where key = 'gemini_explain'`)[0]?.v as string | undefined) ?? null;
  await getDb()`delete from app_settings where key = 'gemini_explain'`;
  const hash = await Bun.password.hash(password);
  await getDb()`insert into users (email, name, password_hash, role) values
    (${mail("admin")}, 'Admin expl', ${hash}, 'admin'), (${mail("contrib")}, 'Contributeur expl', ${hash}, 'contributor'), (${mail("reader")}, 'Lecteur expl', ${hash}, 'reader')`;
  for (const k of ["admin", "contrib", "reader"]) tok[k] = await login(mail(k));
  // Catégorie à nous : si Kenis marque une de ses catégories « confidentielle », le test ne doit pas en dépendre.
  catId = (await (await call(tok.admin, "POST", "/admin/categories", { name: `Ouverte ${x}`, color: "#445566" })).json()).category.id;
  secretCatId = (await (await call(tok.admin, "POST", "/admin/categories", { name: `Secret ${x}`, color: "#112233" })).json()).category.id;
  // Faux Gemini : on enregistre ce qui part, on ne contacte jamais Google.
  (globalThis as any).fetch = async (url: any, init: any) => {
    if (!String(url).startsWith("https://generativelanguage.googleapis.com/")) return saved.fetch(url, init);
    sent.push({ url: String(url), key: new Headers(init.headers).get("x-goog-api-key"), body: String(init.body) });
    if (geminiAnswer.status !== 200) return new Response("{}", { status: geminiAnswer.status });
    return new Response(JSON.stringify({ candidates: [{ content: { parts: [{ text: geminiAnswer.text }] }, finishReason: "STOP" }] }), { status: 200 });
  };
  (env as any).GEMINI_API_KEY = "cle-de-test-gemini";
});

afterAll(async () => {
  globalThis.fetch = saved.fetch;
  (env as any).GEMINI_API_KEY = saved.key;
  setEmbeddingProviderForTests(undefined);
  if (!live) return;
  const { getDb } = await import("../src/core/db");
  const { getStorage } = await import("../src/core/storage");
  const sql = getDb();
  const who = sql`select id from users where email like ${"test-expl-%-" + tag + "@catalogue.test"}`;
  for (const f of await sql`select storage_key from files where uploaded_by in (${who})`) await getStorage().delete(f.storage_key as string).catch(() => {});
  await sql`delete from files where uploaded_by in (${who})`;
  await sql`delete from categories where name = ${"Secret " + x}`;
  await sql`delete from categories where name = ${"Ouverte " + x}`;
  await sql`delete from app_settings where key = 'gemini_explain'`;
  if (previousSwitch !== null) await sql`insert into app_settings (key, value) values ('gemini_explain', ${previousSwitch}::text::jsonb)`;
  await sql`delete from activity_log where user_id in (${who})`;
  await sql`delete from users where email like ${"test-expl-%-" + tag + "@catalogue.test"}`;
});

async function upload(title: string, paragraphs: string[], categoryId = catId): Promise<string> {
  const form = new FormData();
  form.append("file", new File([docx(paragraphs) as BlobPart], "doc.docx", { type: DOCX_TYPE }));
  form.append("title", title);
  form.append("categoryId", categoryId);
  const res = await app.request("/files", { method: "POST", headers: { Authorization: `Bearer ${tok.contrib}` }, body: form });
  expect(res.status).toBe(201);
  const id = (await res.json()).file.id as string;
  const r = await call(tok.admin, "POST", `/indexing/files/${id}`);
  expect((await r.json()).result.status).toBe("done");
  return id;
}

test("explications sans connexion : 401", async () => {
  expect((await app.request("/explain/status")).status).toBe(401);
  expect((await app.request("/explain/local", { method: "POST" })).status).toBe(401);
  expect((await app.request("/explain/gemini", { method: "POST" })).status).toBe(401);
  expect((await app.request("/admin/ai")).status).toBe(401);
});

test.skipIf(!live)("préparation : trois documents (ordinaire, confidentiel, catégorie confidentielle)", async () => {
  docId = await upload(`Rapport convention ${x}`, [`Le budget de la convention ${rare} et la trésorerie.`, `${rare} offrandes de la semaine`]);
  secretId = await upload(`Note privée ${x}`, [`Le budget secret ${rare} de la convention.`]);
  inheritedId = await upload(`Document de catégorie secrète ${x}`, [`Le budget ${rare} de la convention.`], secretCatId);
  // confidentiel au niveau du fichier : modifiable par la fiche (administrateur ou propriétaire)
  const r = await call(tok.contrib, "PATCH", `/files/${secretId}`, { confidential: true });
  expect(r.status).toBe(200);
  const file = (await r.json()).file;
  expect(file.confidential).toBe(true);
  expect(file.confidentialSelf).toBe(true);
  expect((await call(tok.contrib, "PATCH", `/files/${secretId}`, { confidential: "oui" })).status).toBe(400);
  // confidentiel par la catégorie : réservé à l'administrateur, hérité par les fichiers
  expect((await call(tok.contrib, "PATCH", `/admin/categories/${secretCatId}`, { confidential: true })).status).toBe(403);
  expect((await call(tok.admin, "PATCH", `/admin/categories/${secretCatId}`, { confidential: "oui" })).status).toBe(400);
  const cat = (await (await call(tok.admin, "PATCH", `/admin/categories/${secretCatId}`, { confidential: true })).json()).category;
  expect(cat.confidential).toBe(true);
  const inherited = (await (await call(tok.reader, "GET", `/files/${inheritedId}`)).json()).file;
  expect(inherited.confidential).toBe(true);
  expect(inherited.confidentialSelf).toBe(false);
  expect((await (await call(tok.reader, "GET", `/files/${docId}`)).json()).file.confidential).toBe(false);
});

test.skipIf(!live)("explication locale : passage, page, mots trouvés, raisons, rien d'envoyé dehors", async () => {
  sent = [];
  const res = await call(tok.reader, "POST", "/explain/local", { fileId: docId, q: `${rare} offrandes` });
  expect(res.status).toBe(200);
  const e = (await res.json()).explanation;
  expect(e.fileId).toBe(docId);
  expect(e.passages.length).toBeGreaterThanOrEqual(1);
  expect(e.passages[0].text).toContain(MARK_START);
  expect(e.words.found).toContain("offrandes");
  expect(e.words.missing).toEqual([]);
  expect(e.reasons.length).toBeGreaterThan(0);
  expect(e.info.passageCount).toBeGreaterThanOrEqual(1);
  expect(e.info.category).toBeTruthy();
  // les mots sont là, mais le sens du passage est trop loin de la phrase pour compter : niveau « mots trouvés », pas de similarité
  expect(e.level).toBe("words");
  expect(e.score).toBeNull();
  expect(sent).toHaveLength(0);
  // une phrase sans lien : le mot absent est signalé
  const other = (await (await call(tok.reader, "POST", "/explain/local", { fileId: docId, q: `${rare} introuvablemotxyz` })).json()).explanation;
  expect(other.words.missing).toContain("introuvablemotxyz");
  // valeurs invalides
  expect((await call(tok.reader, "POST", "/explain/local", { fileId: "x", q: "abc" })).status).toBe(404);
  expect((await call(tok.reader, "POST", "/explain/local", { fileId: docId, q: "a" })).status).toBe(400);
  expect((await call(tok.reader, "POST", "/explain/local", { fileId: crypto.randomUUID(), q: "abc" })).status).toBe(404);
  // confidentiel : l'explication locale reste permise (rien ne sort du serveur)
  expect((await call(tok.reader, "POST", "/explain/local", { fileId: secretId, q: rare })).status).toBe(200);
});

test.skipIf(!live)("interrupteur Gemini : éteint par défaut, réservé aux administrateurs, journalisé", async () => {
  const st = async (t: string) => (await (await call(t, "GET", "/explain/status")).json()).gemini;
  expect(await st(tok.reader)).toMatchObject({ allowed: false, enabled: false, keyPresent: true });
  expect(await st(tok.contrib)).toMatchObject({ allowed: true, enabled: false });
  expect((await call(tok.contrib, "GET", "/admin/ai")).status).toBe(403);
  expect((await call(tok.contrib, "PUT", "/admin/ai", { enabled: true })).status).toBe(403);
  expect((await call(tok.admin, "PUT", "/admin/ai", { enabled: "oui" })).status).toBe(400);
  const state = (await (await call(tok.admin, "GET", "/admin/ai")).json()).ai;
  expect(state.enabled).toBe(false);
  expect(state.model).toBe(env.GEMINI_MODEL);
  // éteint : Gemini refusé, même pour un contributeur
  const refused = await call(tok.contrib, "POST", "/explain/gemini", { fileId: docId, q: rare });
  expect(refused.status).toBe(403);
  expect((await refused.json()).error).toContain("désactivée");
  expect(sent).toHaveLength(0);
  const on = (await (await call(tok.admin, "PUT", "/admin/ai", { enabled: true })).json()).ai;
  expect(on.enabled).toBe(true);
  expect(await st(tok.contrib)).toMatchObject({ enabled: true });
  const { getDb } = await import("../src/core/db");
  expect(Number((await getDb()`select count(*)::int n from activity_log where action = 'ai_enable' and user_id in (select id from users where email = ${mail("admin")})`)[0].n)).toBe(1);
});

test.skipIf(!live)("explication Gemini : rôles, confidentialité, clé absente", async () => {
  sent = [];
  expect((await call(tok.reader, "POST", "/explain/gemini", { fileId: docId, q: rare })).status).toBe(403);
  const direct = await call(tok.contrib, "POST", "/explain/gemini", { fileId: secretId, q: rare });
  expect(direct.status).toBe(403);
  expect((await direct.json()).error).toContain("confidentiel");
  const viaCategory = await call(tok.admin, "POST", "/explain/gemini", { fileId: inheritedId, q: rare });
  expect(viaCategory.status).toBe(403);
  expect((await viaCategory.json()).error).toContain("confidentiel");
  expect(sent).toHaveLength(0);
  (env as any).GEMINI_API_KEY = "";
  const noKey = await call(tok.contrib, "POST", "/explain/gemini", { fileId: docId, q: rare });
  expect(noKey.status).toBe(503);
  expect((await noKey.json()).error).toContain("GEMINI_API_KEY");
  (env as any).GEMINI_API_KEY = "cle-de-test-gemini";
  expect(sent).toHaveLength(0);
});

test.skipIf(!live)("explication Gemini : seuls les passages utiles partent, réponse gardée, journal, pas de second envoi", async () => {
  sent = [];
  geminiAnswer = { status: 200, text: "Ce document présente le budget de la convention." };
  const res = await call(tok.contrib, "POST", "/explain/gemini", { fileId: docId, q: `Budget ${rare}` });
  expect(res.status).toBe(200);
  const e = (await res.json()).explanation;
  expect(e.text).toBe("Ce document présente le budget de la convention.");
  expect(e.cached).toBe(false);
  expect(e.model).toBe(env.GEMINI_MODEL);
  expect(sent).toHaveLength(1);
  expect(sent[0].url).toContain(`/models/${env.GEMINI_MODEL}:generateContent`);
  expect(sent[0].key).toBe("cle-de-test-gemini");
  expect(sent[0].url).not.toContain("cle-de-test-gemini");
  expect(sent[0].body).toContain(rare);
  expect(sent[0].body).toContain(`Rapport convention ${x}`);
  // rien venant des fichiers confidentiels
  expect(sent[0].body).not.toContain("secret");
  // journal : qui, quel document, quel fournisseur
  const { getDb } = await import("../src/core/db");
  const log = await getDb()`select detail, user_id from activity_log where action = 'ai_explain' and user_id in (select id from users where email = ${mail("contrib")})`;
  expect(log).toHaveLength(1);
  const detail = typeof log[0].detail === "string" ? JSON.parse(log[0].detail as string) : log[0].detail;
  expect(String((await getDb()`select file_id from activity_log where action = 'ai_explain' and user_id in (select id from users where email = ${mail("contrib")})`)[0].file_id)).toBe(docId);
  expect(detail).toMatchObject({ fileId: docId, provider: "gemini", model: env.GEMINI_MODEL });
  expect(detail.passages).toBeGreaterThanOrEqual(1);
  // même question (accents et majuscules ignorés) : réponse gardée, rien ne repart
  const again = await call(tok.admin, "POST", "/explain/gemini", { fileId: docId, q: `  BUDGET   ${rare} ` });
  expect((await again.json()).explanation).toMatchObject({ cached: true, text: "Ce document présente le budget de la convention." });
  expect(sent).toHaveLength(1);
  // le statut admin compte les envois
  const state = (await (await call(tok.admin, "GET", "/admin/ai")).json()).ai;
  expect(state.sentLast30Days).toBeGreaterThanOrEqual(1);
  expect(state.savedExplanations).toBeGreaterThanOrEqual(1);
  expect(state.confidentialFiles).toBeGreaterThanOrEqual(1);
  expect(state.confidentialCategories).toBeGreaterThanOrEqual(1);
  // réindexer le fichier efface l'explication gardée
  await call(tok.admin, "POST", `/indexing/files/${docId}?force=1`);
  expect(Number((await getDb()`select count(*)::int n from explanations where file_id = ${docId}::uuid`)[0].n)).toBe(0);
});

test.skipIf(!live)("explication Gemini : erreurs de Google traduites, rien d'enregistré", async () => {
  const { getDb } = await import("../src/core/db");
  const body = { fileId: docId, q: `offrandes ${rare} erreur` };
  geminiAnswer = { status: 429 };
  const quota = await call(tok.contrib, "POST", "/explain/gemini", body);
  expect(quota.status).toBe(429);
  expect((await quota.json()).error).toContain("quota");
  geminiAnswer = { status: 403 };
  const refused = await call(tok.contrib, "POST", "/explain/gemini", body);
  expect(refused.status).toBe(502);
  expect((await refused.json()).error).not.toContain("cle-de-test-gemini");
  geminiAnswer = { status: 404 };
  const gone = await call(tok.contrib, "POST", "/explain/gemini", body);
  expect(gone.status).toBe(502);
  expect((await gone.json()).error).toContain("GEMINI_MODEL");
  geminiAnswer = { status: 500 };
  expect((await call(tok.contrib, "POST", "/explain/gemini", body)).status).toBe(502);
  geminiAnswer = { status: 200, text: "" };
  expect((await call(tok.contrib, "POST", "/explain/gemini", body)).status).toBe(502);
  expect(Number((await getDb()`select count(*)::int n from explanations where file_id = ${docId}::uuid`)[0].n)).toBe(0);
  // aucun passage utile : rien à envoyer
  geminiAnswer = { status: 200, text: "ok" };
  sent.length = 0;
  const none = await call(tok.contrib, "POST", "/explain/gemini", { fileId: docId, q: "zzzzqqqqwwww" });
  expect(none.status).toBe(400);
  expect(sent).toHaveLength(0);
});

test.skipIf(!live)("fichier confidentiel levé : Gemini de nouveau possible ; à la corbeille : introuvable", async () => {
  geminiAnswer = { status: 200, text: "Explication de la note." };
  expect((await call(tok.contrib, "PATCH", `/files/${secretId}`, { confidential: false })).status).toBe(200);
  const ok = await call(tok.contrib, "POST", "/explain/gemini", { fileId: secretId, q: `budget ${rare} secret` });
  expect(ok.status).toBe(200);
  expect((await call(tok.contrib, "DELETE", `/files/${secretId}`)).status).toBeLessThan(300);
  expect((await call(tok.contrib, "POST", "/explain/local", { fileId: secretId, q: rare })).status).toBe(404);
});
