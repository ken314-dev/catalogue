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

// Tous les dossiers dans l'ordre d'affichage de l'arbre (chaque dossier suivi de ses sous-dossiers), avec leur niveau (0 : premier niveau).
export function flattenTree(folders: Folder[]): { folder: Folder; depth: number }[] {
  const out: { folder: Folder; depth: number }[] = [];
  const walk = (parentId: string | null, depth: number) => {
    for (const folder of childrenOf(folders, parentId)) {
      out.push({ folder, depth });
      if (depth < 8) walk(folder.id, depth + 1);
    }
  };
  walk(null, 0);
  return out;
}

// Un dossier et tous ses sous-dossiers (à tous les niveaux) : sert à interdire de déplacer un dossier dans l'un d'eux.
export function selfAndDescendants(folders: Folder[], id: string): Set<string> {
  const ids = new Set<string>([id]);
  let grew = true;
  while (grew) {
    grew = false;
    for (const f of folders) if (f.parentId && ids.has(f.parentId) && !ids.has(f.id)) (ids.add(f.id), (grew = true));
  }
  return ids;
}
