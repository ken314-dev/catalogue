import { afterAll, beforeAll, expect, test } from "bun:test";
import { app } from "../src/app";

const bearer = (token: string) => ({ Authorization: `Bearer ${token}` });
const upload = (token: string | null, file: File, fields: Record<string, string> = {}) => {
  const form = new FormData();
  form.append("file", file);
  for (const [k, v] of Object.entries(fields)) form.append(k, v);
  return app.request("/files", { method: "POST", headers: token ? bearer(token) : {}, body: form });
};

// Un petit PDF valide, rendu unique à chaque exécution (le catalogue refuse les doublons).
const makePdf = (label: string) => new Blob([`%PDF-1.4\n% ${label}\n1 0 obj\n<< /Type /Catalog >>\nendobj\ntrailer\n<< /Root 1 0 R >>\n%%EOF\n`]);

// Ces tests n'ont besoin ni de base ni de stockage.
test("POST /files sans connexion répond 401", async () => {
  const res = await upload(null, new File([makePdf("x")], "a.pdf", { type: "application/pdf" }));
  expect(res.status).toBe(401);
});

// Les tests suivants utilisent la vraie base et le vrai stockage : ils ne tournent que si tout est configuré.
const live = !!process.env.DATABASE_URL && !!process.env.JWT_SECRET && process.env.JWT_SECRET.length >= 32 && !!process.env.S3_ENDPOINT && !!process.env.S3_BUCKET && !!process.env.S3_ACCESS_KEY_ID && !!process.env.S3_SECRET_ACCESS_KEY;
const tag = crypto.randomUUID().slice(0, 8);
const contribEmail = `test-contrib-${tag}@catalogue.test`;
const readerEmail = `test-reader-${tag}@catalogue.test`;
const password = "Mot-de-passe-de-test-1";
let contribToken = "";
let readerToken = "";
let categoryId = "";
const api = (token: string, method: string, path: string, body?: unknown) =>
  app.request(path, { method, headers: { ...bearer(token), "Content-Type": "application/json" }, body: body === undefined ? undefined : JSON.stringify(body) });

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
  categoryId = (await (await api(readerToken, "GET", "/catalog/categories")).json()).categories[0].id;
});

afterAll(async () => {
  if (!live) return;
  const { getDb } = await import("../src/core/db");
  const { getStorage } = await import("../src/core/storage");
  const sql = getDb();
  const rows = await sql`select storage_key from files where uploaded_by in (select id from users where email in (${contribEmail}, ${readerEmail}))`;
  for (const r of rows) await getStorage().delete(r.storage_key as string).catch(() => {});
  await sql`delete from activity_log where user_id in (select id from users where email in (${contribEmail}, ${readerEmail}))`;
  await sql`delete from files where uploaded_by in (select id from users where email in (${contribEmail}, ${readerEmail}))`;
  await sql`delete from themes where name like ${"%" + tag}`;
  await sql`delete from events where name like ${"%" + tag}`;
  await sql`delete from users where email in (${contribEmail}, ${readerEmail})`;
});

test.skipIf(!live)("le stockage répond", async () => {
  const res = await app.request("/health/storage");
  expect(res.status).toBe(200);
});

test.skipIf(!live)("un lecteur ne peut pas ajouter de fichier", async () => {
  const res = await upload(readerToken, new File([makePdf(`lecteur-${tag}`)], "a.pdf", { type: "application/pdf" }));
  expect(res.status).toBe(403);
});

test.skipIf(!live)("ajout, liste, lien de téléchargement, doublon", async () => {
  const content = makePdf(`contenu-${tag}`);
  const original = new Uint8Array(await content.arrayBuffer());

  const res = await upload(contribToken, new File([content], "Procès-verbal été.pdf", { type: "application/pdf" }), { title: `PV ${tag}`, description: "Test automatique", categoryId });
  expect(res.status).toBe(201);
  const { file } = await res.json();
  expect(file.kind).toBe("document");
  expect(file.title).toBe(`PV ${tag}`);
  expect(file.sizeBytes).toBe(original.length);

  const list = await (await app.request("/files?limit=5", { headers: bearer(readerToken) })).json();
  expect(list.files.some((f: { id: string }) => f.id === file.id)).toBe(true);

  const urlRes = await app.request(`/files/${file.id}/url?download=1`, { headers: bearer(readerToken) });
  expect(urlRes.status).toBe(200);
  const { url } = await urlRes.json();
  const downloaded = new Uint8Array(await (await fetch(url)).arrayBuffer());
  expect(downloaded).toEqual(original);

  const again = await upload(contribToken, new File([content], "autre-nom.pdf", { type: "application/pdf" }), { categoryId });
  expect(again.status).toBe(409);
});

test.skipIf(!live)("fichiers refusés : faux PDF, SVG, format inconnu, vide", async () => {
  const fake = await upload(contribToken, new File([`pas un pdf ${tag}`], "faux.pdf", { type: "application/pdf" }), { categoryId });
  expect(fake.status).toBe(400);
  const svg = await upload(contribToken, new File([`<svg ${tag}/>`], "dessin.svg", { type: "image/svg+xml" }), { categoryId });
  expect(svg.status).toBe(400);
  const exe = await upload(contribToken, new File([`MZ${tag}`], "programme.exe", { type: "application/octet-stream" }), { categoryId });
  expect(exe.status).toBe(400);
  const empty = await upload(contribToken, new File([], "vide.pdf", { type: "application/pdf" }), { categoryId });
  expect(empty.status).toBe(400);
});

test.skipIf(!live)("métadonnées : catégorie, plusieurs thèmes, événement et date sont enregistrés et renvoyés", async () => {
  const t1 = (await (await api(contribToken, "POST", "/catalog/themes", { name: `Foi ${tag}` })).json()).theme;
  const t2 = (await (await api(contribToken, "POST", "/catalog/themes", { name: `Louange ${tag}` })).json()).theme;
  const ev = (await (await api(contribToken, "POST", "/catalog/events", { name: `Conférence ${tag}`, eventDate: "2026-03-14" })).json()).event;

  const res = await upload(contribToken, new File([makePdf(`meta-${tag}`)], "meta.pdf", { type: "application/pdf" }), {
    title: `Meta ${tag}`,
    categoryId,
    themeIds: JSON.stringify([t1.id, t2.id, t1.id]),
    eventId: ev.id,
    docDate: "2026-03-15",
  });
  expect(res.status).toBe(201);
  const { file } = await res.json();
  expect(file.category.id).toBe(categoryId);
  expect(file.themes.map((t: { id: string }) => t.id).sort()).toEqual([t1.id, t2.id].sort());
  expect(file.event).toEqual({ id: ev.id, name: `Conférence ${tag}`, eventDate: "2026-03-14" });
  expect(file.docDate).toBe("2026-03-15");

  // Les thèmes utilisés remontent dans la recherche avec leur nombre d'usages.
  const found = await (await api(readerToken, "GET", `/catalog/themes?q=${encodeURIComponent(`Foi ${tag}`)}`)).json();
  expect(found.themes.find((t: { id: string }) => t.id === t1.id).uses).toBe(1);
});

test.skipIf(!live)("sans thème, sans événement ni date : accepté ; sans catégorie ou avec des valeurs fausses : refusé", async () => {
  const ok = await upload(contribToken, new File([makePdf(`simple-${tag}`)], "simple.pdf", { type: "application/pdf" }), { categoryId });
  expect(ok.status).toBe(201);
  const { file } = await ok.json();
  expect(file.themes).toEqual([]);
  expect(file.event).toBeNull();
  expect(file.docDate).toBeNull();

  const pdf = (label: string) => new File([makePdf(`${label}-${tag}`)], "x.pdf", { type: "application/pdf" });
  const unknown = "00000000-0000-4000-8000-000000000000";
  expect((await upload(contribToken, pdf("sans-cat"))).status).toBe(400);
  expect((await upload(contribToken, pdf("cat-inconnue"), { categoryId: unknown })).status).toBe(400);
  expect((await upload(contribToken, pdf("theme-inconnu"), { categoryId, themeIds: JSON.stringify([unknown]) })).status).toBe(400);
  expect((await upload(contribToken, pdf("themes-cassés"), { categoryId, themeIds: "pas du json" })).status).toBe(400);
  expect((await upload(contribToken, pdf("event-inconnu"), { categoryId, eventId: unknown })).status).toBe(400);
  expect((await upload(contribToken, pdf("date-fausse"), { categoryId, docDate: "2026-13-40" })).status).toBe(400);

  // Aucun de ces refus n'a laissé de fichier derrière lui.
  const { getDb } = await import("../src/core/db");
  const leftovers = await getDb()`select 1 from files where title = 'x' and uploaded_by in (select id from users where email = ${contribEmail})`;
  expect(leftovers.length).toBe(0);
});

test.skipIf(!live)("docx : accepté si le contenu est un document Word, refusé sinon", async () => {
  const docxMime = "application/vnd.openxmlformats-officedocument.wordprocessingml.document";
  // Contenu minimal : l'en-tête d'une archive zip puis le nom du fichier principal d'un document Word.
  const word = (label: string) => new Uint8Array([0x50, 0x4b, 0x03, 0x04, ...new TextEncoder().encode(`${label}\0word/document.xml`)]);
  const ok = await upload(contribToken, new File([word(`ok-${tag}`)], "lettre.docx", { type: docxMime }), { categoryId });
  expect(ok.status).toBe(201);
  const { file } = await ok.json();
  expect(file.kind).toBe("document");
  expect(file.mimeType).toBe(docxMime);

  // Type annoncé vide par le navigateur : l'extension suffit.
  expect((await upload(contribToken, new File([word(`sans-type-${tag}`)], "lettre2.docx", { type: "" }), { categoryId })).status).toBe(201);

  // Un autre fichier Office renommé en .docx, ou du texte simple : refusés.
  const excel = new Uint8Array([0x50, 0x4b, 0x03, 0x04, ...new TextEncoder().encode(`${tag}\0xl/workbook.xml`)]);
  expect((await upload(contribToken, new File([excel], "tableau.docx", { type: docxMime }), { categoryId })).status).toBe(400);
  expect((await upload(contribToken, new File([`texte simple ${tag}`], "faux.docx", { type: docxMime }), { categoryId })).status).toBe(400);
  // L'ancien format .doc doit avoir la signature d'un ancien fichier Office.
  expect((await upload(contribToken, new File([`ancien ${tag}`], "ancien.doc", { type: "application/msword" }), { categoryId })).status).toBe(400);
});

test.skipIf(!live)("autres formats : Excel, PowerPoint, texte, csv acceptés ; ouverture en téléchargement", async () => {
  const zip = (marker: string, label: string) => new Uint8Array([0x50, 0x4b, 0x03, 0x04, ...new TextEncoder().encode(`${label}\0${marker}`)]);
  const xlsx = await upload(contribToken, new File([zip("xl/workbook.xml", `x-${tag}`)], "budget.xlsx", { type: "" }), { categoryId });
  expect(xlsx.status).toBe(201);
  const created = await xlsx.json();
  expect(created.file.kind).toBe("document");
  expect(created.file.mimeType).toBe("application/vnd.openxmlformats-officedocument.spreadsheetml.sheet");

  // Sous Windows, un .csv est souvent annoncé comme du Excel : l'extension décide.
  const csv = await upload(contribToken, new File([`nom;montant\ntest ${tag};10\n`], "liste.csv", { type: "application/vnd.ms-excel" }), { categoryId });
  expect(csv.status).toBe(201);
  expect((await csv.json()).file.mimeType).toBe("text/csv");
  expect((await upload(contribToken, new File([`Notes ${tag}\n`], "notes.txt", { type: "text/plain" }), { categoryId })).status).toBe(201);
  expect((await upload(contribToken, new File([zip("ppt/presentation.xml", `p-${tag}`)], "expose.pptx", { type: "" }), { categoryId })).status).toBe(201);

  // Un tableur ne s'affiche pas dans le navigateur : même sans demander le téléchargement, le lien force le téléchargement.
  const url = await (await api(readerToken, "GET", `/files/${created.file.id}/url`)).json();
  expect(decodeURIComponent(url.url)).toContain("attachment");

  // Refus : fichier Office avec macros, binaire renommé en .txt ou .xlsx.
  expect((await upload(contribToken, new File([zip("xl/workbook.xml\0xl/vbaProject.bin", `m-${tag}`)], "macro.xlsx", { type: "" }), { categoryId })).status).toBe(400);
  expect((await upload(contribToken, new File([new Uint8Array([0x4d, 0x5a, 0, 0, 1, 2, 3])], "faux.txt", { type: "text/plain" }), { categoryId })).status).toBe(400);
  expect((await upload(contribToken, new File([`pas un tableur ${tag}`], "faux.xlsx", { type: "" }), { categoryId })).status).toBe(400);
});
