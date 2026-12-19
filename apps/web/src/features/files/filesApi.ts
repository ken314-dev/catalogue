import { apiDelete, apiGet, apiGetBytes, apiPatch, apiPost, apiPut, apiUpload } from "../../core/api";
import type { FileFilters, FileRecord, FileSort, HomeStats, KindCounts } from "./types";

// Taille maximale annoncée dans l'interface (l'API reste seule juge : MAX_UPLOAD_MB dans apps/api/.env).
export const MAX_UPLOAD_MB = 50;
export const DOCUMENT_EXTENSIONS = ["pdf", "doc", "docx", "odt", "rtf", "txt", "md", "xls", "xlsx", "ods", "csv", "ppt", "pptx", "odp"];
export const ACCEPTED_EXTENSIONS = [...DOCUMENT_EXTENSIONS, "mp3", "m4a", "wav", "ogg", "aac", "jpg", "jpeg", "png", "webp", "gif"];

export type UploadFields = {
  title: string;
  folderId: string | null;
  description: string;
  categoryId: string;
  themeIds: string[];
  eventId: string | null;
  docDate: string;
};

export function uploadFile(file: File, fields: UploadFields, onProgress: (ratio: number) => void, thumbnail?: Blob | null): Promise<{ file: FileRecord }> {
  const form = new FormData();
  form.append("file", file);
  if (fields.title.trim()) form.append("title", fields.title.trim());
  if (fields.description.trim()) form.append("description", fields.description.trim());
  form.append("categoryId", fields.categoryId);
  if (fields.folderId) form.append("folderId", fields.folderId);
  form.append("themeIds", JSON.stringify(fields.themeIds));
  if (fields.eventId) form.append("eventId", fields.eventId);
  if (fields.docDate) form.append("docDate", fields.docDate);
  if (thumbnail) form.append("thumbnail", thumbnail, "miniature.jpg");
  return apiUpload("/files", form, onProgress);
}

// Lien temporaire (5 minutes) pour ouvrir ou télécharger un fichier.
export const getFileUrl = (id: string, download = false) => apiGet<{ url: string; expiresIn: number }>(`/files/${id}/url${download ? "?download=1" : ""}`);

// Ouvre un fichier dans un nouvel onglet, ou le télécharge. La fenêtre est ouverte tout de suite (pendant le clic)
// pour ne pas être bloquée par le navigateur, puis dirigée vers le lien temporaire.
export async function openFile(id: string, download = false): Promise<void> {
  const tab = download ? null : window.open("about:blank", "_blank");
  try {
    const { url } = await getFileUrl(id, download);
    if (tab) tab.location.href = url;
    else window.location.href = url;
  } catch (err) {
    tab?.close();
    throw err;
  }
}

// Une page de la bibliothèque : les fichiers qui correspondent aux critères, et leur nombre total.
export function listFiles(filters: FileFilters, sort: FileSort, limit: number, offset: number): Promise<{ files: FileRecord[]; total: number; counts: KindCounts }> {
  const qs = new URLSearchParams({ sort, limit: String(limit), offset: String(offset) });
  const map: Record<string, string | undefined> = { q: filters.q, kind: filters.kind, categoryId: filters.categoryId, eventId: filters.eventId, themeId: filters.themeId, folder: filters.folder, from: filters.from, to: filters.to, favorite: filters.favorite ? "1" : undefined };
  for (const [k, v] of Object.entries(map)) if (v) qs.set(k, v);
  return apiGet(`/files?${qs}`);
}

export const getStats = () => apiGet<HomeStats>("/files/stats");

// Ce qu'on peut changer sur la fiche d'un fichier : seuls les champs présents sont modifiés.
// folderId, eventId, docDate et description acceptent null (ou "" pour la description) pour être vidés ; themeIds remplace la liste.
export type FilePatch = { title?: string; folderId?: string | null; description?: string | null; categoryId?: string; eventId?: string | null; themeIds?: string[]; docDate?: string | null; confidential?: boolean };

// Modifie la fiche d'un fichier (nom, dossier, catégorie, thèmes, événement, date, description).
export const updateFile = async (id: string, patch: FilePatch) => (await apiPatch<{ file: FileRecord }>(`/files/${id}`, patch)).file;

// Met un fichier à la corbeille.
export const trashFile = (id: string) => apiDelete<{ ok: true }>(`/files/${id}`);

// Déplace ou met à la corbeille plusieurs fichiers ; `skipped` : ceux que la personne n'a pas le droit de toucher.
export const bulkFiles = (ids: string[], action: "move" | "trash", folderId?: string | null) => apiPost<{ done: number; skipped: number }>("/files/bulk", { ids, action, folderId });

// Ajoute ou retire un fichier de MES favoris.
export const setFavorite = (id: string, on: boolean) => (on ? apiPut<{ favorite: boolean }>(`/files/${id}/favorite`) : apiDelete<{ favorite: boolean }>(`/files/${id}/favorite`));

// Envoie la miniature (JPEG) d'un ancien PDF ou d'une ancienne photo qui n'en a pas encore.
export function uploadThumbnail(id: string, thumbnail: Blob): Promise<{ ok: true }> {
  const form = new FormData();
  form.append("thumbnail", thumbnail, "miniature.jpg");
  return apiUpload(`/files/${id}/thumbnail`, form, undefined, "PUT");
}

// Page d'aperçu d'un fichier.
export const filePagePath = (id: string) => `/bibliotheque/fichier/${id}`;

// La fiche complète d'un fichier (404 s'il n'existe plus ou s'il est à la corbeille).
export const getFile = async (id: string) => (await apiGet<{ file: FileRecord }>(`/files/${id}`)).file;

// Octets d'un PDF, relayés par l'API (le lecteur les affiche avec pdf.js).
export const getFileBytes = (id: string, log = true) => apiGetBytes(`/files/${id}/content${log ? "" : "?log=0"}`);
