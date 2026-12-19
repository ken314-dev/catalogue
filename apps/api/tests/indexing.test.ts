import { afterAll, beforeAll, expect, test } from "bun:test";
import { strToU8, zipSync } from "fflate";
import { app } from "../src/app";
import { env } from "../src/core/env";
import { chunkPages, CHUNK_SIZE, normalizeText } from "../src/modules/indexing/chunk";
import { getEmbeddingProvider, normalize, setEmbeddingProviderForTests, type EmbeddingProvider } from "../src/modules/indexing/embeddings";
import { decodeEntities, extractPages, rtfToText } from "../src/modules/indexing/extract";
import { MARK_END, MARK_START } from "../src/modules/indexing/search.service";

const call = (token: string, method: string, path: string, body?: unknown) =>
  app.request(path, { method, headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" }, body: body === undefined ? undefined : JSON.stringify(body) });

// --- Fabrication de petits documents pour les essais (aucun fichier binaire dans le dépôt)

function buildPdf(pages: string[]): Uint8Array {
  const objs: string[] = [];
  objs[1] = "<< /Type /Catalog /Pages 2 0 R >>";
  objs[2] = `<< /Type /Pages /Kids [${pages.map((_, i) => `${4 + i * 2} 0 R`).join(" ")}] /Count ${pages.length} >>`;
  objs[3] = "<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >>";
  pages.forEach((t, i) => {
    const stream = `BT /F1 12 Tf 50 700 Td (${t.replace(/[()\\]/g, "\\$&")}) Tj ET`;
    objs[4 + i * 2] = `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] /Contents ${5 + i * 2} 0 R /Resources << /Font << /F1 3 0 R >> >> >>`;
    objs[5 + i * 2] = `<< /Length ${stream.length} >>\nstream\n${stream}\nendstream`;
  });
  let out = "%PDF-1.4\n";
  const offsets: number[] = [];
  for (let n = 1; n < objs.length; n++) {
    offsets[n] = out.length;
    out += `${n} 0 obj\n${objs[n]}\nendobj\n`;
  }
  const xref = out.length;
  out += `xref\n0 ${objs.length}\n0000000000 65535 f \n${offsets.slice(1).map((o) => `${String(o).padStart(10, "0")} 00000 n \n`).join("")}`;
  out += `trailer\n<< /Size ${objs.length} /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF\n`;
  return new TextEncoder().encode(out);
}

const docx = (paragraphs: string[]) =>
  zipSync({
    "[Content_Types].xml": strToU8("<Types/>"),
    "word/document.xml": strToU8(`<?xml version="1.0"?><w:document><w:body>${paragraphs.map((p) => `<w:p><w:r><w:t xml:space="preserve">${p}</w:t></w:r></w:p>`).join("")}</w:body></w:document>`),
  });
const pptx = (slides: string[]) =>
  zipSync({
    "ppt/presentation.xml": strToU8("<p/>"),
    ...Object.fromEntries(slides.map((s, i) => [`ppt/slides/slide${i + 1}.xml`, strToU8(`<p:sld><a:p><a:r><a:t>${s}</a:t></a:r></a:p></p:sld>`)])),
  });
const xlsx = (strings: string[]) =>
  zipSync({
    "xl/workbook.xml": strToU8('<workbook><sheets><sheet name="Budget 2026" sheetId="1"/></sheets></workbook>'),
    "xl/sharedStrings.xml": strToU8(`<sst>${strings.map((s) => `<si><t>${s}</t></si>`).join("")}</sst>`),
  });
const odt = (paragraphs: string[]) =>
  zipSync({
    mimetype: strToU8("application/vnd.oasis.opendocument.text"),
    "content.xml": strToU8(`<office:document-content><office:body><office:text>${paragraphs.map((p) => `<text:p>${p}</text:p>`).join("")}</office:text></office:body></office:document-content>`),
  });

// Embeddings de test : chaque mot (sans accent) pèse sur une case, puis le vecteur est normalisé. Deux textes qui partagent des mots se ressemblent.
const DIM = 384;
const words = (t: string) => t.toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "").match(/[a-z0-9]{3,}/g) ?? [];
function fakeProvider(model = "bag-of-words", dimension = DIM): EmbeddingProvider {
  return {
    name: "fake",
    model,
    dimension,
    async embed(texts) {
      return texts.map((t) => {
        const v = new Array(dimension).fill(0);
        for (const w of words(t.replace(/^(query|passage): /, ""))) {
          let h = 0;
          for (const ch of w) h = (h * 31 + ch.charCodeAt(0)) % dimension;
          v[h] += 1;
        }
        return normalize(v);
      });
    },
  };
}

// --- Essais sans base de données

test("découpage : textes courts entiers, textes longs en passages recouvrants, page conservée", () => {
  expect(chunkPages([{ page: 1, text: "   " }])).toEqual([]);
  const short = chunkPages([{ page: 3, text: "Bonjour   le\n\n\n\nmonde" }]);
  expect(short).toEqual([{ page: 3, position: 0, content: "Bonjour le\n\nmonde" }]);

  const sentence = "La prière du matin rassemble toute la communauté autour de la parole. ";
  const long = chunkPages([{ page: 1, text: sentence.repeat(40) }, { page: 2, text: sentence.repeat(20) }]);
  expect(long.length).toBeGreaterThan(3);
  expect(long.every((c) => c.content.length <= CHUNK_SIZE)).toBe(true);
  expect(long.map((c) => c.position)).toEqual(long.map((_, i) => i));
  expect(long.some((c) => c.page === 2)).toBe(true);
  // recouvrement : le début du passage suivant reprend la fin du précédent
  const tail = long[0].content.slice(-40).trim().split(" ").slice(-3).join(" ");
  expect(long[1].content.includes(tail.split(" ")[0])).toBe(true);
});

test("découpage : un texte sans espace ne bloque pas, et le nombre de passages est plafonné", () => {
  const blob = chunkPages([{ page: 1, text: "x".repeat(5000) }]);
  expect(blob.length).toBeGreaterThanOrEqual(5);
  const huge = chunkPages([{ page: 1, text: "mot ".repeat(2_000_000) }]);
  expect(huge.length).toBe(4000);
  expect(normalizeText("a\u0000b")).toBe("ab");
});

test("extraction : Word, PowerPoint, Excel, OpenDocument, texte, RTF", async () => {
  const d = await extractPages(docx(["Le jeûne &amp; la prière", "Deuxième paragraphe"]), "x.docx");
  expect(d).toHaveLength(1);
  expect(d![0].text).toContain("Le jeûne & la prière\nDeuxième paragraphe");

  const p = await extractPages(pptx(["Titre un", "Titre deux"]), "x.pptx");
  expect(p!.map((x) => x.page)).toEqual([1, 2]);
  expect(p![1].text).toContain("Titre deux");

  const x = await extractPages(xlsx(["Budget annuel", "Offrandes"]), "x.xlsx");
  expect(x![0].text).toContain("Budget 2026");
  expect(x![0].text).toContain("Offrandes");

  const o = await extractPages(odt(["Premier", "Second"]), "x.odt");
  expect(o![0].text).toContain("Premier\nSecond");

  const t = await extractPages(new TextEncoder().encode("﻿Événement spécial"), "x.txt");
  expect(t![0].text).toBe("Événement spécial");
  const latin = await extractPages(Uint8Array.of(0x63, 0x61, 0x66, 0xe9), "x.csv");
  expect(latin![0].text).toBe("café");

  expect(await extractPages(new Uint8Array(10), "ancien.doc")).toBeNull();
  expect(await extractPages(new Uint8Array(10), "ancien.xls")).toBeNull();
  expect(await extractPages(new Uint8Array(10), "ancien.ppt")).toBeNull();
  await expect(extractPages(new Uint8Array([1, 2, 3]), "casse.docx")).rejects.toThrow();
});

test("extraction PDF : une page par page, texte lisible", async () => {
  const pages = await extractPages(buildPdf(["Premiere page sur le jeune", "Seconde page sur la priere"]), "x.pdf");
  expect(pages!.map((p) => p.page)).toEqual([1, 2]);
  expect(pages![0].text).toContain("Premiere page sur le jeune");
  expect(pages![1].text).toContain("priere");
});

test("RTF et entités", () => {
  const rtf = String.raw`{\rtf1\ansi\deff0{\fonttbl{\f0 Arial;}}{\colortbl;\red0\green0\blue0;}\pard Caf\'e9 et pri\u232?re\par Deuxi\'e8me ligne {\*\generator Word;}fin\par}`;
  const text = rtfToText(rtf);
  expect(text).toContain("Café et prière");
  expect(text).toContain("Deuxième ligne fin");
  expect(text).not.toContain("Arial");
  expect(text).not.toContain("generator");
  expect(decodeEntities("a &amp; b &#233; &#xe8; &inconnu;")).toBe("a & b é è &inconnu;");
});

test("fournisseurs d'embeddings : Gemini en 384 dimensions normalisées, Cloudflare en 1024, erreurs claires", async () => {
  const saved = { fetch: globalThis.fetch, provider: env.EMBEDDING_PROVIDER, key: env.GEMINI_API_KEY, acc: env.CLOUDFLARE_ACCOUNT_ID, tok: env.CLOUDFLARE_AI_TOKEN };
  const calls: { url: string; headers: Record<string, string>; body: any }[] = [];
  try {
    globalThis.fetch = (async (url: string, init: any) => {
      const body = JSON.parse(init.body);
      calls.push({ url, headers: init.headers, body });
      if (url.includes("generativelanguage")) return Response.json({ embeddings: body.requests.map(() => ({ values: Array.from({ length: 384 }, (_, i) => i % 7) })) });
      if (url.includes("cloudflare")) return Response.json({ success: true, result: { shape: [body.text.length, 1024], data: body.text.map(() => Array.from({ length: 1024 }, (_, i) => (i % 5) + 1)) } });
      return new Response("non", { status: 403 });
    }) as unknown as typeof fetch;

    (env as any).EMBEDDING_PROVIDER = "gemini";
    (env as any).GEMINI_API_KEY = "cle-de-test";
    const g = getEmbeddingProvider()!;
    expect(g.dimension).toBe(384);
    const gv = await g.embed(["un", "deux"], "query");
    expect(gv).toHaveLength(2);
    expect(gv[0]).toHaveLength(384);
    expect(Math.hypot(...gv[0])).toBeCloseTo(1, 5);
    expect(calls[0].headers["x-goog-api-key"]).toBe("cle-de-test");
    expect(calls[0].body.requests[0].taskType).toBe("RETRIEVAL_QUERY");
    expect(calls[0].body.requests[0].outputDimensionality).toBe(384);

    (env as any).GEMINI_API_KEY = undefined;
    await expect(g.embed(["x"], "passage")).rejects.toThrow("GEMINI_API_KEY");

    (env as any).EMBEDDING_PROVIDER = "cloudflare";
    (env as any).CLOUDFLARE_ACCOUNT_ID = "compte";
    (env as any).CLOUDFLARE_AI_TOKEN = "jeton";
    const cf = getEmbeddingProvider()!;
    expect(cf.dimension).toBe(1024);
    const cv = await cf.embed(["a"], "passage");
    expect(cv[0]).toHaveLength(1024);
    expect(Math.hypot(...cv[0])).toBeCloseTo(1, 5);
    expect(calls.at(-1)!.url).toContain("/accounts/compte/ai/run/@cf/baai/bge-m3");
    expect(calls.at(-1)!.headers.Authorization).toBe("Bearer jeton");

    globalThis.fetch = (async () => new Response("interdit", { status: 403 })) as unknown as typeof fetch;
    await expect(cf.embed(["a"], "passage")).rejects.toThrow("refus du service (403");

    (env as any).EMBEDDING_PROVIDER = "none";
    expect(getEmbeddingProvider()).toBeNull();
    (env as any).EMBEDDING_PROVIDER = "inconnu";
    expect(() => getEmbeddingProvider()).toThrow("inconnu");
  } finally {
    globalThis.fetch = saved.fetch;
    (env as any).EMBEDDING_PROVIDER = saved.provider;
    (env as any).GEMINI_API_KEY = saved.key;
    (env as any).CLOUDFLARE_ACCOUNT_ID = saved.acc;
    (env as any).CLOUDFLARE_AI_TOKEN = saved.tok;
    setEmbeddingProviderForTests(live ? fakeProvider() : undefined);
  }
});

test("recherche et indexation sans connexion : 401", async () => {
  expect((await app.request("/search?q=prière")).status).toBe(401);
  expect((await app.request("/indexing")).status).toBe(401);
  expect((await app.request("/indexing/files/x", { method: "POST" })).status).toBe(401);
});

// --- Essais avec la base et le stockage

const live = !!process.env.DATABASE_URL && !!process.env.JWT_SECRET && process.env.JWT_SECRET.length >= 32 && !!process.env.S3_ENDPOINT && !!process.env.S3_BUCKET && !!process.env.S3_ACCESS_KEY_ID && !!process.env.S3_SECRET_ACCESS_KEY;
const tag = crypto.randomUUID().slice(0, 8);
const mail = (k: string) => `test-idx-${k}-${tag}@catalogue.test`;
const password = "Mot-de-passe-de-test-1";
const tok: Record<string, string> = {};
let catId = "";
// Mot rare propre à cet essai : les vrais documents du catalogue ne le contiennent pas.
const rare = `zorglub${tag.replace(/[^a-z0-9]/g, "x")}`;

async function login(email: string): Promise<string> {
  const res = await app.request("/auth/login", { method: "POST", headers: { "Content-Type": "application/json", "x-forwarded-for": `10.8.${Math.floor(Math.random() * 250)}.${Math.floor(Math.random() * 250)}` }, body: JSON.stringify({ email, password }) });
  return (await res.json()).token;
}

beforeAll(async () => {
  if (!live) return;
  setEmbeddingProviderForTests(fakeProvider());
  const { getDb } = await import("../src/core/db");
  const hash = await Bun.password.hash(password);
  await getDb()`insert into users (email, name, password_hash, role) values
    (${mail("admin")}, 'Admin idx', ${hash}, 'admin'), (${mail("contrib")}, 'Contributeur idx', ${hash}, 'contributor'), (${mail("reader")}, 'Lecteur idx', ${hash}, 'reader')`;
  for (const k of ["admin", "contrib", "reader"]) tok[k] = await login(mail(k));
  catId = (await (await call(tok.reader, "GET", "/catalog/categories")).json()).categories[0].id;
});

afterAll(async () => {
  setEmbeddingProviderForTests(undefined);
  if (!live) return;
  const { getDb } = await import("../src/core/db");
  const { getStorage } = await import("../src/core/storage");
  const sql = getDb();
  const who = sql`select id from users where email like ${"test-idx-%-" + tag + "@catalogue.test"}`;
  for (const f of await sql`select storage_key from files where uploaded_by in (${who})`) await getStorage().delete(f.storage_key as string).catch(() => {});
  await sql`delete from files where uploaded_by in (${who})`;
  await sql`delete from activity_log where user_id in (${who})`;
  await sql`delete from users where email like ${"test-idx-%-" + tag + "@catalogue.test"}`;
});

async function upload(label: string, bytes: Uint8Array, name: string, type: string): Promise<string> {
  const form = new FormData();
  form.append("file", new File([bytes as BlobPart], name, { type }));
  form.append("title", `${label} ${tag}`);
  form.append("categoryId", catId);
  const res = await app.request("/files", { method: "POST", headers: { Authorization: `Bearer ${tok.contrib}` }, body: form });
  expect(res.status).toBe(201);
  return (await res.json()).file.id;
}
const index = async (id: string, query = "") => (await (await call(tok.admin, "POST", `/indexing/files/${id}${query}`)).json()).result;
const search = async (q: string, mode = "keywords", token = tok.reader) => call(token, "GET", `/search?q=${encodeURIComponent(q)}&mode=${mode}`);
const DOCX_TYPE = "application/vnd.openxmlformats-officedocument.wordprocessingml.document";

let wordId = "";
let pdfId = "";

test.skipIf(!live)("indexation : Word et PDF sont lus, les passages gardent leur page, relancer ne double rien", async () => {
  wordId = await upload("Compte rendu prière", docx([`Le jeûne et la prière de la semaine. Mot rare : ${rare}.`, "La réunion des responsables aura lieu samedi."]), "cr.docx", DOCX_TYPE);
  pdfId = await upload("Programme deux pages", buildPdf(["Premiere page: accueil des invites", `Seconde page: ${rare} budget et offrandes`]), "prog.pdf", "application/pdf");

  const w = await index(wordId);
  if (w.status !== "done") console.log("indexation Word :", w);
  expect(w.status).toBe("done");
  expect(w.chunks).toBeGreaterThan(0);
  expect(w.semantic).toBe("done");
  const p = await index(pdfId);
  expect(p.status).toBe("done");
  expect(p.chunks).toBe(2);

  const { getDb } = await import("../src/core/db");
  const sql = getDb();
  const count = async (id: string) => Number((await sql`select count(*)::int n from chunks where file_id = ${id}::uuid`)[0].n);
  const before = await count(pdfId);
  await index(pdfId);
  await index(pdfId, "?force=1");
  expect(await count(pdfId)).toBe(before);
  const f = (await sql`select text_status, embedded_model, text_indexed_at, embedded_at from files where id = ${pdfId}::uuid`)[0];
  expect(f.text_status).toBe("done");
  expect(f.embedded_model).toBe("fake:bag-of-words:384");
  expect(await sql`select 1 from chunks where file_id = ${pdfId}::uuid and embedding is null`).toHaveLength(0);
});

test.skipIf(!live)("recherche par mots : accents et majuscules ignorés, extrait surligné, page du PDF", async () => {
  const res = await search("JEUNE prière");
  expect(res.status).toBe(200);
  const body = await res.json();
  const hit = body.hits.find((h: { fileId: string }) => h.fileId === wordId);
  expect(hit).toBeDefined();
  expect(hit.snippet).toContain(MARK_START);
  expect(hit.snippet).toContain(MARK_END);
  expect(hit.title).toBe(`Compte rendu prière ${tag}`);
  expect(hit.categoryName).toBeTruthy();

  const rareRes = await (await search(rare)).json();
  expect(rareRes.total).toBe(2);
  const pdfHit = rareRes.hits.find((h: { fileId: string }) => h.fileId === pdfId);
  expect(pdfHit.page).toBe(2);
  expect(pdfHit.snippet).toContain(`${MARK_START}${rare}${MARK_END}`);

  expect((await (await search(`inexistant${tag.replace(/[^a-z0-9]/g, "x")}`)).json()).total).toBe(0);
  // mot vide de sens (liste d'exclusion) : aucun résultat, pas d'erreur
  expect((await search("le la les")).status).toBe(200);
  // pagination
  const page = await (await call(tok.reader, "GET", `/search?q=${rare}&limit=1&offset=1`)).json();
  expect(page.total).toBe(2);
  expect(page.hits).toHaveLength(1);
});

test.skipIf(!live)("recherche par le sens : les passages proches sortent en premier", async () => {
  const res = await search("budget et offrandes", "meaning");
  expect(res.status).toBe(200);
  const body = await res.json();
  expect(body.mode).toBe("meaning");
  expect(body.hits[0].fileId).toBe(pdfId);
  expect(body.hits[0].page).toBe(2);
  expect(body.hits[0].score).toBeGreaterThan(0.3);
  expect(body.hits[0].score).toBeLessThanOrEqual(1.0001);
  expect(body.hits[0].snippet).not.toContain(MARK_START);
  expect(body.total).toBeGreaterThanOrEqual(1);
});

test.skipIf(!live)("recherche : questions mal formées refusées, tous les rôles connectés peuvent chercher", async () => {
  expect((await search("a")).status).toBe(400);
  expect((await search("x".repeat(201))).status).toBe(400);
  expect((await search("prière", "inconnu")).status).toBe(400);
  for (const k of ["reader", "contrib", "admin"]) expect((await search(rare, "keywords", tok[k])).status).toBe(200);
});

test.skipIf(!live)("indexation : réservée aux administrateurs", async () => {
  for (const k of ["contrib", "reader"]) {
    expect((await call(tok[k], "GET", "/indexing")).status).toBe(403);
    expect((await call(tok[k], "GET", "/indexing/todo")).status).toBe(403);
    expect((await call(tok[k], "POST", `/indexing/files/${wordId}`)).status).toBe(403);
    expect((await call(tok[k], "POST", "/indexing/check")).status).toBe(403);
  }
});

test.skipIf(!live)("formats non lisibles, vides, absents : état clair, sans erreur", async () => {
  const ole = new Uint8Array(600);
  ole.set([0xd0, 0xcf, 0x11, 0xe0, 0xa1, 0xb1, 0x1a, 0xe1]);
  const oldDoc = await upload("Ancien document", ole, "ancien.doc", "application/msword");
  const r1 = await index(oldDoc);
  expect(r1.status).toBe("unsupported");

  const blank = await upload("Texte vide", new TextEncoder().encode("   \n  \n"), "vide.txt", "text/plain");
  expect((await index(blank)).status).toBe("empty");

  const img = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0, 0, 0]);
  const form = new FormData();
  form.append("file", new File([img], "p.png", { type: "image/png" }));
  form.append("title", `Image ${tag}`);
  form.append("categoryId", catId);
  const imgRes = await app.request("/files", { method: "POST", headers: { Authorization: `Bearer ${tok.contrib}` }, body: form });
  if (imgRes.status === 201) expect((await index((await imgRes.json()).file.id)).status).toBe("ignored");

  expect((await index("00000000-0000-4000-8000-000000000000")).status).toBe("missing");
  expect((await call(tok.admin, "POST", "/indexing/files/pas-un-uuid")).status).toBe(404);

  // le document abîmé : échec noté, réessayable
  const broken = await upload("Docx abîmé", new Uint8Array([0x50, 0x4b, 0x03, 0x04, ...new Array(200).fill(7)]), "abime.docx", DOCX_TYPE).catch(() => null);
  if (broken) expect(["failed", "empty"]).toContain((await index(broken)).status);
});

test.skipIf(!live)("état et liste de travail : un fichier jamais lu est à faire, puis plus", async () => {
  const id = await upload("À indexer", docx(["Texte tout neuf pour la liste de travail"]), "neuf.docx", DOCX_TYPE);
  const todo = async () => (await (await call(tok.admin, "GET", "/indexing/todo?limit=5000")).json()).ids as string[];
  expect(await todo()).toContain(id);
  const before = await (await call(tok.admin, "GET", "/indexing")).json();
  expect(before.semantic.ready).toBe(true);
  expect(before.semantic.provider).toBe("fake");
  expect(before.toDo).toBeGreaterThan(0);
  await index(id);
  expect(await todo()).not.toContain(id);
  const forced = (await (await call(tok.admin, "GET", "/indexing/todo?force=1&limit=5000")).json()).ids as string[];
  expect(forced).toContain(id);
  const after = await (await call(tok.admin, "GET", "/indexing")).json();
  expect(after.documents.done).toBeGreaterThanOrEqual(3);
  expect(after.chunks).toBeGreaterThan(0);
});

test.skipIf(!live)("changer de modèle : les fichiers sont à recalculer, les vecteurs sont refaits", async () => {
  setEmbeddingProviderForTests(fakeProvider("autre-modele"));
  try {
    const todo = (await (await call(tok.admin, "GET", "/indexing/todo?limit=5000")).json()).ids as string[];
    expect(todo).toContain(pdfId);
    const r = await index(pdfId);
    expect(r.semantic).toBe("done");
    const { getDb } = await import("../src/core/db");
    const f = (await getDb()`select embedded_model from files where id = ${pdfId}::uuid`)[0];
    expect(f.embedded_model).toBe("fake:autre-modele:384");
    expect((await (await call(tok.admin, "GET", "/indexing/todo?limit=5000")).json()).ids).not.toContain(pdfId);
    // les mots-clés marchent toujours
    expect((await (await search(rare)).json()).total).toBe(2);
  } finally {
    setEmbeddingProviderForTests(fakeProvider());
  }
});

test.skipIf(!live)("mauvaise dimension : le texte reste cherchable, le sens est refusé avec une explication", async () => {
  setEmbeddingProviderForTests(fakeProvider("grand-modele", 1024));
  try {
    const status = await (await call(tok.admin, "GET", "/indexing")).json();
    expect(status.semantic.ready).toBe(false);
    expect(status.semantic.problem).toContain("384");
    expect(status.semantic.problem).toContain("1024");
    const r = await index(wordId, "?force=1");
    expect(r.status).toBe("done");
    expect(r.semantic).toBe("skipped");
    expect((await search(rare)).status).toBe(200);
    const meaning = await search("prière", "meaning");
    expect(meaning.status).toBe(503);
    expect((await meaning.json()).error).toContain("1024");
    // pas de boucle : les fichiers déjà lus ne reviennent pas dans la liste de travail
    expect((await (await call(tok.admin, "GET", "/indexing/todo?limit=5000")).json()).ids).not.toContain(wordId);
  } finally {
    setEmbeddingProviderForTests(fakeProvider());
    await index(wordId, "?force=1");
  }
});

test.skipIf(!live)("recherche par le sens désactivée : les mots-clés continuent", async () => {
  setEmbeddingProviderForTests(null);
  try {
    const meaning = await search("prière", "meaning");
    expect(meaning.status).toBe(503);
    expect((await search(rare)).status).toBe(200);
    const status = await (await call(tok.admin, "GET", "/indexing")).json();
    expect(status.semantic.enabled).toBe(false);
    expect((await call(tok.admin, "POST", "/indexing/check")).status).toBe(400);
  } finally {
    setEmbeddingProviderForTests(fakeProvider());
  }
});

test.skipIf(!live)("essai du modèle : dimension, durée et ressemblance", async () => {
  const res = await call(tok.admin, "POST", "/indexing/check");
  expect(res.status).toBe(200);
  const body = await res.json();
  expect(body.dimension).toBe(384);
  expect(body.columnOk).toBe(true);
  expect(typeof body.ms).toBe("number");
  expect(body.similar).toBeGreaterThanOrEqual(body.different);
});

test.skipIf(!live)("un fichier à la corbeille n'apparaît plus dans les résultats, restauré il revient", async () => {
  expect((await call(tok.contrib, "DELETE", `/files/${pdfId}`)).status).toBeLessThan(300);
  const gone = await (await search(rare)).json();
  expect(gone.hits.some((h: { fileId: string }) => h.fileId === pdfId)).toBe(false);
  expect((await (await search("budget et offrandes", "meaning")).json()).hits.some((h: { fileId: string }) => h.fileId === pdfId)).toBe(false);
  expect((await call(tok.contrib, "POST", `/trash/${pdfId}/restore`)).status).toBeLessThan(300);
  expect((await (await search(rare)).json()).hits.some((h: { fileId: string }) => h.fileId === pdfId)).toBe(true);
});

test.skipIf(!live)("suppression définitive : les passages disparaissent avec le fichier", async () => {
  const { getDb } = await import("../src/core/db");
  expect(Number((await getDb()`select count(*)::int n from chunks where file_id = ${wordId}::uuid`)[0].n)).toBeGreaterThan(0);
  expect((await call(tok.contrib, "DELETE", `/files/${wordId}`)).status).toBeLessThan(300);
  expect((await call(tok.admin, "DELETE", `/trash/${wordId}`)).status).toBeLessThan(300);
  expect(Number((await getDb()`select count(*)::int n from chunks where file_id = ${wordId}::uuid`)[0].n)).toBe(0);
});

test("modèle local placé dans le projet : fichiers vérifiés, dossier incomplet signalé clairement", async () => {
  const { mkdtempSync, mkdirSync, writeFileSync, rmSync } = await import("node:fs");
  const { tmpdir } = await import("node:os");
  const { join } = await import("node:path");
  const { LOCAL_MODEL, LOCAL_MODEL_FILES, localModelFiles } = await import("../src/modules/indexing/embeddings");
  const dir = mkdtempSync(join(tmpdir(), "modeles-"));
  const saved = { provider: env.EMBEDDING_PROVIDER, dir: env.EMBEDDING_MODEL_DIR };
  try {
    // aucun fichier : le modèle sera téléchargé
    expect((await localModelFiles(dir)).present).toEqual([]);
    // une partie des fichiers : erreur claire qui nomme ce qui manque
    mkdirSync(join(dir, LOCAL_MODEL), { recursive: true });
    writeFileSync(join(dir, LOCAL_MODEL, "config.json"), "{}");
    const partial = await localModelFiles(dir);
    expect(partial.present).toEqual(["config.json"]);
    expect(partial.missing).toContain("onnx/model_quantized.onnx");
    (env as any).EMBEDDING_PROVIDER = "local";
    (env as any).EMBEDDING_MODEL_DIR = dir;
    setEmbeddingProviderForTests(undefined);
    await expect(getEmbeddingProvider()!.embed(["x"], "query")).rejects.toThrow(/incomplet.*onnx\/model_quantized\.onnx/);
    // tous les fichiers présents : reconnus complets
    for (const f of LOCAL_MODEL_FILES) {
      mkdirSync(join(dir, LOCAL_MODEL, f, ".."), { recursive: true });
      writeFileSync(join(dir, LOCAL_MODEL, f), "x");
    }
    expect((await localModelFiles(dir)).missing).toEqual([]);
  } finally {
    (env as any).EMBEDDING_PROVIDER = saved.provider;
    (env as any).EMBEDDING_MODEL_DIR = saved.dir;
    setEmbeddingProviderForTests(live ? fakeProvider() : undefined);
    rmSync(dir, { recursive: true, force: true });
  }
});
