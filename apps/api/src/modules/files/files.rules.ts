// Règles sur les fichiers acceptés : type détecté, extensions connues, vérification du contenu.
export type FileKind = "document" | "audio" | "image";

const BY_EXTENSION: Record<string, { kind: FileKind; mime: string }> = {
  pdf: { kind: "document", mime: "application/pdf" },
  mp3: { kind: "audio", mime: "audio/mpeg" },
  m4a: { kind: "audio", mime: "audio/mp4" },
  wav: { kind: "audio", mime: "audio/wav" },
  ogg: { kind: "audio", mime: "audio/ogg" },
  aac: { kind: "audio", mime: "audio/aac" },
  jpg: { kind: "image", mime: "image/jpeg" },
  jpeg: { kind: "image", mime: "image/jpeg" },
  png: { kind: "image", mime: "image/png" },
  webp: { kind: "image", mime: "image/webp" },
  gif: { kind: "image", mime: "image/gif" },
};

// Les images SVG sont refusées : elles peuvent contenir du code.
const REFUSED_IMAGE = "image/svg+xml";

export type Detected = { kind: FileKind; mime: string };

export function detectKind(fileName: string, declaredMime: string): Detected | null {
  const ext = fileName.split(".").pop()?.toLowerCase() ?? "";
  const known = BY_EXTENSION[ext];
  const mime = declaredMime.toLowerCase();
  if (mime === REFUSED_IMAGE || ext === "svg") return null;
  if (mime === "application/pdf") return { kind: "document", mime };
  if (mime.startsWith("audio/")) return { kind: "audio", mime };
  if (mime.startsWith("image/")) return { kind: "image", mime };
  // Type absent ou générique (certains navigateurs) : on se fie à l'extension.
  return known ?? null;
}

// Vérifie que le contenu correspond au type annoncé (contre un fichier renommé).
export function contentMatches(kind: FileKind, mime: string, bytes: Uint8Array): boolean {
  const starts = (...sig: number[]) => sig.every((b, i) => bytes[i] === b);
  if (kind === "document") return starts(0x25, 0x50, 0x44, 0x46); // %PDF
  if (mime === "image/jpeg") return starts(0xff, 0xd8, 0xff);
  if (mime === "image/png") return starts(0x89, 0x50, 0x4e, 0x47);
  return true; // autres formats : on fait confiance au type
}

// Nom de fichier sûr pour la clé de stockage (sans accents ni caractères spéciaux).
export function safeFileName(name: string): string {
  const cleaned = name
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .replace(/[^a-zA-Z0-9._-]+/g, "-")
    .replace(/^-+|-+$/g, "");
  return (cleaned || "fichier").slice(-120);
}
