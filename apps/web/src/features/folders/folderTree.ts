import type { Folder } from "./types";

// Sous-dossiers directs d'un dossier (null : la racine).
export const childrenOf = (folders: Folder[], parentId: string | null) => folders.filter((f) => f.parentId === parentId);

// Chemin complet d'un dossier, du premier niveau jusqu'à lui. Vide si le dossier est inconnu.
export function pathOf(folders: Folder[], id: string | null): Folder[] {
  const path: Folder[] = [];
  let current = id ? folders.find((f) => f.id === id) : undefined;
  while (current && path.length < 20) {
    path.unshift(current);
    const parentId: string | null = current.parentId;
    current = parentId ? folders.find((f) => f.id === parentId) : undefined;
  }
  return path;
}

// "Rapports / 2026" : le chemin écrit en toutes lettres.
export const pathLabel = (folders: Folder[], id: string | null) => pathOf(folders, id).map((f) => f.name).join(" / ");

// Nombre de fichiers d'un dossier et de tous ses sous-dossiers.
export function deepFileCount(folders: Folder[], id: string): number {
  const self = folders.find((f) => f.id === id);
  return (self?.fileCount ?? 0) + childrenOf(folders, id).reduce((sum, child) => sum + deepFileCount(folders, child.id), 0);
}
