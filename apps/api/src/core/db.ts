import { SQL } from "bun";
import { env } from "./env";

let client: SQL | null = null;

// Seul point d'accès à la base : toutes les fonctionnalités passent par getDb().
// La connexion est créée au premier usage, ce qui permet à l'API de démarrer sans base configurée.
export function getDb(): SQL {
  if (!env.DATABASE_URL) {
    throw new DatabaseNotConfiguredError();
  }
  client ??= new SQL(env.DATABASE_URL);
  return client;
}

export class DatabaseNotConfiguredError extends Error {
  constructor() {
    super("DATABASE_URL est absente : renseigne-la dans apps/api/.env");
    this.name = "DatabaseNotConfiguredError";
  }
}
