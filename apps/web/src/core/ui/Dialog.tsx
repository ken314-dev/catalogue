import { useEffect, useRef, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { AnimatePresence, motion } from "motion/react";
import { X } from "lucide-react";

// Fenêtre centrée (en bas de l'écran sur téléphone) : se ferme avec Échap, la croix ou un clic à côté, sauf pendant une action (`busy`).
export function Dialog({ open, title, onClose, busy = false, children, footer, size = "md" }: { open: boolean; title: string; onClose: () => void; busy?: boolean; children: ReactNode; footer?: ReactNode; size?: "md" | "lg" }) {
  const panel = useRef<HTMLDivElement>(null);
  const closeRef = useRef(onClose);
  closeRef.current = onClose;

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && !busy && closeRef.current();
    document.addEventListener("keydown", onKey);
    // Met le curseur dans le premier champ (ou, à défaut, sur le premier bouton) pour pouvoir écrire ou valider tout de suite.
    const t = window.setTimeout(() => panel.current?.querySelector<HTMLElement>("input, [data-autofocus]")?.focus(), 60);
    return () => {
      document.removeEventListener("keydown", onKey);
      window.clearTimeout(t);
    };
  }, [open, busy]);

  return createPortal(
    <AnimatePresence>
      {open && (
        <motion.div className="fixed inset-0 z-50 flex items-end justify-center bg-black/55 p-3 backdrop-blur-sm sm:items-center sm:p-6" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} transition={{ duration: 0.16 }} onMouseDown={(e) => e.target === e.currentTarget && !busy && onClose()}>
          <motion.div
            ref={panel}
            role="dialog"
            aria-modal="true"
            aria-label={title}
            initial={{ opacity: 0, y: 16, scale: 0.98 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 16, scale: 0.98 }}
            transition={{ duration: 0.18 }}
            className={`flex max-h-[85dvh] w-full flex-col rounded-[24px] border border-border bg-surface shadow-card ${size === "lg" ? "max-w-lg" : "max-w-md"}`}
          >
            <div className="flex items-center justify-between gap-3 px-5 pb-2 pt-5">
              <h2 className="text-lg font-bold tracking-tight">{title}</h2>
              <button type="button" onClick={onClose} disabled={busy} aria-label="Fermer" className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-muted transition-colors hover:bg-surface2 hover:text-text disabled:opacity-50">
                <X size={18} strokeWidth={1.75} aria-hidden="true" />
              </button>
            </div>
            <div className="min-h-0 flex-1 overflow-y-auto px-5 py-2">{children}</div>
            {footer && <div className="flex flex-wrap justify-end gap-2 px-5 pb-5 pt-3">{footer}</div>}
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>,
    document.body,
  );
}
