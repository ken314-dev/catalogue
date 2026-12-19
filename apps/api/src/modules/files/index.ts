// Interface publique du module : seul ce fichier est importé par le reste de l'API.
export { filesRoutes } from "./files.routes";
export { trashRoutes } from "./trash.routes";
export { thumbRoutes } from "./thumbs.routes";
export { getFilesByIds, listFiles } from "./files.service";
export type { FileFilters, FileRecord, KindCounts } from "./files.service";
