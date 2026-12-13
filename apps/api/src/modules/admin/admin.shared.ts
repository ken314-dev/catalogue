import { getDb } from "../../core/db";

// Erreur « attendue » de l'administration : son message est destiné à l'administrateur.
export class AdminError extends Error {
  constructor(
    public status: 400 | 403 | 404 | 409,
    message: string,
  ) {
    super(message);
    this.name = "AdminError";
  }
}

export const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
export const requireUuid = (id: string, what: string): string => {
  if (!UUID.test(id)) throw new AdminError(404, `${what} introuvable.`);
  return id;
};

export const body = (raw: unknown): Record<string, unknown> => (raw && typeof raw === "object" ? (raw as Record<string, unknown>) : {});
export const clean = (value: unknown): string => (typeof value === "string" ? value.replace(/\s+/g, " ").trim() : "");

export type Actor = { id: string };

// Journal des actions d'administration (activity_log). Une panne du journal ne doit jamais bloquer l'action.
export async function logAdmin(actor: Actor, action: string, detail: Record<string, unknown>): Promise<void> {
  await getDb()`insert into activity_log (user_id, action, detail) values (${actor.id}::uuid, ${action}, ${JSON.stringify(detail)}::jsonb)`.catch((err: unknown) => console.error("journal :", err));
}
