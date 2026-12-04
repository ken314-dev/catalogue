import { SQL } from "bun";

// Change le mot de passe d'un compte existant (mot de passe oublié) : bun scripts/reset-password.ts
// Le mot de passe est saisi sans s'afficher et n'est jamais enregistré en clair.
const url = process.env.DATABASE_URL;
if (!url) {
  console.error("DATABASE_URL est absente : renseigne-la dans apps/api/.env");
  process.exit(1);
}

// Saisie : en terminal, lecture touche par touche (masquée pour le mot de passe) ; sinon lecture de lignes (tests automatiques).
const piped: string[] | null = process.stdin.isTTY ? null : (await Bun.stdin.text()).split(/\r?\n/);

function ask(question: string, hidden = false): Promise<string> {
  process.stdout.write(question);
  if (piped) {
    const line = piped.shift() ?? "";
    process.stdout.write("\n");
    return Promise.resolve(line);
  }
  return new Promise((resolve) => {
    const stdin = process.stdin;
    stdin.setRawMode(true);
    stdin.resume();
    stdin.setEncoding("utf8");
    let buffer = "";
    const onData = (chunk: string) => {
      for (const ch of chunk) {
        if (ch === "\r" || ch === "\n") {
          stdin.setRawMode(false);
          stdin.pause();
          stdin.off("data", onData);
          process.stdout.write("\n");
          return resolve(buffer);
        }
        if (ch === "\u0003") process.exit(130); // Ctrl+C
        if (ch === "\u007f" || ch === "\b") {
          if (buffer.length > 0) {
            buffer = buffer.slice(0, -1);
            process.stdout.write("\b \b");
          }
          continue;
        }
        buffer += ch;
        process.stdout.write(hidden ? "*" : ch);
      }
    };
    stdin.on("data", onData);
  });
}


const sql = new SQL(url);
try {
  const users = await sql`select email, name, role from users order by created_at`;
  if (users.length === 0) {
    console.error("Aucun compte n'existe : lance d'abord bun run create-user.");
    process.exit(1);
  }
  console.log("Comptes existants :");
  for (const u of users) console.log(`  - ${u.email} (${u.name}, ${u.role})`);
  const email = (await ask("E-mail du compte à réparer : ")).trim().toLowerCase();
  const password = await ask("Nouveau mot de passe (8 caractères minimum) : ", true);
  const confirm = await ask("Confirme le mot de passe : ", true);
  if (password.length < 8 || password !== confirm) {
    console.error("Mot de passe non modifié : 8 caractères minimum et les deux saisies doivent être identiques.");
    process.exit(1);
  }
  const hash = await Bun.password.hash(password);
  const updated = await sql`update users set password_hash = ${hash} where email = ${email} returning id`;
  if (updated.length === 0) {
    console.error(`Aucun compte avec l'e-mail ${email}. Rien n'a été modifié.`);
    process.exitCode = 1;
  } else {
    console.log(`Mot de passe changé pour ${email}. Tu peux te connecter.`);
  }
} catch (err) {
  console.error("Échec :", err instanceof Error ? err.message : err);
  process.exitCode = 1;
} finally {
  await sql.close();
}
