import { afterAll, beforeAll, expect, test } from "bun:test";
import { app } from "../src/app";

const bearer = (token: string) => ({ Authorization: `Bearer ${token}` });
const api = async (token: string, method: string, path: string, body?: unknown) =>
  app.request(path, { method, headers: { ...bearer(token), "Content-Type": "application/json" }, body: body === undefined ? undefined : JSON.stringify(body) });
const upload = (token: string, file: File, fields: Record<string, string>) => {
  const form = new FormData();
  form.append("file", file);
  for (const [k, v] of Object.entries(fields)) form.append(k, v);
  return app.request("/files", { method: "POST", headers: bearer(token), body: form });
};
const pdf = (label: string, name = "doc.pdf") => new File([`%PDF-1.4\n% ${label}\n1 0 obj\n<< /Type /Catalog >>\nendobj\ntrailer\n<< /Root 1 0 R >>\n%%EOF\n`], name, { type: "application/pdf" });
const audio = (label: string) => new File([`ID3 ${label}`], "son.mp3", { type: "audio/mpeg" });
const photo = (label: string) => new File([new Uint8Array([0x89, 0x50, 0x4e, 0x47, ...new TextEncoder().encode(label)])], "photo.png", { type: "image/png" });

test("GET /files sans connexion répond 401", async () => {
  expect((await app.request("/files")).status).toBe(401);
  expect((await app.request("/files/stats")).status).toBe(401);
});

const live = !!process.env.DATABASE_URL && !!process.env.JWT_SECRET && process.env.JWT_SECRET.length >= 32 && !!process.env.S3_ENDPOINT && !!process.env.S3_BUCKET && !!process.env.S3_ACCESS_KEY_ID && !!process.env.S3_SECRET_ACCESS_KEY;
const tag = crypto.randomUUID().slice(0, 8);
const contribEmail = `test-lib-contrib-${tag}@catalogue.test`;
const readerEmail = `test-lib-reader-${tag}@catalogue.test`;
const password = "Mot-de-passe-de-test-1";
let contribToken = "";
let readerToken = "";
let cat1 = "";
let cat2 = "";
let folderA = "";
let folderSub = "";
let theme = { id: "", name: "" };
let event = { id: "", name: "" };
const ids: Record<string, string> = {};

async function login(email: string): Promise<string> {
  const res = await app.request("/auth/login", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ email, password }) });
  return (await res.json()).token;
}

// Les fichiers de ce test portent tous le marqueur `tag` dans leur titre : `q=tag` les isole du reste de la base.
const search = async (params: Record<string, string>) => {
  const qs = new URLSearchParams({ q: tag, ...params });
  const res = await api(readerToken, "GET", `/files?${qs}`);
  expect(res.status).toBe(200);
  return (await res.json()) as { files: { id: string; title: string }[]; total: number; counts: { all: number; document: number; audio: number; image: number } };
};
const titles = (r: { files: { title: string }[] }) => r.files.map((f) => f.title);

beforeAll(async () => {
  if (!live) return;
  const { getDb } = await import("../src/core/db");
  const hash = await Bun.password.hash(password);
  await getDb()`insert into users (email, name, password_hash, role) values (${contribEmail}, 'Contributeur test', ${hash}, 'contributor'), (${readerEmail}, 'Lecteur test', ${hash}, 'reader')`;
  contribToken = await login(contribEmail);
  readerToken = await login(readerEmail);

  const cats = (await (await api(readerToken, "GET", "/catalog/categories")).json()).categories;
  cat1 = cats[0].id;
  cat2 = cats[1].id;
  folderA = (await (await api(contribToken, "POST", "/folders", { name: `Dossier A ${tag}` })).json()).folder.id;
  folderSub = (await (await api(contribToken, "POST", "/folders", { name: `Sous ${tag}`, parentId: folderA })).json()).folder.id;
  theme = (await (await api(contribToken, "POST", "/catalog/themes", { name: `Prière ${tag}` })).json()).theme;
  event = (await (await api(contribToken, "POST", "/catalog/events", { name: `Retraite ${tag}`, eventDate: "2026-01-09" })).json()).event;

  const add = async (key: string, file: File, fields: Record<string, string>) => {
    const res = await upload(contribToken, file, fields);
    expect(res.status).toBe(201);
    ids[key] = (await res.json()).file.id;
  };
  await add("rapport", pdf(`r-${tag}`), { title: `Rapport annuel ${tag}`, categoryId: cat1, folderId: folderA, themeIds: JSON.stringify([theme.id]), eventId: event.id, docDate: "2026-01-10" });
  await add("compte", pdf(`c-${tag}`), { title: `Compte rendu ${tag}`, categoryId: cat2, docDate: "2026-03-05" });
  await add("predication", audio(`p-${tag}`), { title: `Prédication du dimanche ${tag}`, categoryId: cat2, folderId: folderSub, docDate: "2025-12-20" });
  await add("photo", photo(`ph-${tag}`), { title: `Zèbre photo ${tag}`, categoryId: cat1 });
});

afterAll(async () => {
  if (!live) return;
  const { getDb } = await import("../src/core/db");
  const { getStorage } = await import("../src/core/storage");
  const sql = getDb();
  const users = sql`select id from users where email in (${contribEmail}, ${readerEmail})`;
  const rows = await sql`select storage_key from files where uploaded_by in (${users})`;
  for (const r of rows) await getStorage().delete(r.storage_key as string).catch(() => {});
  await sql`delete from files where uploaded_by in (${users})`;
  await sql`delete from activity_log where user_id in (${users})`;
  await sql`delete from folders where name like ${"%" + tag} and parent_id is null`;
  await sql`delete from themes where name like ${"%" + tag}`;
  await sql`delete from events where name like ${"%" + tag}`;
  await sql`delete from users where email in (${contribEmail}, ${readerEmail})`;
});

test.skipIf(!live)("le fichier ajouté renvoie son dossier, sa catégorie, son thème et son événement", async () => {
  const r = await search({});
  expect(r.total).toBe(4);
  const rapport = (await api(readerToken, "GET", `/files?q=${encodeURIComponent(`Rapport annuel ${tag}`)}`).then((x) => x.json())).files[0];
  expect(rapport.folder).toEqual({ id: folderA, name: `Dossier A ${tag}` });
  expect(rapport.category.id).toBe(cat1);
  expect(rapport.themes[0].id).toBe(theme.id);
  expect(rapport.event.id).toBe(event.id);
});

test.skipIf(!live)("filtres par type, catégorie, événement et thème", async () => {
  expect(titles(await search({ kind: "audio" }))).toEqual([`Prédication du dimanche ${tag}`]);
  expect((await search({ kind: "document" })).total).toBe(2);
  expect((await search({ kind: "image" })).total).toBe(1);
  expect((await search({ categoryId: cat1 })).total).toBe(2);
  expect((await search({ categoryId: cat1, kind: "document" })).total).toBe(1);
  expect(titles(await search({ eventId: event.id }))).toEqual([`Rapport annuel ${tag}`]);
  expect(titles(await search({ themeId: theme.id }))).toEqual([`Rapport annuel ${tag}`]);
});

test.skipIf(!live)("dossiers : un dossier montre aussi les fichiers de ses sous-dossiers, « root » ceux sans dossier", async () => {
  expect(titles(await search({ folder: folderA })).sort()).toEqual([`Prédication du dimanche ${tag}`, `Rapport annuel ${tag}`]);
  expect(titles(await search({ folder: folderSub }))).toEqual([`Prédication du dimanche ${tag}`]);
  expect((await search({ folder: "root" })).total).toBe(2);
  // Le nombre de fichiers sans dossier est aussi donné avec la liste des dossiers.
  const list = await (await api(readerToken, "GET", "/folders")).json();
  expect(list.unfiled).toBeGreaterThanOrEqual(2);
});

test.skipIf(!live)("compteurs par type : ils suivent les critères, sauf le type lui-même", async () => {
  const all = await search({});
  expect(all.counts).toEqual({ all: 4, document: 2, audio: 1, image: 1 });
  // Choisir un type ne change pas les compteurs des onglets.
  const audio = await search({ kind: "audio" });
  expect(audio.total).toBe(1);
  expect(audio.counts.all).toBe(4);
  // Un autre critère les change.
  const inFolder = await search({ folder: folderA });
  expect(inFolder.counts).toEqual({ all: 2, document: 1, audio: 1, image: 0 });
});

test.skipIf(!live)("recherche par nom : sans accents, majuscules ignorées, thème et événement compris", async () => {
  expect(titles(await api(readerToken, "GET", `/files?q=${encodeURIComponent(`PREDICATION ${tag}`)}`).then((x) => x.json()))).toEqual([`Prédication du dimanche ${tag}`]);
  expect(titles(await api(readerToken, "GET", `/files?q=${encodeURIComponent(`zebre photo ${tag}`)}`).then((x) => x.json()))).toEqual([`Zèbre photo ${tag}`]);
  // Le mot cherché n'est que dans le nom du thème, puis dans celui de l'événement.
  expect(titles(await api(readerToken, "GET", `/files?q=${encodeURIComponent(`priere ${tag}`)}`).then((x) => x.json()))).toEqual([`Rapport annuel ${tag}`]);
  expect(titles(await api(readerToken, "GET", `/files?q=${encodeURIComponent(`retraite ${tag}`)}`).then((x) => x.json()))).toEqual([`Rapport annuel ${tag}`]);
  // Les caractères spéciaux de SQL sont traités comme du texte.
  expect((await api(readerToken, "GET", `/files?q=${encodeURIComponent("100%_")}`).then((x) => x.json())).total).toBe(0);
});

test.skipIf(!live)("période et tris", async () => {
  expect((await search({ from: "2026-01-01", to: "2026-02-28" })).total).toBe(1);
  // Un fichier sans date de document compte à sa date d'ajout (ici : aujourd'hui).
  expect(titles(await search({ from: "2026-01-01" })).sort()).toEqual([`Compte rendu ${tag}`, `Rapport annuel ${tag}`, `Zèbre photo ${tag}`]);
  expect((await search({ to: "2025-12-31" })).total).toBe(1);

  expect(titles(await search({ sort: "title" }))).toEqual([`Compte rendu ${tag}`, `Prédication du dimanche ${tag}`, `Rapport annuel ${tag}`, `Zèbre photo ${tag}`]);
  const byDate = titles(await search({ sort: "date" }));
  expect(byDate).toEqual([`Zèbre photo ${tag}`, `Compte rendu ${tag}`, `Rapport annuel ${tag}`, `Prédication du dimanche ${tag}`]);
});

test.skipIf(!live)("pagination : total constant, pages sans recouvrement", async () => {
  const p1 = await search({ sort: "title", limit: "3", offset: "0" });
  const p2 = await search({ sort: "title", limit: "3", offset: "3" });
  expect(p1.total).toBe(4);
  expect(p2.total).toBe(4);
  expect(p1.files.length).toBe(3);
  expect(p2.files.length).toBe(1);
  expect(new Set([...p1.files, ...p2.files].map((f) => f.id)).size).toBe(4);
  expect((await search({ limit: "3", offset: "40" })).files).toEqual([]);
});

test.skipIf(!live)("filtres incorrects refusés", async () => {
  for (const qs of ["kind=video", "categoryId=nimporte", "folder=nimporte", "eventId=1", "themeId=1", "from=2026-02-31", "to=demain", "sort=hasard"]) {
    expect((await api(readerToken, "GET", `/files?${qs}`)).status).toBe(400);
  }
});

test.skipIf(!live)("dossier inconnu à l'ajout refusé, et rien n'est enregistré", async () => {
  const res = await upload(contribToken, pdf(`dos-${tag}`), { title: `Dossier faux ${tag}`, categoryId: cat1, folderId: "00000000-0000-4000-8000-000000000000" });
  expect(res.status).toBe(400);
  expect((await search({ q: `Dossier faux ${tag}` })).total).toBe(0);
});

test.skipIf(!live)("thème et événement lisibles par identifiant", async () => {
  expect((await (await api(readerToken, "GET", `/catalog/themes/${theme.id}`)).json()).theme.name).toBe(theme.name);
  expect((await (await api(readerToken, "GET", `/catalog/events/${event.id}`)).json()).event.eventDate).toBe("2026-01-09");
  expect((await api(readerToken, "GET", "/catalog/themes/nimporte")).status).toBe(404);
  expect((await api(readerToken, "GET", "/catalog/events/00000000-0000-4000-8000-000000000000")).status).toBe(404);
});

test.skipIf(!live)("statistiques de l'accueil : totaux par type, 30 jours, consultations (l'ouverture compte, le téléchargement non)", async () => {
  const before = await (await api(readerToken, "GET", "/files/stats")).json();
  expect(before.days.length).toBe(30);
  expect(before.consultations.length).toBe(30);
  for (const kind of ["document", "audio", "image"]) {
    expect(before.kinds[kind].days.length).toBe(30);
    expect(before.kinds[kind].total).toBeGreaterThanOrEqual(before.kinds[kind].thisMonth);
  }
  expect(before.kinds.document.total).toBeGreaterThanOrEqual(2);
  expect(before.kinds.document.days[29]).toBeGreaterThanOrEqual(2); // ajoutés aujourd'hui

  expect((await api(readerToken, "GET", `/files/${ids.rapport}/url`)).status).toBe(200);
  expect((await api(readerToken, "GET", `/files/${ids.rapport}/url`)).status).toBe(200);
  expect((await api(readerToken, "GET", `/files/${ids.rapport}/url?download=1`)).status).toBe(200);
  const after = await (await api(readerToken, "GET", "/files/stats")).json();
  expect(after.consultations[29] - before.consultations[29]).toBe(2);

  expect(after.events.some((e: { id: string; count: number }) => e.id === event.id && e.count === 1)).toBe(true);
});
