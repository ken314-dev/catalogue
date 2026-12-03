// Règles sur les fichiers acceptés : type détecté, extensions connues, vérification du contenu.
export type FileKind = "document" | "audio" | "image";

export const DOCX_MIME = "application/vnd.openxmlformats-officedocument.wordprocessingml.document";
const XLSX_MIME = "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet";
const PPTX_MIME = "application/vnd.openxmlformats-officedocument.presentationml.presentation";

// Formats de documents acceptés : le type enregistré est celui de l'extension (les navigateurs annoncent parfois un type faux,
// par exemple un .csv comme du Excel sous Windows). Les fichiers avec macros (xlsm, docm...) et les exécutables ne sont pas acceptés.
export const DOCUMENT_TYPES: Record<string, string> = {
  pdf: "application/pdf",
  doc: "application/msword",
  docx: DOCX_MIME,
  odt: "application/vnd.oasis.opendocument.text",
  rtf: "application/rtf",
  txt: "text/plain",
  md: "text/markdown",
  xls: "application/vnd.ms-excel",
  xlsx: XLSX_MIME,
  ods: "application/vnd.oasis.opendocument.spreadsheet",
  csv: "text/csv",
  ppt: "application/vnd.ms-powerpoint",
  pptx: PPTX_MIME,
  odp: "application/vnd.oasis.opendocument.presentation",
};

const BY_EXTENSION: Record<string, { kind: FileKind; mime: string }> = {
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
  const mime = declaredMime.toLowerCase();
  if (mime === REFUSED_IMAGE || ext === "svg") return null;
  // Un document est reconnu d'après son extension.
  if (DOCUMENT_TYPES[ext]) return { kind: "document", mime: DOCUMENT_TYPES[ext] };
  if (mime === "application/pdf") return { kind: "document", mime };
  if (mime.startsWith("audio/")) return { kind: "audio", mime };
  if (mime.startsWith("image/")) return { kind: "image", mime };
  // Type absent ou générique (certains navigateurs) : on se fie à l'extension.
  return BY_EXTENSION[ext] ?? null;
}

// Les formats récents (docx, xlsx, pptx) et OpenDocument sont des archives zip qui contiennent un fichier principal reconnaissable.
const ZIP_MARKERS: Record<string, string> = {
  [DOCX_MIME]: "word/document.xml",
  [XLSX_MIME]: "xl/workbook.xml",
  [PPTX_MIME]: "ppt/presentation.xml",
  "application/vnd.oasis.opendocument.text": "application/vnd.oasis.opendocument.text",
  "application/vnd.oasis.opendocument.spreadsheet": "application/vnd.oasis.opendocument.spreadsheet",
  "application/vnd.oasis.opendocument.presentation": "application/vnd.oasis.opendocument.presentation",
};
const OLD_OFFICE = new Set(["application/msword", "application/vnd.ms-excel", "application/vnd.ms-powerpoint"]);
const PLAIN_TEXT = new Set(["text/plain", "text/markdown", "text/csv"]);

// Vérifie que le contenu correspond au type annoncé (contre un fichier renommé).
export function contentMatches(kind: FileKind, mime: string, bytes: Uint8Array): boolean {
  const starts = (...sig: number[]) => sig.every((b, i) => bytes[i] === b);
  const text = () => Buffer.from(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const marker = ZIP_MARKERS[mime];
  if (marker) {
    if (!starts(0x50, 0x4b, 0x03, 0x04) || !text().includes(marker)) return false;
    // Un fichier Office récent qui contient des macros n'est pas accepté.
    return !text().includes("vbaProject.bin");
  }
  if (OLD_OFFICE.has(mime)) return starts(0xd0, 0xcf, 0x11, 0xe0, 0xa1, 0xb1, 0x1a, 0xe1);
  if (mime === "application/rtf") return starts(0x7b, 0x5c, 0x72, 0x74, 0x66); // {\rtf
  if (PLAIN_TEXT.has(mime)) {
    // Texte lisible : pas d'octets nuls (sauf texte UTF-16 annoncé par son en-tête).
    if (starts(0xff, 0xfe) || starts(0xfe, 0xff)) return true;
    return !bytes.subarray(0, 8192).includes(0);
  }
  if (kind === "document") return starts(0x25, 0x50, 0x44, 0x46); // %PDF
  if (mime === "image/jpeg") return starts(0xff, 0xd8, 0xff);
  if (mime === "image/png") return starts(0x89, 0x50, 0x4e, 0x47);
  return true; // autres formats : on fait confiance au type
}

// Seuls les PDF, les images et les audios s'affichent dans le navigateur ; tout le reste se télécharge.
export function isViewableInBrowser(mime: string): boolean {
  return mime === "application/pdf" || mime.startsWith("image/") || mime.startsWith("audio/");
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
