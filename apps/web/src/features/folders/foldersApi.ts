import { apiGet, apiPost } from "../../core/api";
import type { Folder } from "./types";

// La liste à plat des dossiers, et le nombre de fichiers qui ne sont dans aucun dossier.
export const listFolders = async () => apiGet<{ folders: Folder[]; unfiled: number }>("/folders");
export const createFolder = async (name: string, parentId: string | null) => (await apiPost<{ folder: Folder }>("/folders", { name, parentId })).folder;
