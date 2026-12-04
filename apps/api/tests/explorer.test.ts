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
const pdf = (label: string) => new File([`%PDF-1.4\n% ${label}\n1 0 obj\n<< /Type /Catalog >>\nendobj\ntrailer\n<< /Root 1 0 R >>\n%%EOF\n`], "doc.pdf", { type: "application/pdf" });

test("les routes de l'explorateur sans connexion répondent 401", async () => {
  expect((await app.request("/folders/abc", { method: "PATCH" })).status).toBe(401);
  expect((await app.request("/folders/abc", { method: "DELETE" })).status).toBe(401);
  expect((await app.request("/files/abc", { method: "PATCH" })).status).toBe(401);
  expect((await app.request("/files/abc", { method: "DELETE" })).status).toBe(401);
  expect((await app.request("/files/bulk", { method: "POST" })).status).toBe(401);
  expect((await app.request("/trash")).status).toBe(401);
});

const live = !!process.env.DATABASE_URL && !!process.env.JWT_SECRET && process.env.JWT_SECRET.length >= 32 && !!process.env.S3_ENDPOINT && !!process.env.S3_BUCKET && !!process.env.S3_ACCESS_KEY_ID && !!process.env.S3_SECRET_ACCESS_KEY;
const tag = crypto.randomUUID().slice(0, 8);
const emails = { admin: `test-exp-admin-${tag}@catalogue.test`, c1: `test-exp-c1-${tag}@catalogue.test`, c2: `test-exp-c2-${tag}@catalogue.test`, reader: `test-exp-reader-${tag}@catalogue.test` };
const password = "Mot-de-passe-de-test-1";
const token: Record<string, string> = {};
let categoryId = "";

async function login(email: string): Promise<string> {
  const res = await app.request("/auth/login", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ email, password }) });
  return (await res.json()).token;
}
const mkFolder = async (name: string, parentId: string | null = null) => (await (await api(token.c1, "POST", "/folders", { name: `${name} ${tag}`, parentId })).json()).folder as { id: string; name: string; parentId: string | null };
const mkFile = async (label: string, folderId: string | null = null, owner = token.c1) => {
  const fields: Record<string, string> = { title: `${label} ${tag}`, categoryId };
  if (folderId) fields.folderId = folderId;
  const res = await upload(owner, pdf(`${label}-${tag}`), fields);
  expect(res.status).toBe(201);
  return (await res.json()).file as { id: string; folder: { id: string } | null; title: string };
};
const inLibrary = async (id: string) => {
  const res = await api(token.reader, "GET", `/files?q=${tag}&limit=100`);
  return ((await res.json()).files as { id: string }[]).some((f) => f.id === id);
};
const trashIds = async (who: string) => ((await (await api(who, "GET", "/trash")).json()).files as { id: string }[]).map((f) => f.id);

beforeAll(async () => {
  if (!live) return;
  const { getDb } = await import("../src/core/db");
  const hash = await Bun.password.hash(password);
  await getDb()`insert into users (email, name, password_hash, role) values
    (${emails.admin}, 'Admin test', ${hash}, 'admin'), (${emails.c1}, 'Contributeur un', ${hash}, 'contributor'),
    (${emails.c2}, 'Contributeur deux', ${hash}, 'contributor'), (${emails.reader}, 'Lecteur test', ${hash}, 'reader')`;
  for (const [key, email] of Object.entries(emails)) token[key] = await login(email);
  categoryId = (await (await api(token.reader, "GET", "/catalog/categories")).json()).categories[0].id;
});

afterAll(async () => {
  if (!live) return;
  const { getDb } = await import("../src/core/db");
  const { getStorage } = await import("../src/core/storage");
  const sql = getDb();
  const users = sql`select id from users where email like ${"test-exp-%-" + tag + "@catalogue.test"}`;
  const rows = await sql`select storage_key from files where uploaded_by in (${users})`;
  for (const r of rows) await getStorage().delete(r.storage_key as string).catch(() => {});
  await sql`delete from files where uploaded_by in (${users})`;
  await sql`delete from activity_log where user_id in (${users})`;
  await sql`delete from folders where name like ${"%" + tag} and parent_id is null`;
  await sql`delete from users where email like ${"test-exp-%-" + tag + "@catalogue.test"}`;
});

test.skipIf(!live)("renommer un dossier : nom nettoyé, doublon refusé, lecteur refusé", async () => {
  const a = await mkFolder("Rapports");
  const b = await mkFolder("Archives");
  const ok = await api(token.c1, "PATCH", `/folders/${a.id}`, { name: `  Bilans   ${tag} ` });
  expect(ok.status).toBe(200);
  expect((await ok.json()).folder.name).toBe(`Bilans ${tag}`);
  const clash = await api(token.c1, "PATCH", `/folders/${b.id}`, { name: `BILANS ${tag}` });
  expect(clash.status).toBe(409);
  expect((await api(token.c1, "PATCH", `/folders/${b.id}`, { name: "   " })).status).toBe(400);
  expect((await api(token.c1, "PATCH", `/folders/${b.id}`, {})).status).toBe(400);
  expect((await api(token.reader, "PATCH", `/folders/${b.id}`, { name: `Interdit ${tag}` })).status).toBe(403);
  expect((await api(token.c1, "PATCH", `/folders/00000000-0000-0000-0000-000000000000`, { name: `Absent ${tag}` })).status).toBe(404);
});

test.skipIf(!live)("déplacer un dossier : sous-dossier, retour à la racine, jamais dans lui-même ni dans ses descendants", async () => {
  const a = await mkFolder("Déplacer A");
  const b = await mkFolder("Déplacer B");
  const child = await mkFolder("Enfant", a.id);

  const moved = await api(token.c1, "PATCH", `/folders/${b.id}`, { parentId: a.id });
  expect(moved.status).toBe(200);
  expect((await moved.json()).folder.parentId).toBe(a.id);

  expect((await api(token.c1, "PATCH", `/folders/${a.id}`, { parentId: a.id })).status).toBe(400);
  expect((await api(token.c1, "PATCH", `/folders/${a.id}`, { parentId: child.id })).status).toBe(400);
  expect((await api(token.c1, "PATCH", `/folders/${a.id}`, { parentId: b.id })).status).toBe(400);
  expect((await api(token.c1, "PATCH", `/folders/${a.id}`, { parentId: "pas-un-uuid" })).status).toBe(400);
  expect((await api(token.c1, "PATCH", `/folders/${a.id}`, { parentId: "00000000-0000-0000-0000-000000000000" })).status).toBe(404);

  const back = await api(token.c1, "PATCH", `/folders/${b.id}`, { parentId: null });
  expect(back.status).toBe(200);
  expect((await back.json()).folder.parentId).toBeNull();

  // Même nom à l'arrivée : refusé. Renommer ET déplacer en une fois fonctionne.
  const twin = await mkFolder("Enfant");
  expect((await api(token.c1, "PATCH", `/folders/${twin.id}`, { parentId: a.id })).status).toBe(409);
  const both = await api(token.c1, "PATCH", `/folders/${twin.id}`, { name: `Autre ${tag}`, parentId: a.id });
  expect(both.status).toBe(200);
  const folder = (await both.json()).folder;
  expect(folder.name).toBe(`Autre ${tag}`);
  expect(folder.parentId).toBe(a.id);
});

test.skipIf(!live)("déplacer un dossier respecte la limite de 6 niveaux", async () => {
  let parent: string | null = null;
  for (let i = 1; i <= 5; i++) parent = (await mkFolder(`Niveau ${i}`, parent)).id; // 5 niveaux
  const small = await mkFolder("Petit");
  await mkFolder("Petit enfant", small.id); // petit : 2 niveaux
  const tooDeep = await api(token.c1, "PATCH", `/folders/${small.id}`, { parentId: parent }); // 5 + 2 = 7 > 6
  expect(tooDeep.status).toBe(400);
  const lone = await mkFolder("Seul");
  expect((await api(token.c1, "PATCH", `/folders/${lone.id}`, { parentId: parent })).status).toBe(200); // 5 + 1 = 6
});

test.skipIf(!live)("supprimer un dossier : administrateur seulement, fichiers à la corbeille, sous-dossiers supprimés", async () => {
  const top = await mkFolder("À supprimer");
  const sub = await mkFolder("Dedans", top.id);
  const f1 = await mkFile("Dans le dossier", top.id);
  const f2 = await mkFile("Dans le sous-dossier", sub.id);
  const other = await mkFile("Hors dossier");

  const impact = await (await api(token.c1, "GET", `/folders/${top.id}/impact`)).json();
  expect(impact).toEqual({ name: top.name, subfolders: 1, files: 2 });

  expect((await api(token.c1, "DELETE", `/folders/${top.id}`)).status).toBe(403);
  expect((await api(token.reader, "DELETE", `/folders/${top.id}`)).status).toBe(403);

  const res = await api(token.admin, "DELETE", `/folders/${top.id}`);
  expect(res.status).toBe(200);
  expect(await res.json()).toEqual({ deletedFolders: 2, trashedFiles: 2 });

  const folders = (await (await api(token.reader, "GET", "/folders")).json()).folders as { id: string }[];
  expect(folders.some((f) => f.id === top.id || f.id === sub.id)).toBe(false);
  expect(await inLibrary(f1.id)).toBe(false);
  expect(await inLibrary(f2.id)).toBe(false);
  expect(await inLibrary(other.id)).toBe(true);
  const trash = await trashIds(token.admin);
  expect(trash).toContain(f1.id);
  expect(trash).toContain(f2.id);
  expect((await api(token.admin, "DELETE", `/folders/${top.id}`)).status).toBe(404);

  // Restauration : le dossier a disparu, le fichier revient « sans dossier ».
  const back = await api(token.c1, "POST", `/trash/${f1.id}/restore`);
  expect(back.status).toBe(200);
  expect((await back.json()).file.folder).toBeNull();
});

test.skipIf(!live)("renommer et déplacer un fichier : le sien, pas celui d'un autre contributeur", async () => {
  const folder = await mkFolder("Cible");
  const mine = await mkFile("Mon fichier");

  const renamed = await api(token.c1, "PATCH", `/files/${mine.id}`, { title: `  Titre   corrigé ${tag} ` });
  expect(renamed.status).toBe(200);
  expect((await renamed.json()).file.title).toBe(`Titre corrigé ${tag}`);
  expect((await api(token.c1, "PATCH", `/files/${mine.id}`, { title: "" })).status).toBe(400);
  expect((await api(token.c1, "PATCH", `/files/${mine.id}`, { title: "x".repeat(201) })).status).toBe(400);
  expect((await api(token.c1, "PATCH", `/files/${mine.id}`, {})).status).toBe(400);

  const moved = await api(token.c1, "PATCH", `/files/${mine.id}`, { folderId: folder.id });
  expect(moved.status).toBe(200);
  expect((await moved.json()).file.folder.id).toBe(folder.id);
  expect((await api(token.c1, "PATCH", `/files/${mine.id}`, { folderId: "00000000-0000-0000-0000-000000000000" })).status).toBe(400);
  const unfiled = await api(token.c1, "PATCH", `/files/${mine.id}`, { folderId: null });
  expect((await unfiled.json()).file.folder).toBeNull();

  expect((await api(token.c2, "PATCH", `/files/${mine.id}`, { title: `Piraté ${tag}` })).status).toBe(403);
  expect((await api(token.reader, "PATCH", `/files/${mine.id}`, { title: `Piraté ${tag}` })).status).toBe(403);
  expect((await api(token.admin, "PATCH", `/files/${mine.id}`, { title: `Par l'admin ${tag}` })).status).toBe(200);
  expect((await api(token.c1, "PATCH", `/files/00000000-0000-0000-0000-000000000000`, { title: "x" })).status).toBe(404);
});

test.skipIf(!live)("corbeille : mettre à la corbeille, voir, restaurer, effacer définitivement", async () => {
  const folder = await mkFolder("Retour");
  const f = await mkFile("Corbeille test", folder.id);

  expect((await api(token.c2, "DELETE", `/files/${f.id}`)).status).toBe(403);
  expect((await api(token.reader, "DELETE", `/files/${f.id}`)).status).toBe(403);
  expect((await api(token.c1, "DELETE", `/files/${f.id}`)).status).toBe(200);
  expect(await inLibrary(f.id)).toBe(false);
  expect((await api(token.c1, "GET", `/files/${f.id}/url`)).status).toBe(404); // plus ouvrable depuis la bibliothèque

  expect(await trashIds(token.c1)).toContain(f.id);
  expect(await trashIds(token.admin)).toContain(f.id);
  expect(await trashIds(token.c2)).not.toContain(f.id); // chaque contributeur ne voit que ses fichiers
  expect((await api(token.reader, "GET", "/trash")).status).toBe(403);
  const entry = ((await (await api(token.c1, "GET", "/trash")).json()).files as { id: string; deletedBy: string; folderName: string }[]).find((x) => x.id === f.id)!;
  expect(entry.deletedBy).toBe("Contributeur un");
  expect(entry.folderName).toBe(folder.name);

  expect((await api(token.c2, "POST", `/trash/${f.id}/restore`)).status).toBe(403);
  const back = await api(token.c1, "POST", `/trash/${f.id}/restore`);
  expect(back.status).toBe(200);
  expect((await back.json()).file.folder.id).toBe(folder.id); // son dossier existe encore : il le retrouve
  expect(await inLibrary(f.id)).toBe(true);
  expect((await api(token.c1, "POST", `/trash/${f.id}/restore`)).status).toBe(404); // n'est plus dans la corbeille

  // Effacement définitif : la fiche ET le fichier du stockage disparaissent.
  const { getDb } = await import("../src/core/db");
  const { getStorage } = await import("../src/core/storage");
  const key = (await getDb()`select storage_key from files where id = ${f.id}::uuid`)[0].storage_key as string;
  expect((await api(token.c1, "DELETE", `/trash/${f.id}`)).status).toBe(404); // pas dans la corbeille : refusé
  await api(token.c1, "DELETE", `/files/${f.id}`);
  expect((await api(token.c2, "DELETE", `/trash/${f.id}`)).status).toBe(403);
  expect(await getStorage().exists(key)).toBe(true);
  expect((await api(token.c1, "DELETE", `/trash/${f.id}`)).status).toBe(200);
  expect((await getDb()`select 1 from files where id = ${f.id}::uuid`).length).toBe(0);
  expect(await getStorage().exists(key)).toBe(false);
});

test.skipIf(!live)("vider la corbeille est réservé à l'administrateur", async () => {
  expect((await api(token.c1, "DELETE", "/trash")).status).toBe(403);
  expect((await api(token.reader, "DELETE", "/trash")).status).toBe(403);
  // (le cas administrateur n'est pas testé ici : il viderait la corbeille réelle de la base)
});

test.skipIf(!live)("restaurer un fichier dont un double a été ajouté entre-temps est refusé", async () => {
  const original = await mkFile("Double");
  await api(token.c1, "DELETE", `/files/${original.id}`);
  const again = await upload(token.c1, pdf(`Double-${tag}`), { title: `Double bis ${tag}`, categoryId });
  expect(again.status).toBe(201); // possible : l'original est à la corbeille
  const res = await api(token.c1, "POST", `/trash/${original.id}/restore`);
  expect(res.status).toBe(409);
  expect((await res.json()).error).toContain("identique");
});

test.skipIf(!live)("actions en lot : déplacer, mettre à la corbeille, fichiers d'autrui ignorés", async () => {
  const dest = await mkFolder("Lot");
  const a = await mkFile("Lot un");
  const b = await mkFile("Lot deux");
  const c = await mkFile("Lot trois");

  const moved = await api(token.c1, "POST", "/files/bulk", { ids: [a.id, b.id], action: "move", folderId: dest.id });
  expect(await moved.json()).toEqual({ done: 2, skipped: 0 });
  const list = (await (await api(token.reader, "GET", `/files?folder=${dest.id}&q=${tag}`)).json()).files as { id: string }[];
  expect(list.map((x) => x.id).sort()).toEqual([a.id, b.id].sort());

  const foreign = await api(token.c2, "POST", "/files/bulk", { ids: [a.id, b.id, c.id], action: "trash" });
  expect(await foreign.json()).toEqual({ done: 0, skipped: 3 });
  expect(await inLibrary(a.id)).toBe(true);

  const trashed = await api(token.c1, "POST", "/files/bulk", { ids: [a.id, c.id, c.id], action: "trash" });
  expect(await trashed.json()).toEqual({ done: 2, skipped: 0 });
  expect(await inLibrary(a.id)).toBe(false);
  expect(await inLibrary(b.id)).toBe(true);

  expect((await api(token.c1, "POST", "/files/bulk", { ids: [], action: "trash" })).status).toBe(400);
  expect((await api(token.c1, "POST", "/files/bulk", { ids: ["x"], action: "trash" })).status).toBe(400);
  expect((await api(token.c1, "POST", "/files/bulk", { ids: [b.id], action: "supprimer" })).status).toBe(400);
  expect((await api(token.c1, "POST", "/files/bulk", { ids: [b.id], action: "move", folderId: "00000000-0000-0000-0000-000000000000" })).status).toBe(400);
  expect((await api(token.reader, "POST", "/files/bulk", { ids: [b.id], action: "trash" })).status).toBe(403);
  const back = await api(token.c1, "POST", "/files/bulk", { ids: [b.id], action: "move", folderId: null });
  expect(await back.json()).toEqual({ done: 1, skipped: 0 });
});

test.skipIf(!live)("le journal garde la trace des actions", async () => {
  const { getDb } = await import("../src/core/db");
  const rows = (await getDb()`select distinct action from activity_log where user_id in (select id from users where email = ${emails.c1})`) as { action: string }[];
  const actions = rows.map((r) => r.action);
  for (const a of ["folder_rename", "folder_move", "file_rename", "file_move", "file_trash", "file_restore", "file_purge", "files_move", "files_trash"]) expect(actions).toContain(a);
});
