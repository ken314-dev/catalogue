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

async function request<T>(method: "GET" | "POST" | "PUT" | "PATCH" | "DELETE", path: string, body?: unknown): Promise<T> {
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
export const apiPost = <T>(path: string, body?: unknown) => request<T>("POST", path, body);
export const apiPatch = <T>(path: string, body: unknown) => request<T>("PATCH", path, body);
export const apiPut = <T>(path: string, body?: unknown) => request<T>("PUT", path, body);
export const apiDelete = <T>(path: string) => request<T>("DELETE", path);

// Contenu brut d'une route authentifiée (le lecteur PDF récupère ainsi le fichier sans passer par un lien public).
export async function apiGetBytes(path: string): Promise<ArrayBuffer> {
  const token = getToken();
  const res = await fetch(`${API_URL}${path}`, { headers: token ? { Authorization: `Bearer ${token}` } : {} });
  if (!res.ok) {
    const data = await res.json().catch(() => null);
    if (res.status === 401 && token) onUnauthorized?.();
    throw new ApiError(res.status, (data as { error?: string } | null)?.error ?? `Erreur ${res.status}`);
  }
  return res.arrayBuffer();
}

// Variante qui renvoie aussi le code HTTP, pour les routes dont l'erreur (503...) porte une information utile.
export async function apiGetWithStatus<T>(path: string): Promise<{ status: number; body: T }> {
  const res = await fetch(`${API_URL}${path}`);
  return { status: res.status, body: (await res.json()) as T };
}

// Envoi d'un formulaire (fichier) avec suivi de progression : fetch ne sait pas le faire, XMLHttpRequest oui.
export function apiUpload<T>(path: string, form: FormData, onProgress?: (ratio: number) => void, method: "POST" | "PUT" = "POST"): Promise<T> {
  return new Promise((resolve, reject) => {
    const token = getToken();
    const xhr = new XMLHttpRequest();
    xhr.open(method, `${API_URL}${path}`);
    if (token) xhr.setRequestHeader("Authorization", `Bearer ${token}`);
    xhr.upload.onprogress = (e) => e.lengthComputable && onProgress?.(e.loaded / e.total);
    xhr.onload = () => {
      let data: unknown = null;
      try {
        data = JSON.parse(xhr.responseText);
      } catch {
        // réponse sans JSON : on utilise le message par défaut
      }
      if (xhr.status >= 200 && xhr.status < 300) return resolve(data as T);
      if (xhr.status === 401 && token) onUnauthorized?.();
      reject(new ApiError(xhr.status, (data as { error?: string } | null)?.error ?? `Erreur ${xhr.status}`));
    };
    xhr.onerror = () => reject(new ApiError(0, "Impossible de joindre l'API : vérifie qu'elle est lancée (bun run dev:api)."));
    xhr.send(form);
  });
}
