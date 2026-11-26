// Interface publique du module : seul ce fichier est importé par le reste de l'API.
export { authRoutes } from "./auth.routes";
export { requireAuth, requireRole } from "./auth.middleware";
export type { AuthUser, Role } from "./auth.types";
