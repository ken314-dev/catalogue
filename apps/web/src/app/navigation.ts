import { FolderOpen, Home, Search, ShieldCheck, Star, Trash2, type LucideIcon } from "lucide-react";

// TOUS les menus du site sont ici : ajouter, retirer, renommer ou réordonner une ligne suffit.
export type NavItem = {
  to: string; // adresse de la page
  label: string; // texte du menu
  shortLabel?: string; // texte plus court pour la barre du bas (facultatif)
  icon: LucideIcon;
  mobile: boolean; // visible dans la barre du bas sur téléphone
};

export const navItems: NavItem[] = [
  { to: "/", label: "Accueil", icon: Home, mobile: true },
  { to: "/bibliotheque", label: "Bibliothèque", icon: FolderOpen, mobile: true },
  { to: "/recherche", label: "Recherche", icon: Search, mobile: true },
  { to: "/favoris", label: "Favoris", icon: Star, mobile: true },
  { to: "/corbeille", label: "Corbeille", icon: Trash2, mobile: false },
  { to: "/administration", label: "Administration", shortLabel: "Admin", icon: ShieldCheck, mobile: true },
];
