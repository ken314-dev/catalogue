import { getDb } from "../../core/db";

export type Category = { id: string; name: string; color: string };
export type Theme = { id: string; name: string; uses: number };
export type ThemeSuggestion = Theme & { score: number };
export type CatalogEvent = { id: string; name: string; eventDate: string | null };

// Erreur "attendue" : son message est destiné à la personne qui utilise le site.
export class CatalogError extends Error {
  constructor(
    public status: 400 | 404,
    message: string,
  ) {
    super(message);
    this.name = "CatalogError";
  }
}

// Espaces superflus retirés, une seule espace entre les mots.
export const cleanName = (value: unknown): string => (typeof value === "string" ? value.replace(/\s+/g, " ").trim() : "");

// Une vraie date au format AAAA-MM-JJ (le 31 février est refusé).
export function isValidDate(value: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const d = new Date(`${value}T00:00:00Z`);
  const year = d.getUTCFullYear();
  return !Number.isNaN(d.getTime()) && d.toISOString().slice(0, 10) === value && year >= 1900 && year <= 2100;
}

type ThemeRow = { id: string; name: string; uses: number };
type EventRow = { id: string; name: string; event_date: string | null };
const toEvent = (r: EventRow): CatalogEvent => ({ id: r.id, name: r.name, eventDate: r.event_date });

export async function listCategories(): Promise<Category[]> {
  const rows = await getDb()`select id, name, color from categories order by (lower(name) = 'autre'), name`;
  return rows as Category[];
}

// Thèmes dont le nom contient la saisie (sans tenir compte des accents) ou lui ressemble ; sans saisie, les plus utilisés.
export async function searchThemes(query: string, limit: number): Promise<Theme[]> {
  const sql = getDb();
  const q = cleanName(query);
  const rows = q
    ? await sql`
        select t.id, t.name, (select count(*) from file_themes ft where ft.theme_id = t.id)::int as uses
        from themes t, (select lower(public.f_unaccent(${q}::text)) as n) s
        where strpos(t.name_norm, s.n) > 0 or public.word_similarity(s.n, t.name_norm) >= 0.5
        order by (strpos(t.name_norm, s.n) = 1) desc, public.word_similarity(s.n, t.name_norm) desc, uses desc, t.name
        limit ${limit}`
    : await sql`
        select t.id, t.name, (select count(*) from file_themes ft where ft.theme_id = t.id)::int as uses
        from themes t order by uses desc, t.name limit ${limit}`;
  return (rows as ThemeRow[]).map((r) => ({ id: r.id, name: r.name, uses: r.uses }));
}

// Crée un thème, ou renvoie celui qui existe déjà avec ce nom (aux majuscules près).
export async function createTheme(rawName: unknown): Promise<{ theme: Theme; created: boolean }> {
  const name = cleanName(rawName);
  if (name.length < 2) throw new CatalogError(400, "Le nom du thème doit avoir au moins 2 caractères.");
  if (name.length > 60) throw new CatalogError(400, "Le nom du thème est trop long (60 caractères maximum).");
  const sql = getDb();
  const inserted = await sql`insert into themes (name) values (${name}) on conflict do nothing returning id, name`;
  if (inserted.length > 0) return { theme: { id: inserted[0].id, name: inserted[0].name, uses: 0 }, created: true };
  const rows = await sql`
    select t.id, t.name, (select count(*) from file_themes ft where ft.theme_id = t.id)::int as uses
    from themes t where lower(btrim(t.name)) = lower(${name}) limit 1`;
  if (rows.length === 0) throw new CatalogError(400, "Ce thème n'a pas pu être créé.");
  return { theme: rows[0] as ThemeRow, created: false };
}

// Suggestions de thèmes déjà utilisés dont le nom apparaît dans le texte (titre + description).
// Étape 10 : cette fonction passera à une comparaison de sens (embeddings) sans changer l'API.
export async function suggestThemes(text: string, limit: number): Promise<ThemeSuggestion[]> {
  const t = text.replace(/\s+/g, " ").trim().slice(0, 1000);
  if (t.length < 3) return [];
  const rows = await getDb()`
    select t.id, t.name, (select count(*) from file_themes ft where ft.theme_id = t.id)::int as uses,
           public.strict_word_similarity(t.name_norm, s.n) as score
    from themes t, (select lower(public.f_unaccent(${t}::text)) as n) s
    where length(t.name_norm) >= 3 and public.strict_word_similarity(t.name_norm, s.n) >= 0.6
    order by score desc, uses desc, t.name
    limit ${limit}`;
  return (rows as (ThemeRow & { score: number })[]).map((r) => ({ id: r.id, name: r.name, uses: r.uses, score: Number(Number(r.score).toFixed(2)) }));
}

// Événements dont le nom contient la saisie ou lui ressemble ; sans saisie, les plus récents.
export async function searchEvents(query: string, limit: number): Promise<CatalogEvent[]> {
  const sql = getDb();
  const q = cleanName(query);
  const rows = q
    ? await sql`
        select e.id, e.name, e.event_date::text as event_date
        from events e, (select lower(public.f_unaccent(${q}::text)) as n) s
        where strpos(e.name_norm, s.n) > 0 or public.word_similarity(s.n, e.name_norm) >= 0.5
        order by (strpos(e.name_norm, s.n) = 1) desc, public.word_similarity(s.n, e.name_norm) desc, e.event_date desc nulls last, e.name
        limit ${limit}`
    : await sql`select e.id, e.name, e.event_date::text as event_date from events e order by e.event_date desc nulls last, e.name limit ${limit}`;
  return (rows as EventRow[]).map(toEvent);
}

// Crée un événement, ou renvoie celui qui existe déjà avec ce nom.
export async function createEvent(rawName: unknown, rawDate: unknown): Promise<{ event: CatalogEvent; created: boolean }> {
  const name = cleanName(rawName);
  if (name.length < 2) throw new CatalogError(400, "Le nom de l'événement doit avoir au moins 2 caractères.");
  if (name.length > 120) throw new CatalogError(400, "Le nom de l'événement est trop long (120 caractères maximum).");
  const date = typeof rawDate === "string" && rawDate.trim() ? rawDate.trim() : null;
  if (date && !isValidDate(date)) throw new CatalogError(400, "La date de l'événement n'est pas valide.");
  const sql = getDb();
  const inserted = await sql`insert into events (name, event_date) values (${name}, ${date}::date) on conflict do nothing returning id, name, event_date::text as event_date`;
  if (inserted.length > 0) return { event: toEvent(inserted[0] as EventRow), created: true };
  const rows = await sql`select e.id, e.name, e.event_date::text as event_date from events e where lower(btrim(e.name)) = lower(${name}) limit 1`;
  if (rows.length === 0) throw new CatalogError(400, "Cet événement n'a pas pu être créé.");
  return { event: toEvent(rows[0] as EventRow), created: false };
}

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export async function getTheme(id: string): Promise<Theme> {
  if (!UUID.test(id)) throw new CatalogError(404, "Thème introuvable.");
  const rows = await getDb()`select t.id, t.name, (select count(*) from file_themes ft where ft.theme_id = t.id)::int as uses from themes t where t.id = ${id}::uuid`;
  if (rows.length === 0) throw new CatalogError(404, "Thème introuvable.");
  return rows[0] as ThemeRow;
}

export async function getEvent(id: string): Promise<CatalogEvent> {
  if (!UUID.test(id)) throw new CatalogError(404, "Événement introuvable.");
  const rows = await getDb()`select e.id, e.name, e.event_date::text as event_date from events e where e.id = ${id}::uuid`;
  if (rows.length === 0) throw new CatalogError(404, "Événement introuvable.");
  return toEvent(rows[0] as EventRow);
}
