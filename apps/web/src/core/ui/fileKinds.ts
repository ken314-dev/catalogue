import { FileText, Headphones, Image as ImageIcon, type LucideIcon } from "lucide-react";

// Les trois types de fichiers, avec leur couleur (définie dans theme.css).
export type FileKind = "pdf" | "audio" | "photo";

export const fileKinds: Record<FileKind, { label: string; icon: LucideIcon; color: string; bg: string; fg: string }> = {
  pdf: { label: "Documents PDF", icon: FileText, color: "var(--c1)", bg: "var(--c1-bg)", fg: "var(--c1-fg)" },
  audio: { label: "Audios", icon: Headphones, color: "var(--c2)", bg: "var(--c2-bg)", fg: "var(--c2-fg)" },
  photo: { label: "Photos", icon: ImageIcon, color: "var(--c3)", bg: "var(--c3-bg)", fg: "var(--c3-fg)" },
};
