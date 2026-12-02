import { S3Client } from "bun";
import { env } from "./env";

let client: S3Client | null = null;

export class StorageNotConfiguredError extends Error {
  constructor() {
    super("Le stockage n'est pas configuré : renseigne les variables S3_* dans apps/api/.env");
    this.name = "StorageNotConfiguredError";
  }
}

// Seul point d'accès au stockage des fichiers : toutes les fonctionnalités passent par getStorage().
// Le client est créé au premier usage, ce qui permet à l'API de démarrer sans stockage configuré.
export function getStorage(): S3Client {
  const { S3_ENDPOINT, S3_BUCKET, S3_ACCESS_KEY_ID, S3_SECRET_ACCESS_KEY, S3_REGION } = env;
  if (!S3_ENDPOINT || !S3_BUCKET || !S3_ACCESS_KEY_ID || !S3_SECRET_ACCESS_KEY) throw new StorageNotConfiguredError();
  client ??= new S3Client({ endpoint: S3_ENDPOINT, bucket: S3_BUCKET, accessKeyId: S3_ACCESS_KEY_ID, secretAccessKey: S3_SECRET_ACCESS_KEY, region: S3_REGION });
  return client;
}
