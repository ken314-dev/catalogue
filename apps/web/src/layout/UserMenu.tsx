import { useEffect, useRef, useState } from "react";
import { LogOut } from "lucide-react";
import { AnimatePresence, motion } from "motion/react";
import { roleLabels, useAuth, useUser } from "../features/auth";

// Menu du profil (téléphone) : nom, rôle et déconnexion. Sur grand écran, ces éléments sont dans le menu latéral.
export function UserMenu() {
  const user = useUser();
  const { logout } = useAuth();
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const onClick = (e: MouseEvent) => !ref.current?.contains(e.target as Node) && setOpen(false);
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && setOpen(false);
    document.addEventListener("mousedown", onClick);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("mousedown", onClick);
      document.removeEventListener("keydown", onKey);
    };
  }, [open]);

  return (
    <div ref={ref} className="relative lg:hidden">
      <motion.button type="button" whileTap={{ scale: 0.92 }} onClick={() => setOpen((o) => !o)} aria-expanded={open} aria-haspopup="menu" aria-label="Menu du profil" className="h-11 w-11 rounded-full p-[2px]" style={{ background: "linear-gradient(135deg, var(--c2), var(--c1))" }}>
        <span className="flex h-full w-full items-center justify-center rounded-full bg-surface2 text-base font-bold">{user.name.charAt(0).toUpperCase()}</span>
      </motion.button>
      <AnimatePresence>
        {open && (
          <motion.div role="menu" initial={{ opacity: 0, y: -6, scale: 0.97 }} animate={{ opacity: 1, y: 0, scale: 1 }} exit={{ opacity: 0, y: -6, scale: 0.97 }} transition={{ duration: 0.15 }} className="absolute right-0 top-14 z-30 w-60 origin-top-right rounded-2xl border border-border bg-surface p-2 shadow-card">
            <div className="px-3 py-2.5">
              <p className="truncate font-semibold">{user.name}</p>
              <p className="truncate text-sm text-muted">{roleLabels[user.role]}</p>
            </div>
            <button type="button" role="menuitem" onClick={logout} className="flex w-full items-center gap-3 rounded-xl border-t border-border px-3 py-2.5 text-left text-[15px] font-medium text-muted transition-colors hover:bg-surface2 hover:text-text">
              <LogOut size={18} strokeWidth={1.75} aria-hidden="true" />
              Déconnexion
            </button>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
