import { getDb } from "../../core/db";
import type { FileKind } from "./files.rules";

// Les "jours" du catalogue sont ceux du Cameroun, pas ceux du serveur.
const TIMEZONE = "Africa/Douala";
const DAYS = 30;

export type KindStats = { total: number; thisMonth: number; days: number[]; opens: number[] }; // days : fichiers ajoutés par jour ; opens : fichiers de ce type ouverts par jour
export type HomeStats = {
  days: string[]; // les 30 derniers jours, du plus ancien au plus récent (AAAA-MM-JJ)
  kinds: Record<FileKind, KindStats>;
  consultations: number[]; // fichiers ouverts, jour par jour (même ordre que `days`)
  events: { id: string; name: string; eventDate: string | null; count: number }[];
};

// Les 30 derniers jours (aujourd'hui compris) au format AAAA-MM-JJ, dans le fuseau du catalogue.
function lastDays(): string[] {
  const fmt = new Intl.DateTimeFormat("en-CA", { timeZone: TIMEZONE, year: "numeric", month: "2-digit", day: "2-digit" });
  return Array.from({ length: DAYS }, (_, i) => fmt.format(new Date(Date.now() - (DAYS - 1 - i) * 86_400_000)));
}

export async function getHomeStats(): Promise<HomeStats> {
  const sql = getDb();
  const days = lastDays();
  const since = days[0];

  const totals = await sql`
    select kind::text as kind, count(*)::int as total,
           count(*) filter (where date_trunc('month', created_at at time zone ${TIMEZONE}) = date_trunc('month', now() at time zone ${TIMEZONE}))::int as this_month
    from files where deleted_at is null group by kind`;
  const perDay = await sql`
    select kind::text as kind, to_char(created_at at time zone ${TIMEZONE}, 'YYYY-MM-DD') as day, count(*)::int as n
    from files where deleted_at is null and (created_at at time zone ${TIMEZONE})::date >= ${since}::date group by 1, 2`;
  const opens = await sql`
    select to_char(a.created_at at time zone ${TIMEZONE}, 'YYYY-MM-DD') as day, f.kind::text as kind, count(*)::int as n
    from activity_log a join files f on f.id = a.file_id
    where a.action = 'open' and (a.created_at at time zone ${TIMEZONE})::date >= ${since}::date group by 1, 2`;
  const events = await sql`
    select e.id, e.name, e.event_date::text as event_date, count(f.id)::int as n
    from events e join files f on f.event_id = e.id and f.deleted_at is null
    group by e.id order by max(f.created_at) desc limit 3`;

  const kinds = {} as Record<FileKind, KindStats>;
  for (const kind of ["document", "audio", "image"] as FileKind[]) {
    const t = (totals as { kind: string; total: number; this_month: number }[]).find((r) => r.kind === kind);
    kinds[kind] = {
      total: t?.total ?? 0,
      thisMonth: t?.this_month ?? 0,
      days: days.map((d) => (perDay as { kind: string; day: string; n: number }[]).find((r) => r.kind === kind && r.day === d)?.n ?? 0),
      opens: days.map((d) => (opens as { day: string; kind: string; n: number }[]).find((r) => r.kind === kind && r.day === d)?.n ?? 0),
    };
  }
  return {
    days,
    kinds,
    consultations: days.map((d) => (opens as { day: string; n: number }[]).filter((r) => r.day === d).reduce((sum, r) => sum + r.n, 0)),
    events: (events as { id: string; name: string; event_date: string | null; n: number }[]).map((e) => ({ id: e.id, name: e.name, eventDate: e.event_date, count: e.n })),
  };
}
