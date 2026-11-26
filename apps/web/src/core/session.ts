// Mémorise le jeton de connexion dans le navigateur (si le stockage est indisponible, il reste en mémoire pour la session).
const KEY = "catalogue.token";
let memoryToken: string | null = null;

export function getToken(): string | null {
  try {
    return localStorage.getItem(KEY) ?? memoryToken;
  } catch {
    return memoryToken;
  }
}

export function setToken(token: string): void {
  memoryToken = token;
  try {
    localStorage.setItem(KEY, token);
  } catch {
    // stockage indisponible : le jeton reste en mémoire
  }
}

export function clearToken(): void {
  memoryToken = null;
  try {
    localStorage.removeItem(KEY);
  } catch {
    // rien à faire
  }
}
