import { FolderOpen, Home, Search, ShieldCheck, Star, Trash2, type LucideIcon } from "lucide-react";
import type { Role } from "../features/auth";

// TOUS les menus du site sont ici : ajouter, retirer, renommer ou réordonner une ligne suffit.
export type NavItem = {
  to: string; // adresse de la page
  label: string; // texte du menu
  shortLabel?: string; // texte plus court pour la barre du bas (facultatif)
  icon: LucideIcon;
  mobile: boolean; // visible dans la barre du bas sur téléphone
  roles?: Role[]; // rôles autorisés (absent = tout le monde)
};

export const navItems: NavItem[] = [
  { to: "/", label: "Accueil", icon: Home, mobile: true },
  { to: "/bibliotheque", label: "Bibliothèque", icon: FolderOpen, mobile: true },
  { to: "/recherche", label: "Recherche", icon: Search, mobile: true },
  { to: "/favoris", label: "Favoris", icon: Star, mobile: true },
  { to: "/corbeille", label: "Corbeille", icon: Trash2, mobile: false, roles: ["admin", "contributor"] },
  { to: "/administration", label: "Administration", shortLabel: "Admin", icon: ShieldCheck, mobile: true, roles: ["admin"] },
];

// Menus visibles pour un rôle donné.
export function navItemsFor(role: Role): NavItem[] {
  return navItems.filter((item) => !item.roles || item.roles.includes(role));
}
