import { useId, useState, type ReactNode } from "react";
import { AnimatePresence, motion } from "motion/react";
import { ChevronDown, type LucideIcon } from "lucide-react";

// Carte rétractable : seul le titre est visible ; un clic déroule le contenu, un deuxième le replie.
// Le contenu n'est monté que lorsque la carte est ouverte.
export function Collapsible({ title, icon: Icon, hint, defaultOpen = false, children }: { title: string; icon?: LucideIcon; hint?: string; defaultOpen?: boolean; children: ReactNode }) {
  const [open, setOpen] = useState(defaultOpen);
  const panelId = useId();
  return (
    <section className="overflow-hidden rounded-[22px] border border-border bg-surface shadow-card">
      <h2>
        <button type="button" onClick={() => setOpen((o) => !o)} aria-expanded={open} aria-controls={panelId} className="flex w-full items-center gap-2.5 px-5 py-[18px] text-left transition-colors hover:bg-surface2">
          {Icon && <Icon size={18} strokeWidth={1.75} aria-hidden="true" className="shrink-0" />}
          <span className="min-w-0 flex-1 truncate text-[17px] font-bold tracking-tight">{title}</span>
          {hint && !open && <span className="hidden truncate text-[13px] font-normal text-muted sm:block">{hint}</span>}
          <ChevronDown size={18} strokeWidth={2} aria-hidden="true" className={`shrink-0 text-muted transition-transform duration-200 ${open ? "rotate-180" : ""}`} />
        </button>
      </h2>
      <AnimatePresence initial={false}>
        {open && (
          <motion.div id={panelId} key="panel" initial={{ height: 0, opacity: 0 }} animate={{ height: "auto", opacity: 1 }} exit={{ height: 0, opacity: 0 }} transition={{ duration: 0.2, ease: "easeOut" }} className="overflow-hidden">
            <div className="border-t border-border">{children}</div>
          </motion.div>
        )}
      </AnimatePresence>
    </section>
  );
}
