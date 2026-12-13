import { SQL } from "bun";

// Affiche tous les comptes (e-mail, nom, statut, date de création) : bun scripts/list-users.ts
// Les mots de passe ne sont jamais lus. Option : --sans-tests masque les comptes de test (@catalogue.test).
const url = process.env.DATABASE_URL;
if (!url) {
  console.error("DATABASE_URL est absente : renseigne-la dans apps/api/.env");
  process.exit(1);
}

const roleNames: Record<string, string> = { admin: "administrateur", contributor: "contributeur", reader: "lecteur" };
const hideTests = process.argv.includes("--sans-tests");

const sql = new SQL(url);
try {
  const rows = (await sql`select email, name, role::text as role, created_at from users order by created_at`) as { email: string; name: string; role: string; created_at: Date | string }[];
  const shown = rows.filter((r) => !(hideTests && r.email.endsWith("@catalogue.test")));
  if (shown.length === 0) console.log("Aucun compte.");
  else {
    console.table(shown.map((r) => ({ email: r.email, nom: r.name, statut: roleNames[r.role] ?? r.role, cree_le: new Date(r.created_at).toISOString().slice(0, 10) })));
    console.log(`${shown.length} compte(s)${hideTests ? " (comptes de test masqués)" : ""}.`);
  }
} catch (err) {
  console.error("Impossible de lire les comptes :", err instanceof Error ? err.message : err);
  process.exitCode = 1;
} finally {
  await sql.close();
}
