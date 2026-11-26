// Réglages du site, modifiables en un seul endroit.
export const APP_NAME = "Catalogue B.Nz";
export const USER_PREVIEW = { name: "Kenis", role: "Administrateur" }; // remplacé par la vraie session à l'étape de connexion
export const API_URL: string = import.meta.env.VITE_API_URL ?? "http://localhost:3000";
