import { Navigate, Outlet, useLocation } from "react-router-dom";
import { APP_NAME } from "../../core/config";
import { useAuth, useUser } from "./AuthProvider";
import type { Role } from "./types";

// Protège un groupe de pages : sans connexion, renvoie vers /connexion.
export function RequireAuth() {
  const { state } = useAuth();
  const location = useLocation();

  if (state.status === "loading") {
    return (
      <div className="flex min-h-dvh items-center justify-center" role="status" aria-label="Chargement">
        <p className="animate-pulse text-lg font-semibold text-muted">{APP_NAME}</p>
      </div>
    );
  }
  if (state.status === "anonymous") {
    return <Navigate to="/connexion" replace state={{ from: location.pathname }} />;
  }
  return <Outlet />;
}

// Protège des pages réservées à certains rôles (à placer dans une zone déjà protégée par RequireAuth).
export function RequireRole({ roles }: { roles: Role[] }) {
  const user = useUser();
  return roles.includes(user.role) ? <Outlet /> : <Navigate to="/" replace />;
}
