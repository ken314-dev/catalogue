export type Role = "admin" | "contributor" | "reader";

// Ce que l'API sait d'un utilisateur connecté (jamais le mot de passe).
export type AuthUser = {
  id: string;
  email: string;
  name: string;
  role: Role;
};
