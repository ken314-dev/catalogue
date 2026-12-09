import { afterAll, beforeAll, expect, test } from "bun:test";
import { app } from "../src/app";

const bearer = (token: string) => ({ Authorization: `Bearer ${token}` });
const api = (token: string, method: string, path: string, body?: unknown) =>
  app.request(path, { method, headers: { ...bearer(token), "Content-Type": "application/json" }, body: body === undefined ? undefined : JSON.stringify(body) });
const send = (token: string, method: string, path: string, form: FormData) => app.request(path, { method, headers: bearer(token), body: form });
const pdfText = (label: string) => `%PDF-1.4\n% ${label}\n1 0 obj\n<< /Type /Catalog >>\nendobj\ntrailer\n<< /Root 1 0 R >>\n%%EOF\n`;
const pdf = (label: string) => new File([pdfText(label)], "rapport.pdf", { type: "application/pdf" });
// Une « miniature » : seule la signature JPEG (FF D8 FF) est vérifiée par l'API.
const jpeg = (size = 600) => new File([new Uint8Array([0xff, 0xd8, 0xff, 0xe0, ...new Uint8Array(size)])], "vignette.jpg", { type: "image/jpeg" });

test("favoris et miniatures sans connexion : 401, et lien de miniature faux : 404", async () => {
  expect((await app.request("/files/abc/favorite", { method: "PUT" })).status).toBe(401);
  expect((await app.request("/files/abc/thumbnail", { method: "PUT" })).status).toBe(401);
  expect((await app.request("/thumbs/00000000-0000-4000-8000-000000000000?exp=1&sig=x")).status).toBe(404);
});

const live = !!process.env.DATABASE_URL && !!process.env.JWT_SECRET && process.env.JWT_SECRET.length >= 32 && !!process.env.S3_ENDPOINT && !!process.env.S3_BUCKET && !!process.env.S3_ACCESS_KEY_ID && !!process.env.S3_SECRET_ACCESS_KEY;
const tag = crypto.randomUUID().slice(0, 8);
const emails = { c1: `test-fav-c1-${tag}@catalogue.test`, c2: `test-fav-c2-${tag}@catalogue.test`, reader: `test-fav-reader-${tag}@catalogue.test`, admin: `test-fav-admin-${tag}@catalogue.test` };
const password = "Mot-de-passe-de-test-1";
const token: Record<string, string> = {};
let cat = "";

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
  const users = sql`select id from users where email like ${"test-fav-%-" + tag + "@catalogue.test"}`;
  const rows = await sql`select storage_key, thumb_key from files where uploaded_by in (${users})`;
  for (const r of rows) {
    await getStorage().delete(r.storage_key as string).catch(() => {});
    if (r.thumb_key) await getStorage().delete(r.thumb_key as string).catch(() => {});
  }
  await sql`delete from files where uploaded_by in (${users})`;
  await sql`delete from activity_log where user_id in (${users})`;
  await sql`delete from users where email like ${"test-fav-%-" + tag + "@catalogue.test"}`;
});

const mk = async (label: string, thumbnail?: File) => {
  const form = new FormData();
  form.append("file", pdf(`${label}-${tag}`));
  form.append("title", `${label} ${tag}`);
  form.append("categoryId", cat);
  if (thumbnail) form.append("thumbnail", thumbnail);
  const res = await send(token.c1, "POST", "/files", form);
  expect(res.status).toBe(201);
  return (await res.json()).file as { id: string; thumbUrl: string | null; favorite: boolean };
};
const thumbBody = (name: string, size = 600) => {
  const form = new FormData();
  form.append("thumbnail", name === "jpeg" ? jpeg(size) : new File(["pas une image"], "x.jpg", { type: "image/jpeg" }));
  return form;
};

test.skipIf(!live)("favoris : chacun a les siens, tous les rôles peuvent en avoir, le filtre ne montre que les siens", async () => {
  const a = await mk("Favori A");
  const b = await mk("Favori B");
  expect(a.favorite).toBe(false);

  expect((await api(token.reader, "PUT", `/files/${a.id}/favorite`)).status).toBe(200);
  expect((await api(token.reader, "PUT", `/files/${a.id}/favorite`)).status).toBe(200); // sans effet la deuxième fois
  expect((await api(token.c2, "PUT", `/files/${b.id}/favorite`)).status).toBe(200);

  const mine = async (who: string) => ((await (await api(token[who], "GET", `/files?favorite=1&q=${tag}`)).json()).files as { id: string; favorite: boolean }[]);
  expect((await mine("reader")).map((f) => f.id)).toEqual([a.id]);
  expect((await mine("c2")).map((f) => f.id)).toEqual([b.id]);
  expect(await mine("c1")).toEqual([]);

  expect((await (await api(token.reader, "GET", `/files/${a.id}`)).json()).file.favorite).toBe(true);
  expect((await (await api(token.c2, "GET", `/files/${a.id}`)).json()).file.favorite).toBe(false);
  const listed = (await (await api(token.reader, "GET", `/files?q=${tag}`)).json()).files as { id: string; favorite: boolean }[];
  expect(listed.find((f) => f.id === a.id)?.favorite).toBe(true);
  expect(listed.find((f) => f.id === b.id)?.favorite).toBe(false);

  expect((await api(token.reader, "DELETE", `/files/${a.id}/favorite`)).status).toBe(200);
  expect(await mine("reader")).toEqual([]);
  expect((await api(token.reader, "PUT", "/files/00000000-0000-4000-8000-000000000000/favorite")).status).toBe(404);
  expect((await api(token.reader, "PUT", "/files/pas-un-uuid/favorite")).status).toBe(404);
});

test.skipIf(!live)("un fichier mis à la corbeille ne peut plus devenir favori et disparaît des favoris", async () => {
  const f = await mk("Favori corbeille");
  await api(token.reader, "PUT", `/files/${f.id}/favorite`);
  await api(token.c1, "DELETE", `/files/${f.id}`);
  expect((await api(token.reader, "PUT", `/files/${f.id}/favorite`)).status).toBe(404);
  const ids = ((await (await api(token.reader, "GET", `/files?favorite=1&q=${tag}`)).json()).files as { id: string }[]).map((x) => x.id);
  expect(ids).not.toContain(f.id);
});

test.skipIf(!live)("miniature envoyée avec le fichier : adresse signée stable, lisible sans connexion, refusée si falsifiée ou périmée", async () => {
  const f = await mk("Avec vignette", jpeg(800));
  expect(f.thumbUrl).toMatch(/^\/thumbs\/[0-9a-f-]{36}\?exp=\d+&sig=[0-9a-f]{64}$/);

  const res = await app.request(f.thumbUrl as string); // aucune connexion
  expect(res.status).toBe(200);
  expect(res.headers.get("content-type")).toBe("image/jpeg");
  expect((await res.arrayBuffer()).byteLength).toBe(804);

  // La même adresse est renvoyée à chaque lecture (le navigateur peut la garder en cache).
  const again = (await (await api(token.reader, "GET", `/files/${f.id}`)).json()).file;
  expect(again.thumbUrl).toBe(f.thumbUrl);

  const url = new URL(f.thumbUrl as string, "http://x");
  const bad = `${url.pathname}?exp=${url.searchParams.get("exp")}&sig=${"0".repeat(64)}`;
  expect((await app.request(bad)).status).toBe(404);
  const past = Math.floor(Date.now() / 1000) - 10;
  expect((await app.request(`${url.pathname}?exp=${past}&sig=${url.searchParams.get("sig")}`)).status).toBe(404);
  const other = `/thumbs/00000000-0000-4000-8000-000000000000?exp=${url.searchParams.get("exp")}&sig=${url.searchParams.get("sig")}`;
  expect((await app.request(other)).status).toBe(404);
});

test.skipIf(!live)("une miniature invalide à l'ajout n'empêche pas d'ajouter le fichier", async () => {
  const f = await mk("Vignette cassée", new File(["pas une image"], "x.jpg", { type: "image/jpeg" }));
  expect(f.thumbUrl).toBeNull();
});

test.skipIf(!live)("ajouter la miniature d'un ancien fichier : droits, format et taille contrôlés", async () => {
  const f = await mk("Sans vignette");
  expect(f.thumbUrl).toBeNull();
  expect((await send(token.reader, "PUT", `/files/${f.id}/thumbnail`, thumbBody("jpeg"))).status).toBe(403);
  expect((await send(token.c2, "PUT", `/files/${f.id}/thumbnail`, thumbBody("texte"))).status).toBe(400);
  expect((await send(token.c2, "PUT", `/files/${f.id}/thumbnail`, thumbBody("jpeg", 400 * 1024))).status).toBe(413);
  expect((await send(token.c2, "PUT", `/files/${f.id}/thumbnail`, new FormData())).status).toBe(400);
  expect((await send(token.c2, "PUT", `/files/00000000-0000-4000-8000-000000000000/thumbnail`, thumbBody("jpeg"))).status).toBe(404);
  expect((await send(token.c2, "PUT", `/files/${f.id}/thumbnail`, thumbBody("jpeg"))).status).toBe(200);
  const file = (await (await api(token.reader, "GET", `/files/${f.id}`)).json()).file;
  expect(file.thumbUrl).not.toBeNull();
  expect((await app.request(file.thumbUrl)).status).toBe(200);
});

test.skipIf(!live)("une miniature n'existe que pour un PDF ou une photo", async () => {
  const word = new File([new Uint8Array([0x50, 0x4b, 0x03, 0x04, ...new TextEncoder().encode(`${tag}\0word/document.xml`)])], "lettre.docx", { type: "application/vnd.openxmlformats-officedocument.wordprocessingml.document" });
  const form = new FormData();
  form.append("file", word);
  form.append("title", `Lettre vignette ${tag}`);
  form.append("categoryId", cat);
  const id = (await (await send(token.c1, "POST", "/files", form)).json()).file.id;
  expect((await send(token.c1, "PUT", `/files/${id}/thumbnail`, thumbBody("jpeg"))).status).toBe(400);
});

test.skipIf(!live)("la suppression définitive d'un fichier efface aussi sa miniature", async () => {
  const f = await mk("Purge vignette", jpeg());
  const { getDb } = await import("../src/core/db");
  const { getStorage } = await import("../src/core/storage");
  const key = (await getDb()`select thumb_key from files where id = ${f.id}::uuid`)[0].thumb_key as string;
  expect(await getStorage().exists(key)).toBe(true);
  await api(token.c1, "DELETE", `/files/${f.id}`);
  expect((await api(token.admin, "DELETE", `/trash/${f.id}`)).status).toBe(200);
  expect(await getStorage().exists(key)).toBe(false);
});
