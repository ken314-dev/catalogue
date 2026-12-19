// Diagnostic 4 : que fait la base pendant que le test « mode intelligent » tourne ? Lecture seule.
// 1) Fenêtre PowerShell n°1, depuis apps\api :  bun scripts/diagnostic-attente.ts
// 2) Fenêtre n°2, depuis apps\api :  bun test tests/search.test.ts -t "mode intelligent" --timeout 120000
// Le script regarde l'activité de la base toutes les 4 s pendant 3 minutes, puis s'arrête tout seul (Ctrl C pour arrêter plus tôt).
import { getDb } from "../src/core/db";

const sql = getDb();
const started = Date.now();
let last = "";
console.log("Surveillance lancée : lance maintenant le test dans l'autre fenêtre.");
while (Date.now() - started < 180_000) {
  try {
    const rows = await sql`
      select pid, state, coalesce(wait_event_type, '-') as attente_type, coalesce(wait_event, '-') as attente,
             round(extract(epoch from now() - query_start))::int as depuis_s,
             cardinality(pg_blocking_pids(pid)) as bloque_par,
             left(regexp_replace(query, '\\s+', ' ', 'g'), 150) as requete
      from pg_stat_activity
      where datname = current_database() and pid <> pg_backend_pid() and state <> 'idle' and backend_type = 'client backend'
      order by query_start`;
    const text = rows.length === 0 ? "(aucune requête en cours)" : rows.map((r) => `pid ${r.pid} | ${r.state} | attente ${r.attente_type}/${r.attente} | depuis ${r.depuis_s} s | bloquée par ${r.bloque_par} | ${r.requete}`).join("\n");
    const stamp = `[${Math.round((Date.now() - started) / 1000)} s]`;
    if (text !== last || rows.some((r) => Number(r.depuis_s) >= 5)) console.log(`${stamp}\n${text}`);
    last = text;
  } catch (err) {
    console.log("ERREUR :", (err as Error).message);
  }
  await new Promise((r) => setTimeout(r, 4000));
}
console.log("Fin de la surveillance.");
process.exit(0);
