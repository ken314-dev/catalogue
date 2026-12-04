import { apiDelete, apiGet, apiPatch, apiPost } from "../../core/api";
import type { Folder } from "./types";

// La liste à plat des dossiers, et le nombre de fichiers qui ne sont dans aucun dossier.
export const listFolders = async () => apiGet<{ folders: Folder[]; unfiled: number }>("/folders");
export const createFolder = async (name: string, parentId: string | null) => (await apiPost<{ folder: Folder }>("/folders", { name, parentId })).folder;

// Renomme un dossier et/ou le déplace (parentId null : à la racine). Seuls les champs fournis changent.
export const updateFolder = async (id: string, patch: { name?: string; parentId?: string | null }) => (await apiPatch<{ folder: Folder }>(`/folders/${id}`, patch)).folder;

// Ce que la suppression d'un dossier emporterait (pour la confirmation).
export const folderImpact = (id: string) => apiGet<{ name: string; subfolders: number; files: number }>(`/folders/${id}/impact`);

// Supprime un dossier et ses sous-dossiers ; leurs fichiers vont à la corbeille.
export const deleteFolder = (id: string) => apiDelete<{ deletedFolders: number; trashedFiles: number }>(`/folders/${id}`);
