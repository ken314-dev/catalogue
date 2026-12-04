// Interface publique de la fonctionnalité : seul ce fichier est importé par le reste du site.
export { FolderPicker } from "./FolderPicker";
export { NewFolderForm } from "./NewFolderForm";
export { childrenOf, deepFileCount, flattenTree, pathLabel, pathOf, selfAndDescendants } from "./folderTree";
export { DestinationDialog } from "./DestinationDialog";
export { useFolders } from "./useFolders";
export type { Folder } from "./types";
export { deleteFolder, folderImpact, updateFolder } from "./foldersApi";
