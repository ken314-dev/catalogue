import { apiDelete, apiGet, apiPost } from "../../core/api";
import type { FileRecord } from "../files";

// Un fichier de la corbeille (voir GET /trash dans l'API).
export type TrashItem = {
  id: string;
  title: string;
  kind: "document" | "audio" | "image";
  mimeType: string;
  sizeBytes: number;
  originalName: string;
  folderName: string | null; // dossier d'origine, s'il existe encore
  deletedAt: string;
  deletedBy: string | null;
};

export const listTrash = async () => (await apiGet<{ files: TrashItem[] }>("/trash")).files;
export const restoreFile = async (id: string) => (await apiPost<{ file: FileRecord }>(`/trash/${id}/restore`)).file;
export const purgeFile = (id: string) => apiDelete<{ ok: true }>(`/trash/${id}`);
export const emptyTrash = () => apiDelete<{ deleted: number }>("/trash");
