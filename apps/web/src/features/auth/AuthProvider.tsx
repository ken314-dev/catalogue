import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from "react";
import { ApiError, apiGet, apiPost, setUnauthorizedHandler } from "../../core/api";
import { clearToken, getToken, setToken } from "../../core/session";
import type { User } from "./types";

type AuthState = { status: "loading" } | { status: "anonymous" } | { status: "authenticated"; user: User };
type AuthContextValue = { state: AuthState; login: (email: string, password: string) => Promise<void>; logout: () => void };

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [state, setState] = useState<AuthState>(() => (getToken() ? { status: "loading" } : { status: "anonymous" }));

  const logout = useCallback(() => {
    clearToken();
    setState({ status: "anonymous" });
  }, []);

  // Au chargement du site : si un jeton existe, on demande à l'API qui est connecté.
  useEffect(() => {
    if (!getToken()) return;
    let cancelled = false;
    apiGet<{ user: User }>("/auth/me")
      .then(({ user }) => !cancelled && setState({ status: "authenticated", user }))
      .catch((err) => {
        if (cancelled) return;
        // Jeton refusé : on l'efface. API injoignable : on le garde, la personne pourra réessayer.
        if (err instanceof ApiError && err.status === 401) clearToken();
        setState({ status: "anonymous" });
      });
    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    setUnauthorizedHandler(logout);
    return () => setUnauthorizedHandler(null);
  }, [logout]);

  const login = useCallback(async (email: string, password: string) => {
    const { token, user } = await apiPost<{ token: string; user: User }>("/auth/login", { email, password });
    setToken(token);
    setState({ status: "authenticated", user });
  }, []);

  const value = useMemo(() => ({ state, login, logout }), [state, login, logout]);
  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error("useAuth doit être utilisé dans un AuthProvider");
  return ctx;
}

// À utiliser dans les pages protégées : renvoie l'utilisateur connecté (jamais vide).
export function useUser(): User {
  const { state } = useAuth();
  if (state.status !== "authenticated") throw new Error("useUser doit être utilisé dans une page protégée");
  return state.user;
}
