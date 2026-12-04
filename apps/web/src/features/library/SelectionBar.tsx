import { createPortal } from "react-dom";
import { AnimatePresence, motion } from "motion/react";
import { FolderInput, Trash2, X } from "lucide-react";

// Barre d'actions flottante quand des fichiers sont sélectionnés : déplacer, mettre à la corbeille, tout sélectionner, annuler.
export function SelectionBar({ count, total, onMove, onTrash, onSelectAll, onClear }: { count: number; total: number; onMove: () => void; onTrash: () => void; onSelectAll: () => void; onClear: () => void }) {
  const btn = "flex items-center gap-2 rounded-full px-3.5 py-2 text-sm font-semibold transition-colors hover:bg-surface2";
  return createPortal(
    <AnimatePresence>
      {count > 0 && (
        <motion.div role="toolbar" aria-label="Actions sur la sélection" initial={{ opacity: 0, y: 16 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: 16 }} transition={{ duration: 0.16 }} className="fixed inset-x-3 bottom-24 z-40 mx-auto flex w-fit max-w-full flex-wrap items-center justify-center gap-1 rounded-[22px] border border-border bg-surface px-3 py-2 shadow-card lg:bottom-6">
          <span className="px-2 text-sm font-semibold">
            {count} sélectionné{count > 1 ? "s" : ""}
          </span>
          {count < total && (
            <button type="button" onClick={onSelectAll} className={`${btn} text-muted`}>
              Tout sélectionner
            </button>
          )}
          <button type="button" onClick={onMove} className={btn}>
            <FolderInput size={17} strokeWidth={1.75} aria-hidden="true" />
            Déplacer
          </button>
          <button type="button" onClick={onTrash} className={`${btn} text-bad`}>
            <Trash2 size={17} strokeWidth={1.75} aria-hidden="true" />
            Corbeille
          </button>
          <button type="button" onClick={onClear} aria-label="Annuler la sélection" className="flex h-9 w-9 items-center justify-center rounded-full text-muted hover:bg-surface2 hover:text-text">
            <X size={17} strokeWidth={1.75} aria-hidden="true" />
          </button>
        </motion.div>
      )}
    </AnimatePresence>,
    document.body,
  );
}
