// Un dossier tel que renvoyé par l'API (liste à plat). fileCount : fichiers placés directement dedans.
export type Folder = { id: string; parentId: string | null; name: string; fileCount: number };
