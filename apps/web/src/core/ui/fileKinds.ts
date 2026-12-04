import { FileText, Headphones, Image as ImageIcon, type LucideIcon } from "lucide-react";

// Les trois types de fichiers, avec leur couleur (définie dans theme.css). `colorEnd` : fin du dégradé des barres de l'accueil.
export type FileKind = "pdf" | "audio" | "photo";

export const fileKinds: Record<FileKind, { label: string; short: string; icon: LucideIcon; color: string; colorEnd: string; bg: string; fg: string }> = {
  pdf: { label: "Documents", short: "Document", icon: FileText, color: "var(--c1)", colorEnd: "var(--c1e)", bg: "var(--c1-bg)", fg: "var(--c1-fg)" },
  audio: { label: "Audios", short: "Audio", icon: Headphones, color: "var(--c2)", colorEnd: "var(--c2e)", bg: "var(--c2-bg)", fg: "var(--c2-fg)" },
  photo: { label: "Photos", short: "Photo", icon: ImageIcon, color: "var(--c3)", colorEnd: "var(--c3e)", bg: "var(--c3-bg)", fg: "var(--c3-fg)" },
};
