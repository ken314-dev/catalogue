import { afterAll, beforeAll, expect, test } from "bun:test";
import { app } from "../src/app";

const bearer = (token: string) => ({ Authorization: `Bearer ${token}` });
const api = (token: string, method: string, path: string, body?: unknown) =>
  app.request(path, { method, headers: { ...bearer(token), "Content-Type": "application/json" }, body: body === undefined ? undefined : JSON.stringify(body) });
const upload = (token: string, file: File, fields: Record<string, string>) => {
  const form = new FormData();
  form.append("file", file);
  for (const [k, v] of Object.entries(fields)) form.append(k, v);
  return app.request("/files", { method: "POST", headers: bearer(token), body: form });
};
const pdfText = (label: string) => `%PDF-1.4\n% ${label}\n1 0 obj\n<< /Type /Catalog >>\nendobj\ntrailer\n<< /Root 1 0 R >>\n%%EOF\n`;
const pdf = (label: string) => new File([pdfText(label)], "rapport.pdf", { type: "application/pdf" });
// Un faux .docx : l'en-tête zip puis le nom du fichier principal suffisent à passer la vérification du contenu.
const docx = (label: string) =>
  new File([new Uint8Array([0x50, 0x4b, 0x03, 0x04, ...new TextEncoder().encode(`${label}\0word/document.xml`)])], "lettre.docx", {
    type: "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
  });

test("les routes d'aperçu sans connexion répondent 401", async () => {
  expect((await app.request("/files/abc")).status).toBe(401);
  expect((await app.request("/files/abc/content")).status).toBe(401);
});

const live = !!process.env.DATABASE_URL && !!process.env.JWT_SECRET && process.env.JWT_SECRET.length >= 32 && !!process.env.S3_ENDPOINT && !!process.env.S3_BUCKET && !!process.env.S3_ACCESS_KEY_ID && !!process.env.S3_SECRET_ACCESS_KEY;
const tag = crypto.randomUUID().slice(0, 8);
const emails = { c1: `test-prev-c1-${tag}@catalogue.test`, c2: `test-prev-c2-${tag}@catalogue.test`, reader: `test-prev-reader-${tag}@catalogue.test`, admin: `test-prev-admin-${tag}@catalogue.test` };
const password = "Mot-de-passe-de-test-1";
const token: Record<string, string> = {};
let cat1 = "";
let cat2 = "";
let theme1: { id: string };
let theme2: { id: string };
let event: { id: string };

async function login(email: string): Promise<string> {
  const res = await app.request("/auth/login", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ email, password }) });
  return (await res.json()).token;
}

beforeAll(async () => {
  if (!live) return;
  const { getDb } = await import("../src/core/db");
  const hash = await Bun.password.hash(password);
  await getDb()`insert into users (email, name, password_hash, role) values
    (${emails.c1}, 'Contributeur un', ${hash}, 'contributor'), (${emails.c2}, 'Contributeur deux', ${hash}, 'contributor'),
    (${emails.reader}, 'Lecteur test', ${hash}, 'reader'), (${emails.admin}, 'Admin test', ${hash}, 'admin')`;
  for (const [key, email] of Object.entries(emails)) token[key] = await login(email);
  const cats = (await (await api(token.reader, "GET", "/catalog/categories")).json()).categories;
  cat1 = cats[0].id;
  cat2 = cats[1].id;
  theme1 = (await (await api(token.c1, "POST", "/catalog/themes", { name: `Finances ${tag}` })).json()).theme;
  theme2 = (await (await api(token.c1, "POST", "/catalog/themes", { name: `Gouvernance ${tag}` })).json()).theme;
  event = (await (await api(token.c1, "POST", "/catalog/events", { name: `Assemblée ${tag}`, eventDate: "2026-03-15" })).json()).event;
});

afterAll(async () => {
  if (!live) return;
  const { getDb } = await import("../src/core/db");
  const { getStorage } = await import("../src/core/storage");
  const sql = getDb();
  const users = sql`select id from users where email like ${"test-prev-%-" + tag + "@catalogue.test"}`;
  const rows = await sql`select storage_key from files where uploaded_by in (${users})`;
  for (const r of rows) await getStorage().delete(r.storage_key as string).catch(() => {});
  await sql`delete from files where uploaded_by in (${users})`;
  await sql`delete from activity_log where user_id in (${users})`;
  await sql`delete from themes where name like ${"%" + tag}`;
  await sql`delete from events where name like ${"%" + tag}`;
  await sql`delete from users where email like ${"test-prev-%-" + tag + "@catalogue.test"}`;
});

const mk = async (label: string, fields: Record<string, string> = {}) => {
  const res = await upload(token.c1, pdf(`${label}-${tag}`), { title: `${label} ${tag}`, categoryId: cat1, ...fields });
  expect(res.status).toBe(201);
  return (await res.json()).file as { id: string };
};

test.skipIf(!live)("la fiche d'un fichier donne tout, y compris qui l'a ajouté", async () => {
  const f = await mk("Fiche", { description: "Une description", themeIds: JSON.stringify([theme1.id]), eventId: event.id, docDate: "2026-03-15" });
  const res = await api(token.reader, "GET", `/files/${f.id}`);
  expect(res.status).toBe(200);
  const file = (await res.json()).file;
  expect(file.title).toBe(`Fiche ${tag}`);
  expect(file.description).toBe("Une description");
  expect(file.uploadedByName).toBe("Contributeur un");
  expect(file.docDate).toBe("2026-03-15");
  expect(file.event.name).toBe(`Assemblée ${tag}`);
  expect(file.themes.map((t: { id: string }) => t.id)).toEqual([theme1.id]);
  expect(file.mimeType).toBe("application/pdf");
  expect((await api(token.reader, "GET", "/files/00000000-0000-4000-8000-000000000000")).status).toBe(404);
  expect((await api(token.reader, "GET", "/files/pas-un-uuid")).status).toBe(404);
});

test.skipIf(!live)("une fiche mise à la corbeille n'est plus accessible", async () => {
  const f = await mk("Corbeille fiche");
  await api(token.c1, "DELETE", `/files/${f.id}`);
  expect((await api(token.reader, "GET", `/files/${f.id}`)).status).toBe(404);
  expect((await api(token.reader, "GET", `/files/${f.id}/content`)).status).toBe(404);
});

test.skipIf(!live)("le contenu d'un PDF est relayé tel quel et compté comme une consultation", async () => {
  const f = await mk("Contenu");
  const res = await api(token.reader, "GET", `/files/${f.id}/content`);
  expect(res.status).toBe(200);
  expect(res.headers.get("content-type")).toBe("application/pdf");
  expect(res.headers.get("content-disposition")).toContain("inline");
  expect(await res.text()).toBe(pdfText(`Contenu-${tag}`));
  const { getDb } = await import("../src/core/db");
  const n = (await getDb()`select count(*)::int as n from activity_log where file_id = ${f.id}::uuid and action = 'open'`)[0].n;
  expect(n).toBe(1);
});

test.skipIf(!live)("un fichier qui ne s'affiche pas dans le navigateur n'est pas relayé", async () => {
  const res = await upload(token.c1, docx(`word-${tag}`), { title: `Lettre ${tag}`, categoryId: cat1 });
  expect(res.status).toBe(201);
  const id = (await res.json()).file.id;
  const out = await api(token.reader, "GET", `/files/${id}/content`);
  expect(out.status).toBe(400);
});

test.skipIf(!live)("modifier la fiche : description, catégorie, événement, thèmes, date; les champs absents ne bougent pas", async () => {
  const f = await mk("Modif", { themeIds: JSON.stringify([theme1.id]), docDate: "2026-01-01" });

  const res = await api(token.c1, "PATCH", `/files/${f.id}`, { description: "  Nouvelle description  ", categoryId: cat2, eventId: event.id, themeIds: [theme2.id], docDate: "2026-03-15" });
  expect(res.status).toBe(200);
  const file = (await res.json()).file;
  expect(file.description).toBe("Nouvelle description");
  expect(file.category.id).toBe(cat2);
  expect(file.event.id).toBe(event.id);
  expect(file.themes.map((t: { id: string }) => t.id)).toEqual([theme2.id]); // remplacés, pas ajoutés
  expect(file.docDate).toBe("2026-03-15");
  expect(file.title).toBe(`Modif ${tag}`); // inchangé

  // Vider : description, événement, thèmes, date (null / liste vide).
  const cleared = (await (await api(token.c1, "PATCH", `/files/${f.id}`, { description: null, eventId: null, themeIds: [], docDate: null })).json()).file;
  expect(cleared.description).toBeNull();
  expect(cleared.event).toBeNull();
  expect(cleared.themes).toEqual([]);
  expect(cleared.docDate).toBeNull();
  expect(cleared.category.id).toBe(cat2);
});

test.skipIf(!live)("modifier la fiche : valeurs invalides refusées, rien n'est modifié", async () => {
  const f = await mk("Invalide", { docDate: "2026-02-02" });
  const bad = async (patch: unknown) => (await api(token.c1, "PATCH", `/files/${f.id}`, patch)).status;
  expect(await bad({})).toBe(400);
  expect(await bad({ nimporte: "x" })).toBe(400);
  expect(await bad({ categoryId: "00000000-0000-4000-8000-000000000000" })).toBe(400);
  expect(await bad({ categoryId: "" })).toBe(400);
  expect(await bad({ eventId: "00000000-0000-4000-8000-000000000000" })).toBe(400);
  expect(await bad({ themeIds: ["00000000-0000-4000-8000-000000000000"] })).toBe(400);
  expect(await bad({ themeIds: "pas une liste" })).toBe(400);
  expect(await bad({ themeIds: Array.from({ length: 11 }, () => crypto.randomUUID()) })).toBe(400);
  expect(await bad({ docDate: "2026-02-31" })).toBe(400);
  expect(await bad({ docDate: "demain" })).toBe(400);
  expect(await bad({ description: "x".repeat(2001) })).toBe(400);
  expect(await bad({ description: 42 })).toBe(400);
  // Une valeur invalide combinée à une valide : rien n'est appliqué.
  expect(await bad({ description: "ne doit pas passer", docDate: "n'importe quoi" })).toBe(400);
  const file = (await (await api(token.reader, "GET", `/files/${f.id}`)).json()).file;
  expect(file.description).toBeNull();
  expect(file.docDate).toBe("2026-02-02");
});

test.skipIf(!live)("modifier la fiche : le contributeur ne touche qu'à ses fichiers, le lecteur à rien, l'admin à tout", async () => {
  const f = await mk("Droits");
  expect((await api(token.c2, "PATCH", `/files/${f.id}`, { description: "piraté" })).status).toBe(403);
  expect((await api(token.reader, "PATCH", `/files/${f.id}`, { description: "piraté" })).status).toBe(403);
  expect((await api(token.admin, "PATCH", `/files/${f.id}`, { description: "par l'admin" })).status).toBe(200);
  expect((await api(token.c1, "PATCH", `/files/00000000-0000-4000-8000-000000000000`, { description: "x" })).status).toBe(404);
});

test.skipIf(!live)("le journal garde la trace des modifications de fiche", async () => {
  const { getDb } = await import("../src/core/db");
  const rows = (await getDb()`select distinct action from activity_log where user_id in (select id from users where email = ${emails.c1})`) as { action: string }[];
  expect(rows.map((r) => r.action)).toContain("file_edit");
});
