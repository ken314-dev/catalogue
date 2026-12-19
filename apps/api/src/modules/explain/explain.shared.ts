export class ExplainError extends Error {
  constructor(
    public status: 400 | 403 | 404 | 429 | 502 | 503,
    message: string,
  ) {
    super(message);
    this.name = "ExplainError";
  }
}

export const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

// Lit et contrôle { fileId, q } envoyés par la page Recherche.
export function readQuestion(raw: unknown): { fileId: string; q: string } {
  const b = raw && typeof raw === "object" ? (raw as Record<string, unknown>) : {};
  const fileId = typeof b.fileId === "string" ? b.fileId : "";
  const q = typeof b.q === "string" ? b.q.replace(/\s+/g, " ").trim() : "";
  if (!UUID.test(fileId)) throw new ExplainError(404, "Ce fichier n'existe plus.");
  if (q.length < 2 || q.length > 200) throw new ExplainError(400, "Écris d'abord une recherche d'au moins 2 caractères.");
  return { fileId, q };
}
