import { Folder as FolderIcon } from "lucide-react";
import { motion } from "motion/react";

// Carte d'un dossier dans la bibliothèque.
export function FolderCard({ name, fileCount, subfolderCount, onOpen }: { name: string; fileCount: number; subfolderCount: number; onOpen: () => void }) {
  const parts = [`${fileCount} fichier${fileCount > 1 ? "s" : ""}`];
  if (subfolderCount > 0) parts.push(`${subfolderCount} sous-dossier${subfolderCount > 1 ? "s" : ""}`);
  return (
    <motion.button type="button" onClick={onOpen} whileHover={{ y: -2 }} whileTap={{ scale: 0.98 }} transition={{ type: "spring", stiffness: 420, damping: 28 }} className="group flex min-w-0 items-center gap-3 rounded-2xl border border-border bg-surface p-3.5 text-left transition-colors hover:border-muted">
      <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-surface2 text-accent-text transition-transform group-hover:scale-105">
        <FolderIcon size={22} strokeWidth={1.75} aria-hidden="true" />
      </span>
      <span className="min-w-0">
        <span className="block truncate text-[15px] font-semibold">{name}</span>
        <span className="block truncate text-sm text-muted">{parts.join(", ")}</span>
      </span>
    </motion.button>
  );
}
