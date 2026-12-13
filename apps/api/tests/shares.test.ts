import { afterAll, beforeAll, expect, test } from "bun:test";
import { app } from "../src/app";

const bearer = (token: string) => ({ Authorization: `Bearer ${token}` });
const api = (token: string, method: string, path: string, body?: unknown) =>
  app.request(path, { method, headers: { ...bearer(token), "Content-Type": "application/json" }, body: body === undefined ? undefined : JSON.stringify(body) });
const send = (token: string, method: string, path: string, form: FormData) => app.request(path, { method, headers: bearer(token), body: form });
const pdfText = (label: string) => `%PDF-1.4\n% ${label}\n1 0 obj\n<< /Type /Catalog >>\nendobj\ntrailer\n<< /Root 1 0 R >>\n%%EOF\n`;
const pdf = (label: string) => new File([pdfText(label)], "rapport.pdf", { type: "application/pdf" });
// Un « Word » minimal : signature zip + nom de la partie principale (suffisant pour la vérification de contenu).
const docx = () => new File([new Uint8Array([0x50, 0x4b, 0x03, 0x04, ...new TextEncoder().encode("word/document.xml")])], "lettre.docx", { type: "application/vnd.openxmlformats-officedocument.wordprocessingml.document" });
const pub = (path: string, ip: string, headers: Record<string, string> = {}) => app.request(path, { headers: { "x-forwarded-for": ip, ...headers } });

test("partage sans connexion : créer, lire l'état et révoquer demandent un compte (401)", async () => {
  expect((await app.request("/shares/abc", { method: "POST" })).status).toBe(401);
  expect((await app.request("/shares/abc")).status).toBe(401);
  expect((await app.request("/shares/abc", { method: "DELETE" })).status).toBe(401);
});

test("lien public mal formé ou inconnu : 404 générique, avec les en-têtes de protection", async () => {
  const res = await pub("/share/pas-un-jeton", "10.0.0.1");
  expect(res.status).toBe(404);
  expect(res.headers.get("cache-control")).toBe("no-store");
  expect(res.headers.get("referrer-policy")).toBe("no-referrer");
  expect(res.headers.get("x-robots-tag")).toContain("noindex");
  expect((await res.json()).error).toContain("expiré");
  expect((await pub(`/share/${"A".repeat(43)}`, "10.0.0.1")).status).toBe(404);
});

const live = !!process.env.DATABASE_URL && !!process.env.JWT_SECRET && process.env.JWT_SECRET.length >= 32 && !!process.env.S3_ENDPOINT && !!process.env.S3_BUCKET && !!process.env.S3_ACCESS_KEY_ID && !!process.env.S3_SECRET_ACCESS_KEY;
const tag = crypto.randomUUID().slice(0, 8);
const emails = { c1: `test-shr-c1-${tag}@catalogue.test`, c2: `test-shr-c2-${tag}@catalogue.test`, reader: `test-shr-reader-${tag}@catalogue.test`, admin: `test-shr-admin-${tag}@catalogue.test` };
const password = "Mot-de-passe-de-test-1";
const token: Record<string, string> = {};
let cat = "";
let n = 0;
const ip = () => `10.${Math.floor(Math.random() * 200) + 1}.${Math.floor(Math.random() * 250)}.${++n % 250}`;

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
  cat = (await (await api(token.reader, "GET", "/catalog/categories")).json()).categories[0].id;
});

afterAll(async () => {
  if (!live) return;
  const { getDb } = await import("../src/core/db");
  const { getStorage } = await import("../src/core/storage");
  const sql = getDb();
  const users = sql`select id from users where email like ${"test-shr-%-" + tag + "@catalogue.test"}`;
  const rows = await sql`select storage_key, thumb_key from files where uploaded_by in (${users})`;
  for (const r of rows) {
    await getStorage().delete(r.storage_key as string).catch(() => {});
    if (r.thumb_key) await getStorage().delete(r.thumb_key as string).catch(() => {});
  }
  await sql`delete from files where uploaded_by in (${users})`;
  await sql`delete from activity_log where user_id in (${users})`;
  await sql`delete from users where email like ${"test-shr-%-" + tag + "@catalogue.test"}`;
});

const mk = async (file: File, label: string) => {
  const form = new FormData();
  form.append("file", file);
  form.append("title", `${label} ${tag}`);
  form.append("categoryId", cat);
  const res = await send(token.c1, "POST", "/files", form);
  expect(res.status).toBe(201);
  return (await res.json()).file as { id: string };
};
const share = async (who: string, id: string, days?: number) => {
  const res = await api(who, "POST", `/shares/${id}`, days === undefined ? {} : { days });
  return { res, body: (await res.json()) as { token: string; expiresAt: string } };
};

test.skipIf(!live)("créer un lien : le jeton n'est donné qu'une fois, la base n'en garde que l'empreinte, l'état se relit sans jeton", async () => {
  const f = await mk(pdf("a"), "Partage A");
  const { res, body } = await share(token.c1, f.id, 30);
  expect(res.status).toBe(201);
  expect(body.token).toMatch(/^[A-Za-z0-9_-]{43}$/);
  const days = (new Date(body.expiresAt).getTime() - Date.now()) / 86400000;
  expect(days).toBeGreaterThan(29.9);
  expect(days).toBeLessThan(30.1);

  const { getDb } = await import("../src/core/db");
  const rows = await getDb()`select token_hash from share_links where file_id = ${f.id}::uuid`;
  expect(rows[0].token_hash).not.toBe(body.token);
  expect(rows[0].token_hash).toHaveLength(64);

  const state = await (await api(token.c1, "GET", `/shares/${f.id}`)).json();
  expect(state.share.expired).toBe(false);
  expect(state.share.opens).toBe(0);
  expect(JSON.stringify(state)).not.toContain(body.token);
});

test.skipIf(!live)("durée par défaut 7 jours ; durée hors liste refusée", async () => {
  const f = await mk(pdf("b"), "Partage B");
  const { body } = await share(token.c1, f.id);
  const days = (new Date(body.expiresAt).getTime() - Date.now()) / 86400000;
  expect(days).toBeGreaterThan(6.9);
  expect(days).toBeLessThan(7.1);
  expect((await api(token.c1, "POST", `/shares/${f.id}`, { days: 5 })).status).toBe(400);
  expect((await api(token.c1, "POST", `/shares/${f.id}`, { days: "abc" })).status).toBe(400);
});

test.skipIf(!live)("droits : lecteur 403, autre contributeur 403, administrateur et propriétaire acceptés ; fichier inconnu 404", async () => {
  const f = await mk(pdf("c"), "Partage C");
  expect((await api(token.reader, "POST", `/shares/${f.id}`, {})).status).toBe(403);
  expect((await api(token.reader, "GET", `/shares/${f.id}`)).status).toBe(403);
  expect((await api(token.c2, "POST", `/shares/${f.id}`, {})).status).toBe(403);
  expect((await api(token.c2, "GET", `/shares/${f.id}`)).status).toBe(403);
  expect((await api(token.c2, "DELETE", `/shares/${f.id}`)).status).toBe(403);
  expect((await api(token.admin, "POST", `/shares/${f.id}`, {})).status).toBe(201);
  expect((await api(token.c1, "POST", `/shares/${f.id}`, {})).status).toBe(201);
  expect((await api(token.c1, "POST", `/shares/00000000-0000-4000-8000-000000000000`, {})).status).toBe(404);
  expect((await api(token.c1, "POST", `/shares/pas-un-id`, {})).status).toBe(404);
});

test.skipIf(!live)("ouverture publique : infos du fichier, compteur d'ouvertures, contenu PDF lisible, journal", async () => {
  const f = await mk(pdf("d"), "Partage D");
  const { body } = await share(token.c1, f.id);
  const addr = ip();

  const meta = await pub(`/share/${body.token}`, addr);
  expect(meta.status).toBe(200);
  const info = await meta.json();
  expect(info.title).toBe(`Partage D ${tag}`);
  expect(info.kind).toBe("document");
  expect(info.mimeType).toBe("application/pdf");
  expect(info.viewable).toBe(true);
  expect(info.storageKey).toBeUndefined();

  const content = await pub(`/share/${body.token}/content`, addr);
  expect(content.status).toBe(200);
  expect(content.headers.get("content-type")).toBe("application/pdf");
  expect(content.headers.get("accept-ranges")).toBe("bytes");
  expect(content.headers.get("content-disposition")).toContain("inline");
  expect(await content.text()).toBe(pdfText(`d`));

  await pub(`/share/${body.token}`, addr);
  const state = await (await api(token.c1, "GET", `/shares/${f.id}`)).json();
  expect(state.share.opens).toBe(2);
  expect(state.share.lastOpenedAt).not.toBeNull();

  const { getDb } = await import("../src/core/db");
  const log = await getDb()`select action, user_id from activity_log where file_id = ${f.id}::uuid and action in ('share_create', 'share_open') order by created_at`;
  expect(log.map((r: { action: string }) => r.action)).toEqual(["share_create", "share_open", "share_open"]);
  expect(log[1].user_id).toBeNull();
});

test.skipIf(!live)("plages d'octets : 206 avec Content-Range, fin ouverte, derniers octets, plage hors fichier 416", async () => {
  const f = await mk(pdf("e"), "Partage E");
  const { body } = await share(token.c1, f.id);
  const full = pdfText("e");
  const size = new TextEncoder().encode(full).length;
  const addr = ip();

  const a = await pub(`/share/${body.token}/content`, addr, { Range: "bytes=0-9" });
  expect(a.status).toBe(206);
  expect(a.headers.get("content-range")).toBe(`bytes 0-9/${size}`);
  expect(a.headers.get("content-length")).toBe("10");
  expect(await a.text()).toBe(full.slice(0, 10));

  const b = await pub(`/share/${body.token}/content`, addr, { Range: "bytes=10-" });
  expect(b.status).toBe(206);
  expect(await b.text()).toBe(full.slice(10));

  const c = await pub(`/share/${body.token}/content`, addr, { Range: "bytes=-8" });
  expect(c.status).toBe(206);
  expect(await c.text()).toBe(full.slice(-8));

  const d = await pub(`/share/${body.token}/content`, addr, { Range: `bytes=${size + 5}-` });
  expect(d.status).toBe(416);
  expect(d.headers.get("content-range")).toBe(`bytes */${size}`);
  expect((await pub(`/share/${body.token}/content`, addr, { Range: "octets=1-2" })).status).toBe(416);
});

test.skipIf(!live)("Word : pas de lecture dans la page, mais téléchargement possible (pièce jointe) et journalisé", async () => {
  const f = await mk(docx(), "Partage Word");
  const { body } = await share(token.c1, f.id);
  const addr = ip();

  const info = await (await pub(`/share/${body.token}`, addr)).json();
  expect(info.viewable).toBe(false);
  expect(info.originalName).toBe("lettre.docx");
  expect((await pub(`/share/${body.token}/content`, addr)).status).toBe(400);

  const dl = await pub(`/share/${body.token}/download`, addr);
  expect(dl.status).toBe(200);
  expect(dl.headers.get("content-disposition")).toContain("attachment");
  expect(dl.headers.get("content-disposition")).toContain("lettre.docx");
  expect((await dl.arrayBuffer()).byteLength).toBe(docx().size);

  const { getDb } = await import("../src/core/db");
  const log = await getDb()`select user_id from activity_log where file_id = ${f.id}::uuid and action = 'share_download'`;
  expect(log).toHaveLength(1);
  expect(log[0].user_id).toBeNull();
});

test.skipIf(!live)("un PDF partagé peut aussi se télécharger", async () => {
  const f = await mk(pdf("g"), "Partage G");
  const { body } = await share(token.c1, f.id);
  const dl = await pub(`/share/${body.token}/download`, ip());
  expect(dl.status).toBe(200);
  expect(dl.headers.get("content-disposition")).toContain("attachment");
  expect(await dl.text()).toBe(pdfText("g"));
});

test.skipIf(!live)("révoquer : l'adresse cesse de marcher tout de suite, l'état disparaît, une deuxième révocation donne 404", async () => {
  const f = await mk(pdf("h"), "Partage H");
  const { body } = await share(token.c1, f.id);
  const addr = ip();
  expect((await pub(`/share/${body.token}`, addr)).status).toBe(200);

  expect((await api(token.c1, "DELETE", `/shares/${f.id}`)).status).toBe(200);
  expect((await pub(`/share/${body.token}`, addr)).status).toBe(404);
  expect((await pub(`/share/${body.token}/content`, addr)).status).toBe(404);
  expect((await pub(`/share/${body.token}/download`, addr)).status).toBe(404);
  expect((await (await api(token.c1, "GET", `/shares/${f.id}`)).json()).share).toBeNull();
  expect((await api(token.c1, "DELETE", `/shares/${f.id}`)).status).toBe(404);

  const { getDb } = await import("../src/core/db");
  const log = await getDb()`select action from activity_log where file_id = ${f.id}::uuid and action = 'share_revoke'`;
  expect(log).toHaveLength(1);
});

test.skipIf(!live)("créer un nouveau lien remplace l'ancien (un seul lien par fichier) et remet les compteurs à zéro", async () => {
  const f = await mk(pdf("i"), "Partage I");
  const first = (await share(token.c1, f.id)).body;
  const addr = ip();
  await pub(`/share/${first.token}`, addr);
  const second = (await share(token.c1, f.id)).body;
  expect(second.token).not.toBe(first.token);
  expect((await pub(`/share/${first.token}`, addr)).status).toBe(404);
  expect((await pub(`/share/${second.token}`, addr)).status).toBe(200);
  const state = await (await api(token.c1, "GET", `/shares/${f.id}`)).json();
  expect(state.share.opens).toBe(1);

  // Après une révocation, un nouveau lien est de nouveau possible.
  await api(token.c1, "DELETE", `/shares/${f.id}`);
  const third = (await share(token.c1, f.id)).body;
  expect((await pub(`/share/${third.token}`, addr)).status).toBe(200);
});

test.skipIf(!live)("lien expiré : 404 en public, l'état du propriétaire le signale expiré", async () => {
  const f = await mk(pdf("j"), "Partage J");
  const { body } = await share(token.c1, f.id);
  const { getDb } = await import("../src/core/db");
  await getDb()`update share_links set expires_at = now() - interval '1 minute' where file_id = ${f.id}::uuid`;
  const addr = ip();
  expect((await pub(`/share/${body.token}`, addr)).status).toBe(404);
  expect((await pub(`/share/${body.token}/download`, addr)).status).toBe(404);
  const state = await (await api(token.c1, "GET", `/shares/${f.id}`)).json();
  expect(state.share.expired).toBe(true);
});

test.skipIf(!live)("jeton modifié d'un seul caractère : refusé", async () => {
  const f = await mk(pdf("k"), "Partage K");
  const { body } = await share(token.c1, f.id);
  const bad = body.token.slice(0, 42) + (body.token.endsWith("A") ? "B" : "A");
  expect((await pub(`/share/${bad}`, ip())).status).toBe(404);
});

test.skipIf(!live)("fichier mis à la corbeille : le lien ne marche plus ; restauré, il remarche", async () => {
  const f = await mk(pdf("l"), "Partage L");
  const { body } = await share(token.c1, f.id);
  const addr = ip();
  expect((await api(token.c1, "DELETE", `/files/${f.id}`)).status).toBe(200);
  expect((await pub(`/share/${body.token}`, addr)).status).toBe(404);
  expect((await api(token.c1, "POST", `/shares/${f.id}`, {})).status).toBe(404);
  expect((await api(token.c1, "POST", `/trash/${f.id}/restore`)).status).toBe(200);
  expect((await pub(`/share/${body.token}`, addr)).status).toBe(200);
});

test.skipIf(!live)("suppression définitive du fichier : le lien disparaît avec lui", async () => {
  const f = await mk(pdf("m"), "Partage M");
  const { body } = await share(token.c1, f.id);
  await api(token.c1, "DELETE", `/files/${f.id}`);
  expect((await api(token.c1, "DELETE", `/trash/${f.id}`)).status).toBe(200);
  const { getDb } = await import("../src/core/db");
  expect(await getDb()`select 1 from share_links where file_id = ${f.id}::uuid`).toHaveLength(0);
  expect((await pub(`/share/${body.token}`, ip())).status).toBe(404);
});

test.skipIf(!live)("trop d'essais ratés depuis la même adresse : 429, même avec un bon lien ; une autre adresse n'est pas touchée", async () => {
  const f = await mk(pdf("n"), "Partage N");
  const { body } = await share(token.c1, f.id);
  const bad = `10.250.${Math.floor(Math.random() * 250)}.${Math.floor(Math.random() * 250)}`;
  for (let i = 0; i < 20; i++) expect((await pub(`/share/${"B".repeat(43)}`, bad)).status).toBe(404);
  expect((await pub(`/share/${"B".repeat(43)}`, bad)).status).toBe(429);
  expect((await pub(`/share/${body.token}`, bad)).status).toBe(429);
  expect((await pub(`/share/${body.token}`, ip())).status).toBe(200);
});
