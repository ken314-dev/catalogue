import type { FileKind as UiKind } from "../../core/ui/fileKinds";

// Un fichier tel que renvoyé par l'API.
export type ApiFileKind = "document" | "audio" | "image";

export type FileRecord = {
  id: string;
  title: string;
  description: string | null;
  kind: ApiFileKind;
  mimeType: string;
  sizeBytes: number;
  originalName: string;
  docDate: string | null;
  folder: { id: string; name: string } | null;
  category: { id: string; name: string; color: string } | null;
  event: { id: string; name: string; eventDate: string | null } | null;
  themes: { id: string; name: string }[];
  uploadedBy: string | null; // qui a ajouté le fichier (le contributeur ne gère que les siens)
  uploadedByName: string | null;
  favorite: boolean; // dans MES favoris
  confidential: boolean; // jamais envoyé à une IA externe (par le fichier ou par sa catégorie)
  confidentialSelf: boolean; // réglage du fichier seul
  thumbUrl: string | null; // chemin signé de la miniature (à placer derrière l'adresse de l'API), ou null
  createdAt: string;
};

// Critères de la bibliothèque (voir GET /files dans l'API).
export type FileFilters = {
  q?: string;
  kind?: ApiFileKind;
  categoryId?: string;
  eventId?: string;
  themeId?: string;
  folder?: string; // identifiant d'un dossier, ou "root" pour les fichiers sans dossier
  from?: string;
  to?: string;
  favorite?: boolean; // seulement mes favoris
};
export type FileSort = "recent" | "title" | "date";

// Nombre de fichiers par type pour les critères en cours, type exclu (onglets de la bibliothèque).
export type KindCounts = { all: number; document: number; audio: number; image: number };

// Chiffres de l'accueil (voir GET /files/stats dans l'API).
export type KindStats = { total: number; thisMonth: number; days: number[]; opens: number[] };
export type HomeStats = {
  days: string[];
  kinds: Record<ApiFileKind, KindStats>;
  consultations: number[];
  events: { id: string; name: string; eventDate: string | null; count: number }[];
};

// L'API dit "document" et "image" ; l'interface dit "pdf" et "photo" (couleurs et icônes).
export const toUiKind = (kind: ApiFileKind): UiKind => (kind === "document" ? "pdf" : kind === "image" ? "photo" : "audio");

export function formatSize(bytes: number): string {
  if (bytes < 1024) return `${bytes} o`;
  if (bytes < 1024 * 1024) return `${Math.round(bytes / 1024)} Ko`;
  return `${(bytes / 1024 / 1024).toFixed(1).replace(".", ",")} Mo`;
}

// Titre proposé à partir du nom du fichier : "Compte_rendu_retraite.pdf" devient "Compte rendu retraite".
export function titleFromFileName(name: string): string {
  const cleaned = name.replace(/\.[^.]+$/, "").replace(/_+/g, " ").replace(/\s+/g, " ").trim();
  return cleaned.charAt(0).toUpperCase() + cleaned.slice(1);
}
