import { afterAll, beforeAll, expect, test } from "bun:test";
import { app } from "../src/app";

const call = (token: string, method: string, path: string, body?: unknown) =>
  app.request(path, { method, headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" }, body: body === undefined ? undefined : JSON.stringify(body) });
const pdfText = (label: string) => `%PDF-1.4\n% ${label}\n1 0 obj\n<< /Type /Catalog >>\nendobj\ntrailer\n<< /Root 1 0 R >>\n%%EOF\n`;

test("administration sans connexion : 401", async () => {
  expect((await app.request("/admin/users")).status).toBe(401);
  expect((await app.request("/admin/activity")).status).toBe(401);
});

const live = !!process.env.DATABASE_URL && !!process.env.JWT_SECRET && process.env.JWT_SECRET.length >= 32 && !!process.env.S3_ENDPOINT && !!process.env.S3_BUCKET && !!process.env.S3_ACCESS_KEY_ID && !!process.env.S3_SECRET_ACCESS_KEY;
const tag = crypto.randomUUID().slice(0, 8);
const mail = (k: string) => `test-adm-${k}-${tag}@catalogue.test`;
const password = "Mot-de-passe-de-test-1";
const tok: Record<string, string> = {};
const ids: Record<string, string> = {};
let catId = "";

async function login(email: string, pw = password): Promise<{ status: number; token?: string }> {
  const res = await app.request("/auth/login", { method: "POST", headers: { "Content-Type": "application/json", "x-forwarded-for": `10.9.${Math.floor(Math.random() * 250)}.${Math.floor(Math.random() * 250)}` }, body: JSON.stringify({ email, password: pw }) });
  return { status: res.status, token: res.status === 200 ? (await res.json()).token : undefined };
}

beforeAll(async () => {
  if (!live) return;
  const { getDb } = await import("../src/core/db");
  const hash = await Bun.password.hash(password);
  const rows = await getDb()`insert into users (email, name, password_hash, role) values
    (${mail("admin")}, 'Admin test', ${hash}, 'admin'), (${mail("admin2")}, 'Admin deux', ${hash}, 'admin'),
    (${mail("contrib")}, 'Contributeur test', ${hash}, 'contributor'), (${mail("reader")}, 'Lecteur test', ${hash}, 'reader') returning id, email`;
  for (const r of rows as { id: string; email: string }[]) ids[r.email.split("-")[2]] = r.id;
  for (const k of ["admin", "admin2", "contrib", "reader"]) tok[k] = (await login(mail(k))).token!;
  catId = (await (await call(tok.reader, "GET", "/catalog/categories")).json()).categories[0].id;
});

afterAll(async () => {
  if (!live) return;
  const { getDb } = await import("../src/core/db");
  const { getStorage } = await import("../src/core/storage");
  const sql = getDb();
  const who = sql`select id from users where email like ${"test-adm-%-" + tag + "@catalogue.test"}`;
  const files = await sql`select storage_key, thumb_key from files where uploaded_by in (${who})`;
  for (const f of files) {
    await getStorage().delete(f.storage_key as string).catch(() => {});
    if (f.thumb_key) await getStorage().delete(f.thumb_key as string).catch(() => {});
  }
  await sql`delete from files where uploaded_by in (${who})`;
  await sql`delete from categories where name like ${"Test adm %" + tag + "%"}`;
  await sql`delete from themes where name like ${"%" + tag}`;
  await sql`delete from events where name like ${"%" + tag}`;
  await sql`delete from activity_log where user_id in (${who})`;
  await sql`delete from users where email like ${"test-adm-%-" + tag + "@catalogue.test"}`;
});

const upload = async (label: string, fields: Record<string, string> = {}, file?: File) => {
  const form = new FormData();
  form.append("file", file ?? new File([pdfText(label + tag)], "doc.pdf", { type: "application/pdf" }));
  form.append("title", `${label} ${tag}`);
  form.append("categoryId", catId);
  for (const [k, v] of Object.entries(fields)) form.append(k, v);
  const res = await app.request("/files", { method: "POST", headers: { Authorization: `Bearer ${tok.contrib}` }, body: form });
  expect(res.status).toBe(201);
  return (await res.json()).file as { id: string };
};

test.skipIf(!live)("réservé aux administrateurs : contributeur et lecteur reçoivent 403 partout", async () => {
  for (const who of ["contrib", "reader"]) {
    for (const [method, path] of [["GET", "/admin/users"], ["POST", "/admin/users"], ["PATCH", `/admin/users/${ids.admin}`], ["GET", "/admin/categories"], ["POST", "/admin/categories"], ["GET", "/admin/themes"], ["GET", "/admin/events"], ["GET", "/admin/activity"], ["GET", "/admin/thumbnails"]]) {
      expect((await call(tok[who], method, path, {})).status).toBe(403);
    }
  }
});

test.skipIf(!live)("utilisateurs : liste, création, doublon, validation, connexion du nouveau compte", async () => {
  const list = await (await call(tok.admin, "GET", "/admin/users")).json();
  const me = list.users.find((u: { email: string }) => u.email === mail("admin"));
  expect(me.role).toBe("admin");
  expect(me.disabled).toBe(false);
  expect(JSON.stringify(list)).not.toContain("password");

  const res = await call(tok.admin, "POST", "/admin/users", { email: mail("nouveau"), name: "  Nouveau   compte ", role: "contributor", password: "unmotdepasse1" });
  expect(res.status).toBe(201);
  const created = (await res.json()).user;
  expect(created.name).toBe("Nouveau compte");
  expect(created.role).toBe("contributor");
  ids.nouveau = created.id;
  expect((await login(mail("nouveau"), "unmotdepasse1")).status).toBe(200);

  expect((await call(tok.admin, "POST", "/admin/users", { email: mail("nouveau").toUpperCase(), name: "Doublon", password: "unmotdepasse1" })).status).toBe(409);
  expect((await call(tok.admin, "POST", "/admin/users", { email: "pas-un-mail", name: "Aa", password: "unmotdepasse1" })).status).toBe(400);
  expect((await call(tok.admin, "POST", "/admin/users", { email: mail("x1"), name: "A", password: "unmotdepasse1" })).status).toBe(400);
  expect((await call(tok.admin, "POST", "/admin/users", { email: mail("x2"), name: "Aaa", password: "court" })).status).toBe(400);
  expect((await call(tok.admin, "POST", "/admin/users", { email: mail("x3"), name: "Aaa", password: "unmotdepasse1", role: "chef" })).status).toBe(400);
});

test.skipIf(!live)("utilisateurs : changer le rôle et le nom, réinitialiser le mot de passe", async () => {
  const r = await call(tok.admin, "PATCH", `/admin/users/${ids.nouveau}`, { role: "reader", name: "Renommé" });
  expect(r.status).toBe(200);
  const u = (await r.json()).user;
  expect(u.role).toBe("reader");
  expect(u.name).toBe("Renommé");
  // le nouveau rôle agit tout de suite sur sa session
  const t = (await login(mail("nouveau"), "unmotdepasse1")).token!;
  expect((await call(t, "GET", "/admin/users")).status).toBe(403);

  expect((await call(tok.admin, "PATCH", `/admin/users/${ids.nouveau}`, { password: "court" })).status).toBe(400);
  expect((await call(tok.admin, "PATCH", `/admin/users/${ids.nouveau}`, { password: "nouveaumdp123" })).status).toBe(200);
  expect((await login(mail("nouveau"), "unmotdepasse1")).status).toBe(401);
  expect((await login(mail("nouveau"), "nouveaumdp123")).status).toBe(200);
  expect((await call(tok.admin, "PATCH", `/admin/users/${ids.nouveau}`, { role: "roi" })).status).toBe(400);
  expect((await call(tok.admin, "PATCH", "/admin/users/00000000-0000-4000-8000-000000000000", { name: "Xx" })).status).toBe(404);
  expect((await call(tok.admin, "PATCH", "/admin/users/pas-un-id", { name: "Xx" })).status).toBe(404);
});

test.skipIf(!live)("utilisateurs : désactiver coupe la session et la connexion, réactiver les rétablit, jamais soi-même", async () => {
  const live1 = (await login(mail("contrib"))).token!;
  expect((await call(tok.admin, "PATCH", `/admin/users/${ids.contrib}`, { disabled: true })).status).toBe(200);
  expect((await call(live1, "GET", "/files")).status).toBe(401);
  expect((await login(mail("contrib"))).status).toBe(401);
  const list = await (await call(tok.admin, "GET", "/admin/users")).json();
  expect(list.users.find((x: { id: string }) => x.id === ids.contrib).disabled).toBe(true);

  expect((await call(tok.admin, "PATCH", `/admin/users/${ids.contrib}`, { disabled: false })).status).toBe(200);
  const back = await login(mail("contrib"));
  expect(back.status).toBe(200);
  tok.contrib = back.token!;

  // protections : on ne se désactive pas et on ne change pas son propre rôle
  expect((await call(tok.admin, "PATCH", `/admin/users/${ids.admin}`, { disabled: true })).status).toBe(400);
  expect((await call(tok.admin, "PATCH", `/admin/users/${ids.admin}`, { role: "reader" })).status).toBe(400);
  expect((await call(tok.admin, "PATCH", `/admin/users/${ids.admin}`, { name: "Admin renommé" })).status).toBe(200);
  // un autre administrateur peut être rétrogradé tant qu'il en reste un
  expect((await call(tok.admin, "PATCH", `/admin/users/${ids.admin2}`, { role: "contributor" })).status).toBe(200);
});

test.skipIf(!live)("catégories : créer, doublon, couleur, renommer, supprimer vide, refuser si fichiers", async () => {
  const name = `Test adm cat ${tag}`;
  const res = await call(tok.admin, "POST", "/admin/categories", { name, color: "#AABBCC" });
  expect(res.status).toBe(201);
  const cat = (await res.json()).category;
  expect(cat.color).toBe("#aabbcc");
  expect(cat.filesCount).toBe(0);
  expect((await call(tok.admin, "POST", "/admin/categories", { name: name.toUpperCase() })).status).toBe(409);
  expect((await call(tok.admin, "POST", "/admin/categories", { name: `Test adm bad ${tag}`, color: "rouge" })).status).toBe(400);
  expect((await call(tok.admin, "POST", "/admin/categories", { name: "A" })).status).toBe(400);

  const ren = await call(tok.admin, "PATCH", `/admin/categories/${cat.id}`, { name: `Test adm cat bis ${tag}`, color: "#112233" });
  expect(ren.status).toBe(200);
  expect((await ren.json()).category.name).toBe(`Test adm cat bis ${tag}`);
  expect((await call(tok.admin, "PATCH", `/admin/categories/${cat.id}`, { name: "Autre" })).status).toBe(409);

  const form = new FormData();
  form.append("file", new File([pdfText("cat" + tag)], "c.pdf", { type: "application/pdf" }));
  form.append("title", `Dans catégorie ${tag}`);
  form.append("categoryId", cat.id);
  const up = await app.request("/files", { method: "POST", headers: { Authorization: `Bearer ${tok.contrib}` }, body: form });
  expect(up.status).toBe(201);
  const del = await call(tok.admin, "DELETE", `/admin/categories/${cat.id}`);
  expect(del.status).toBe(409);
  expect((await del.json()).error).toContain("1 fichier");

  const empty = (await (await call(tok.admin, "POST", "/admin/categories", { name: `Test adm vide ${tag}` })).json()).category;
  expect((await call(tok.admin, "DELETE", `/admin/categories/${empty.id}`)).status).toBe(200);
  expect((await call(tok.admin, "DELETE", `/admin/categories/${empty.id}`)).status).toBe(404);
  const list = (await (await call(tok.admin, "GET", "/admin/categories")).json()).categories;
  expect(list.find((c: { id: string }) => c.id === cat.id).filesCount).toBe(1);
});

test.skipIf(!live)("thèmes : renommer, conflit, fusionner (les fichiers suivent), supprimer", async () => {
  const mkTheme = async (n: string) => (await (await call(tok.contrib, "POST", "/catalog/themes", { name: `${n} ${tag}` })).json()).theme as { id: string };
  const a = await mkTheme("Alpha"), b = await mkTheme("Alphaa"), c = await mkTheme("Gamma");
  const f1 = await upload("Theme A", { themeIds: JSON.stringify([a.id]) });
  const f2 = await upload("Theme AB", { themeIds: JSON.stringify([a.id, b.id]) });
  const f3 = await upload("Theme C", { themeIds: JSON.stringify([c.id]) });

  const ren = await call(tok.admin, "PATCH", `/admin/themes/${c.id}`, { name: `Gamma bis ${tag}` });
  expect(ren.status).toBe(200);
  expect((await ren.json()).theme.name).toBe(`Gamma bis ${tag}`);
  expect((await call(tok.admin, "PATCH", `/admin/themes/${b.id}`, { name: `ALPHA ${tag}` })).status).toBe(409);

  const merged = await call(tok.admin, "POST", `/admin/themes/${b.id}/merge`, { intoId: a.id });
  expect(merged.status).toBe(200);
  expect((await merged.json()).theme.uses).toBe(2);
  expect((await call(tok.admin, "POST", `/admin/themes/${a.id}/merge`, { intoId: a.id })).status).toBe(400);
  expect((await call(tok.admin, "POST", `/admin/themes/${a.id}/merge`, { intoId: b.id })).status).toBe(404);
  const f2info = (await (await call(tok.admin, "GET", `/files/${f2.id}`)).json()).file;
  expect(f2info.themes.map((t: { id: string }) => t.id)).toEqual([a.id]);

  expect((await call(tok.admin, "DELETE", `/admin/themes/${a.id}`)).status).toBe(200);
  const f1info = (await (await call(tok.admin, "GET", `/files/${f1.id}`)).json()).file;
  expect(f1info.themes).toEqual([]);
  expect((await call(tok.admin, "GET", `/files/${f3.id}`)).status).toBe(200);
  const list = (await (await call(tok.admin, "GET", "/admin/themes")).json()).themes;
  expect(list.find((t: { id: string }) => t.id === c.id).uses).toBe(1);
  expect(list.find((t: { id: string }) => t.id === a.id)).toBeUndefined();
});

test.skipIf(!live)("événements : renommer, date, conflit, fusionner, supprimer", async () => {
  const mkEv = async (n: string, date?: string) => (await (await call(tok.contrib, "POST", "/catalog/events", { name: `${n} ${tag}`, eventDate: date })).json()).event as { id: string };
  const e1 = await mkEv("Retraite", "2026-04-05"), e2 = await mkEv("Retraite bis"), e3 = await mkEv("Conférence");
  const f1 = await upload("Event 1", { eventId: e1.id });
  const f2 = await upload("Event 2", { eventId: e2.id });

  const upd = await call(tok.admin, "PATCH", `/admin/events/${e3.id}`, { name: `Conférence 2026 ${tag}`, eventDate: "2026-06-01" });
  expect(upd.status).toBe(200);
  const ev = (await upd.json()).event;
  expect(ev.eventDate).toBe("2026-06-01");
  expect((await call(tok.admin, "PATCH", `/admin/events/${e3.id}`, { eventDate: "2026-02-31" })).status).toBe(400);
  expect((await (await call(tok.admin, "PATCH", `/admin/events/${e3.id}`, { eventDate: null })).json()).event.eventDate).toBeNull();
  expect((await call(tok.admin, "PATCH", `/admin/events/${e2.id}`, { name: `retraite ${tag}` })).status).toBe(409);

  const merged = await call(tok.admin, "POST", `/admin/events/${e2.id}/merge`, { intoId: e1.id });
  expect(merged.status).toBe(200);
  expect((await merged.json()).event.uses).toBe(2);
  expect((await (await call(tok.admin, "GET", `/files/${f2.id}`)).json()).file.event.id).toBe(e1.id);

  expect((await call(tok.admin, "DELETE", `/admin/events/${e1.id}`)).status).toBe(200);
  const after = (await (await call(tok.admin, "GET", `/files/${f1.id}`)).json()).file;
  expect(after.event).toBeNull();
});

test.skipIf(!live)("journal : les actions d'administration y figurent avec leur auteur, pagination", async () => {
  const first = await (await call(tok.admin, "GET", "/admin/activity?limit=5")).json();
  expect(first.entries.length).toBe(5);
  expect(first.next).not.toBeNull();
  const mine = (await (await call(tok.admin, "GET", "/admin/activity?limit=200")).json()).entries.filter((e: { userName: string | null }) => e.userName === "Admin renommé" || e.userName === "Admin test");
  const actions = mine.map((e: { action: string }) => e.action);
  expect(actions).toContain("user_create");
  expect(actions).toContain("user_update");
  expect(actions).toContain("category_create");
  expect(actions).toContain("theme_merge");
  expect(actions).toContain("event_merge");
  // le détail est un objet lisible (et non du texte JSON), nécessaire aux phrases du journal
  const merge = mine.find((e: { action: string }) => e.action === "theme_merge");
  expect(typeof merge.detail).toBe("object");
  expect(typeof merge.detail.from).toBe("string");
  expect(typeof merge.detail.into).toBe("string");
  const second = await (await call(tok.admin, "GET", `/admin/activity?limit=5&before=${first.next}`)).json();
  expect(second.entries[0].id).toBeLessThan(first.next);
  const onlyActions = (await (await call(tok.admin, "GET", "/admin/activity?limit=200&scope=actions")).json()).entries;
  expect(onlyActions.some((e: { action: string }) => e.action === "open" || e.action === "download")).toBe(false);
  expect(onlyActions.length).toBeGreaterThan(0);
  // le mot de passe n'apparaît jamais dans le journal
  expect(JSON.stringify(first) + JSON.stringify(second)).not.toContain("nouveaumdp123");
});

test.skipIf(!live)("miniatures manquantes : les PDF et photos sans miniature sont listés, pas les autres formats", async () => {
  const pdf = await upload("Mini pdf");
  const docx = await upload("Mini docx", {}, new File([new Uint8Array([0x50, 0x4b, 0x03, 0x04, ...new TextEncoder().encode("word/document.xml" + tag)])], "l.docx", { type: "application/vnd.openxmlformats-officedocument.wordprocessingml.document" }));
  const res = await (await call(tok.admin, "GET", "/admin/thumbnails?limit=1000")).json();
  expect(res.total).toBeGreaterThanOrEqual(1);
  const found = res.files.map((f: { id: string }) => f.id);
  expect(found).toContain(pdf.id);
  expect(found).not.toContain(docx.id);
});
