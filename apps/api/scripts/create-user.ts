import { SQL } from "bun";

// Crée un compte (par défaut administrateur) : bun run create-user
// Le mot de passe est saisi sans s'afficher et n'est jamais enregistré en clair.
const url = process.env.DATABASE_URL;
if (!url) {
  console.error("DATABASE_URL est absente : renseigne-la dans apps/api/.env");
  process.exit(1);
}

const ROLES = ["admin", "contributor", "reader"] as const;
const roleNames: Record<string, string> = { admin: "administrateur", contributor: "contributeur", reader: "lecteur" };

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

const email = (await ask("E-mail : ")).trim().toLowerCase();
const name = (await ask("Nom affiché : ")).trim();
const roleAnswer = (await ask("Rôle (admin, contributor, reader) [admin] : ")).trim() || "admin";
const password = await ask("Mot de passe (8 caractères minimum) : ", true);
const confirm = await ask("Confirme le mot de passe : ", true);

const errors: string[] = [];
if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) errors.push("e-mail invalide");
if (!name) errors.push("nom vide");
if (!(ROLES as readonly string[]).includes(roleAnswer)) errors.push("rôle inconnu (admin, contributor ou reader)");
if (password.length < 8) errors.push("mot de passe trop court (8 caractères minimum)");
if (password !== confirm) errors.push("les deux mots de passe sont différents");
if (errors.length > 0) {
  console.error("Compte non créé : " + errors.join(", ") + ".");
  process.exit(1);
}

const sql = new SQL(url);
try {
  const hash = await Bun.password.hash(password);
  const inserted = await sql`insert into users (email, name, password_hash, role) values (${email}, ${name}, ${hash}, ${roleAnswer}::user_role) on conflict (email) do nothing returning id`;
  if (inserted.length === 0) {
    console.error(`Un compte existe déjà avec l'e-mail ${email}. Rien n'a été modifié.`);
    process.exitCode = 1;
  } else {
    console.log(`Compte créé : ${name} <${email}> (${roleNames[roleAnswer]}).`);
  }
} catch (err) {
  console.error("Échec :", err instanceof Error ? err.message : err);
  process.exitCode = 1;
} finally {
  await sql.close();
}
