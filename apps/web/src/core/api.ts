import { API_URL } from "./config";

// Seul point d'accès à l'API : toutes les fonctionnalités passent par cette fonction.
export async function apiGet<T>(path: string): Promise<T> {
  const res = await fetch(`${API_URL}${path}`);
  if (!res.ok) throw new Error(`Erreur ${res.status}`);
  return (await res.json()) as T;
}

// Variante qui renvoie aussi le code HTTP, pour les routes dont l'erreur (503...) porte une information utile.
export async function apiGetWithStatus<T>(path: string): Promise<{ status: number; body: T }> {
  const res = await fetch(`${API_URL}${path}`);
  return { status: res.status, body: (await res.json()) as T };
}
