import { apiGet, apiPost } from "../../core/api";
import type { Folder } from "./types";

export const listFolders = async () => (await apiGet<{ folders: Folder[] }>("/folders")).folders;
export const createFolder = async (name: string, parentId: string | null) => (await apiPost<{ folder: Folder }>("/folders", { name, parentId })).folder;
