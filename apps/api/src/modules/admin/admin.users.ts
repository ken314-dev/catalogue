import { getDb } from "../../core/db";
import { AdminError, body, clean, logAdmin, requireUuid, type Actor } from "./admin.shared";

export const ROLES = ["admin", "contributor", "reader"] as const;
type Role = (typeof ROLES)[number];
const isRole = (v: unknown): v is Role => typeof v === "string" && (ROLES as readonly string[]).includes(v);
const EMAIL = /^[^@\s]+@[^@\s]+\.[^@\s]+$/;

export type AdminUser = { id: string; email: string; name: string; role: Role; createdAt: string; disabled: boolean; filesCount: number };
type Row = { id: string; email: string; name: string; role: Role; created_at: Date | string; disabled_at: Date | string | null; files_count: number };
const toUser = (r: Row): AdminUser => ({ id: r.id, email: r.email, name: r.name, role: r.role, createdAt: new Date(r.created_at).toISOString(), disabled: r.disabled_at !== null, filesCount: r.files_count });

const SELECT = `u.id, u.email, u.name, u.role::text as role, u.created_at, u.disabled_at, (select count(*) from files f where f.uploaded_by = u.id and f.deleted_at is null)::int as files_count`;

export async function listUsers(): Promise<AdminUser[]> {
  const rows = (await getDb().unsafe(`select ${SELECT} from users u order by u.created_at`)) as Row[];
  return rows.map(toUser);
}

async function getUser(id: string): Promise<AdminUser> {
  requireUuid(id, "Compte");
  const rows = (await getDb().unsafe(`select ${SELECT} from users u where u.id = $1::uuid`, [id])) as Row[];
  if (rows.length === 0) throw new AdminError(404, "Ce compte n'existe pas.");
  return toUser(rows[0]);
}

function checkPassword(value: unknown): string {
  if (typeof value !== "string" || value.length < 8) throw new AdminError(400, "Le mot de passe doit avoir au moins 8 caractères.");
  if (value.length > 200) throw new AdminError(400, "Le mot de passe est trop long.");
  return value;
}

function checkName(value: unknown): string {
  const name = clean(value);
  if (name.length < 2 || name.length > 80) throw new AdminError(400, "Le nom doit avoir entre 2 et 80 caractères.");
  return name;
}

export async function createUser(raw: unknown, actor: Actor): Promise<AdminUser> {
  const b = body(raw);
  const email = clean(b.email);
  if (!EMAIL.test(email) || email.length > 200) throw new AdminError(400, "Cette adresse e-mail n'est pas valide.");
  const name = checkName(b.name);
  const role = b.role === undefined ? "reader" : b.role;
  if (!isRole(role)) throw new AdminError(400, "Rôle inconnu (admin, contributor ou reader).");
  const password = checkPassword(b.password);
  const sql = getDb();
  const taken = await sql`select 1 from users where lower(email) = lower(${email})`;
  if (taken.length > 0) throw new AdminError(409, "Un compte existe déjà avec cet e-mail.");
  const hash = await Bun.password.hash(password);
  const rows = await sql`insert into users (email, name, password_hash, role) values (${email}, ${name}, ${hash}, ${role}::user_role) returning id`;
  await logAdmin(actor, "user_create", { userId: rows[0].id, email, role });
  return getUser(rows[0].id as string);
}

// Il doit toujours rester un administrateur actif, sinon plus personne ne pourrait gérer le site.
async function otherActiveAdmins(excludeId: string): Promise<number> {
  const rows = await getDb()`select count(*)::int as n from users where role = 'admin' and disabled_at is null and id <> ${excludeId}::uuid`;
  return rows[0].n as number;
}

export async function updateUser(id: string, raw: unknown, actor: Actor): Promise<AdminUser> {
  const current = await getUser(id);
  const b = body(raw);
  const sql = getDb();
  const changes: string[] = [];
  const self = id === actor.id;

  const role = b.role === undefined ? current.role : b.role;
  if (!isRole(role)) throw new AdminError(400, "Rôle inconnu (admin, contributor ou reader).");
  const disabled = b.disabled === undefined ? current.disabled : b.disabled === true;
  if (b.disabled !== undefined && typeof b.disabled !== "boolean") throw new AdminError(400, "Valeur invalide pour « disabled ».");

  if (self && (role !== current.role || disabled)) throw new AdminError(400, "Tu ne peux pas changer ton propre rôle ni désactiver ton propre compte.");
  const losesAdmin = current.role === "admin" && !current.disabled && (role !== "admin" || disabled);
  if (losesAdmin && (await otherActiveAdmins(id)) === 0) throw new AdminError(400, "Il doit rester au moins un administrateur actif.");

  if (b.name !== undefined) {
    const name = checkName(b.name);
    if (name !== current.name) {
      await sql`update users set name = ${name} where id = ${id}::uuid`;
      changes.push("name");
    }
  }
  if (role !== current.role) {
    await sql`update users set role = ${role}::user_role where id = ${id}::uuid`;
    changes.push(`role:${current.role}>${role}`);
  }
  if (disabled !== current.disabled) {
    await sql`update users set disabled_at = ${disabled ? sql`now()` : null} where id = ${id}::uuid`;
    changes.push(disabled ? "disabled" : "enabled");
  }
  if (b.password !== undefined) {
    const hash = await Bun.password.hash(checkPassword(b.password));
    await sql`update users set password_hash = ${hash} where id = ${id}::uuid`;
    changes.push("password");
  }
  if (changes.length > 0) await logAdmin(actor, "user_update", { userId: id, email: current.email, changes });
  return getUser(id);
}
