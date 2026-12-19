import { getDb } from "../../core/db";
import { isValidDate } from "../catalog";
import { AdminError, body, clean, logAdmin, requireUuid, type Actor } from "./admin.shared";

const HEX = /^#[0-9a-fA-F]{6}$/;

// ---------- Catégories ----------
export type AdminCategory = { id: string; name: string; color: string; confidential: boolean; filesCount: number };
type CatRow = { id: string; name: string; color: string; confidential: boolean; files_count: number };
const toCat = (r: CatRow): AdminCategory => ({ id: r.id, name: r.name, color: r.color, confidential: r.confidential, filesCount: r.files_count });

export async function listCategories(): Promise<AdminCategory[]> {
  const rows = (await getDb()`select c.id, c.name, c.color, c.confidential, (select count(*) from files f where f.category_id = c.id)::int as files_count from categories c order by (lower(c.name) = 'autre'), c.name`) as CatRow[];
  return rows.map(toCat);
}

function categoryName(value: unknown): string {
  const name = clean(value);
  if (name.length < 2 || name.length > 40) throw new AdminError(400, "Le nom de la catégorie doit avoir entre 2 et 40 caractères.");
  return name;
}
function categoryColor(value: unknown): string {
  if (typeof value !== "string" || !HEX.test(value)) throw new AdminError(400, "La couleur doit être au format #RRGGBB.");
  return value.toLowerCase();
}
async function oneCategory(id: string): Promise<AdminCategory> {
  requireUuid(id, "Catégorie");
  const rows = (await getDb()`select c.id, c.name, c.color, c.confidential, (select count(*) from files f where f.category_id = c.id)::int as files_count from categories c where c.id = ${id}::uuid`) as CatRow[];
  if (rows.length === 0) throw new AdminError(404, "Cette catégorie n'existe pas.");
  return toCat(rows[0]);
}
async function ensureCategoryNameFree(name: string, exceptId?: string): Promise<void> {
  const rows = await getDb()`select id from categories where lower(btrim(name)) = lower(${name}) and (${exceptId ?? null}::uuid is null or id <> ${exceptId ?? null}::uuid)`;
  if (rows.length > 0) throw new AdminError(409, "Une catégorie porte déjà ce nom.");
}

export async function createCategory(raw: unknown, actor: Actor): Promise<AdminCategory> {
  const b = body(raw);
  const name = categoryName(b.name);
  const color = b.color === undefined ? "#6366f1" : categoryColor(b.color);
  await ensureCategoryNameFree(name);
  const rows = await getDb()`insert into categories (name, color) values (${name}, ${color}) returning id`;
  await logAdmin(actor, "category_create", { categoryId: rows[0].id, name });
  return oneCategory(rows[0].id as string);
}

export async function updateCategory(id: string, raw: unknown, actor: Actor): Promise<AdminCategory> {
  const current = await oneCategory(id);
  const b = body(raw);
  const name = b.name === undefined ? current.name : categoryName(b.name);
  const color = b.color === undefined ? current.color : categoryColor(b.color);
  if (name !== current.name) await ensureCategoryNameFree(name, id);
  if (b.confidential !== undefined && typeof b.confidential !== "boolean") throw new AdminError(400, "Le réglage « confidentiel » n'est pas valide.");
  const confidential = b.confidential === undefined ? current.confidential : b.confidential;
  if (name !== current.name || color !== current.color) {
    await getDb()`update categories set name = ${name}, color = ${color} where id = ${id}::uuid`;
    await logAdmin(actor, "category_update", { categoryId: id, from: current.name, to: name });
  }
  if (confidential !== current.confidential) {
    await getDb()`update categories set confidential = ${confidential} where id = ${id}::uuid`;
    await logAdmin(actor, "category_confidential", { categoryId: id, name, confidential });
  }
  return oneCategory(id);
}

export async function deleteCategory(id: string, actor: Actor): Promise<void> {
  const current = await oneCategory(id);
  if (current.filesCount > 0) {
    throw new AdminError(409, `Cette catégorie contient ${current.filesCount} fichier${current.filesCount > 1 ? "s" : ""} (corbeille comprise) : change d'abord leur catégorie.`);
  }
  await getDb()`delete from categories where id = ${id}::uuid`;
  await logAdmin(actor, "category_delete", { name: current.name });
}

// ---------- Thèmes ----------
export type AdminTheme = { id: string; name: string; uses: number };

export async function listThemes(): Promise<AdminTheme[]> {
  return (await getDb()`select t.id, t.name, (select count(*) from file_themes ft where ft.theme_id = t.id)::int as uses from themes t order by t.name_norm`) as AdminTheme[];
}
async function oneTheme(id: string): Promise<AdminTheme> {
  requireUuid(id, "Thème");
  const rows = (await getDb()`select t.id, t.name, (select count(*) from file_themes ft where ft.theme_id = t.id)::int as uses from themes t where t.id = ${id}::uuid`) as AdminTheme[];
  if (rows.length === 0) throw new AdminError(404, "Ce thème n'existe pas.");
  return rows[0];
}
function themeName(value: unknown): string {
  const name = clean(value);
  if (name.length < 2 || name.length > 60) throw new AdminError(400, "Le nom du thème doit avoir entre 2 et 60 caractères.");
  return name;
}

export async function renameTheme(id: string, raw: unknown, actor: Actor): Promise<AdminTheme> {
  const current = await oneTheme(id);
  const name = themeName(body(raw).name);
  if (name === current.name) return current;
  const clash = await getDb()`select id from themes where lower(btrim(name)) = lower(${name}) and id <> ${id}::uuid`;
  if (clash.length > 0) throw new AdminError(409, "Un thème porte déjà ce nom : utilise « Fusionner » pour les regrouper.");
  await getDb()`update themes set name = ${name} where id = ${id}::uuid`;
  await logAdmin(actor, "theme_update", { from: current.name, to: name });
  return oneTheme(id);
}

export async function deleteTheme(id: string, actor: Actor): Promise<void> {
  const current = await oneTheme(id);
  await getDb()`delete from themes where id = ${id}::uuid`; // les liens fichier-thème disparaissent avec lui
  await logAdmin(actor, "theme_delete", { name: current.name, uses: current.uses });
}

// Fusionne un thème dans un autre : les fichiers du premier passent au second, puis le premier est supprimé.
export async function mergeTheme(id: string, raw: unknown, actor: Actor): Promise<AdminTheme> {
  const from = await oneTheme(id);
  const intoId = clean(body(raw).intoId);
  if (intoId === id) throw new AdminError(400, "Choisis un autre thème pour la fusion.");
  const into = await oneTheme(intoId);
  await getDb().begin(async (tx) => {
    await tx`insert into file_themes (file_id, theme_id) select file_id, ${into.id}::uuid from file_themes where theme_id = ${id}::uuid on conflict do nothing`;
    await tx`delete from themes where id = ${id}::uuid`;
  });
  await logAdmin(actor, "theme_merge", { from: from.name, into: into.name, moved: from.uses });
  return oneTheme(into.id);
}

// ---------- Événements ----------
export type AdminEvent = { id: string; name: string; eventDate: string | null; uses: number };
type EvRow = { id: string; name: string; event_date: string | null; uses: number };
const toEvent = (r: EvRow): AdminEvent => ({ id: r.id, name: r.name, eventDate: r.event_date ? String(r.event_date).slice(0, 10) : null, uses: r.uses });

export async function listEvents(): Promise<AdminEvent[]> {
  const rows = (await getDb()`select e.id, e.name, to_char(e.event_date, 'YYYY-MM-DD') as event_date, (select count(*) from files f where f.event_id = e.id)::int as uses from events e order by e.event_date desc nulls last, e.name_norm`) as EvRow[];
  return rows.map(toEvent);
}
async function oneEvent(id: string): Promise<AdminEvent> {
  requireUuid(id, "Événement");
  const rows = (await getDb()`select e.id, e.name, to_char(e.event_date, 'YYYY-MM-DD') as event_date, (select count(*) from files f where f.event_id = e.id)::int as uses from events e where e.id = ${id}::uuid`) as EvRow[];
  if (rows.length === 0) throw new AdminError(404, "Cet événement n'existe pas.");
  return toEvent(rows[0]);
}

export async function updateEvent(id: string, raw: unknown, actor: Actor): Promise<AdminEvent> {
  const current = await oneEvent(id);
  const b = body(raw);
  let name = current.name;
  if (b.name !== undefined) {
    name = clean(b.name);
    if (name.length < 2 || name.length > 80) throw new AdminError(400, "Le nom de l'événement doit avoir entre 2 et 80 caractères.");
    if (name !== current.name) {
      const clash = await getDb()`select id from events where lower(btrim(name)) = lower(${name}) and id <> ${id}::uuid`;
      if (clash.length > 0) throw new AdminError(409, "Un événement porte déjà ce nom : utilise « Fusionner » pour les regrouper.");
    }
  }
  let date = current.eventDate;
  if (b.eventDate !== undefined) {
    if (b.eventDate === null || b.eventDate === "") date = null;
    else if (typeof b.eventDate === "string" && isValidDate(b.eventDate)) date = b.eventDate;
    else throw new AdminError(400, "La date doit être une vraie date au format AAAA-MM-JJ.");
  }
  if (name !== current.name || date !== current.eventDate) {
    await getDb()`update events set name = ${name}, event_date = ${date}::date where id = ${id}::uuid`;
    await logAdmin(actor, "event_update", { from: current.name, to: name });
  }
  return oneEvent(id);
}

export async function deleteEvent(id: string, actor: Actor): Promise<void> {
  const current = await oneEvent(id);
  await getDb()`delete from events where id = ${id}::uuid`; // les fichiers gardent tout le reste, sans événement
  await logAdmin(actor, "event_delete", { name: current.name, uses: current.uses });
}

export async function mergeEvent(id: string, raw: unknown, actor: Actor): Promise<AdminEvent> {
  const from = await oneEvent(id);
  const intoId = clean(body(raw).intoId);
  if (intoId === id) throw new AdminError(400, "Choisis un autre événement pour la fusion.");
  const into = await oneEvent(intoId);
  await getDb().begin(async (tx) => {
    await tx`update files set event_id = ${into.id}::uuid where event_id = ${id}::uuid`;
    await tx`delete from events where id = ${id}::uuid`;
  });
  await logAdmin(actor, "event_merge", { from: from.name, into: into.name, moved: from.uses });
  return oneEvent(into.id);
}
