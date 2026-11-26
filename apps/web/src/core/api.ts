import { API_URL } from "./config";
import { getToken } from "./session";

// Seul point d'accès à l'API : toutes les fonctionnalités passent par ces fonctions.
// Le jeton de connexion est ajouté automatiquement.

export class ApiError extends Error {
  constructor(
    public status: number,
    message: string,
  ) {
    super(message);
    this.name = "ApiError";
  }
}

// Appelée quand l'API refuse une session qui existait (jeton expiré ou compte supprimé).
let onUnauthorized: (() => void) | null = null;
export function setUnauthorizedHandler(handler: (() => void) | null): void {
  onUnauthorized = handler;
}

async function request<T>(method: "GET" | "POST", path: string, body?: unknown): Promise<T> {
  const token = getToken();
  const res = await fetch(`${API_URL}${path}`, {
    method,
    headers: {
      ...(body !== undefined ? { "Content-Type": "application/json" } : {}),
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
    },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  const data = await res.json().catch(() => null);
  if (!res.ok) {
    if (res.status === 401 && token) onUnauthorized?.();
    throw new ApiError(res.status, (data as { error?: string } | null)?.error ?? `Erreur ${res.status}`);
  }
  return data as T;
}

export const apiGet = <T>(path: string) => request<T>("GET", path);
export const apiPost = <T>(path: string, body: unknown) => request<T>("POST", path, body);

// Variante qui renvoie aussi le code HTTP, pour les routes dont l'erreur (503...) porte une information utile.
export async function apiGetWithStatus<T>(path: string): Promise<{ status: number; body: T }> {
  const res = await fetch(`${API_URL}${path}`);
  return { status: res.status, body: (await res.json()) as T };
}
