import { FolderOpen, Home, Search, ShieldCheck, Star, Trash2, type LucideIcon } from "lucide-react";
import type { Role } from "../features/auth";

// TOUS les menus du site sont ici : ajouter, retirer, renommer ou réordonner une ligne suffit.
export type NavItem = {
  to: string; // adresse de la page
  label: string; // texte du menu
  subtitle?: string; // phrase sous le titre de la page (la page peut la remplacer)
  shortLabel?: string; // texte plus court pour la barre du bas (facultatif)
  icon: LucideIcon;
  mobile: boolean; // visible dans la barre du bas sur téléphone (sinon : dans le menu « Plus »)
  roles?: Role[]; // rôles autorisés (absent = tout le monde)
};

export const navItems: NavItem[] = [
  { to: "/", label: "Accueil", icon: Home, mobile: true },
  { to: "/bibliotheque", label: "Bibliothèque", subtitle: "Tous les fichiers", icon: FolderOpen, mobile: true },
  { to: "/recherche", label: "Recherche", subtitle: "Métadonnées, contenu des documents ou phrase libre", icon: Search, mobile: true },
  { to: "/favoris", label: "Favoris", subtitle: "Les fichiers que tu as mis de côté", icon: Star, mobile: true },
  { to: "/corbeille", label: "Corbeille", subtitle: "Les fichiers supprimés", icon: Trash2, mobile: false, roles: ["admin", "contributor"] },
  { to: "/administration", label: "Administration", subtitle: "Catégories, utilisateurs et dossiers", icon: ShieldCheck, mobile: false, roles: ["admin"] },
];

// Menus visibles pour un rôle donné.
export function navItemsFor(role: Role): NavItem[] {
  return navItems.filter((item) => !item.roles || item.roles.includes(role));
}
