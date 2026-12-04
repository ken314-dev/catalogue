import { useEffect, useRef, useState } from "react";
import { NavLink, useLocation } from "react-router-dom";
import { LogOut, MoreHorizontal } from "lucide-react";
import { AnimatePresence, motion } from "motion/react";
import { navItemsFor } from "../app/navigation";
import { roleLabels, useAuth, useUser } from "../features/auth";

// Entrée « Plus » de la barre du bas (téléphone) : les menus qui n'y tiennent pas, le profil et la déconnexion.
export function MoreMenu() {
  const user = useUser();
  const { logout } = useAuth();
  const { pathname } = useLocation();
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  const extra = navItemsFor(user.role).filter((item) => !item.mobile);

  useEffect(() => setOpen(false), [pathname]);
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
    <div ref={ref} className="relative flex min-w-0 flex-1">
      <button type="button" onClick={() => setOpen((o) => !o)} aria-expanded={open} aria-haspopup="menu" className={`flex w-full min-w-0 flex-col items-center gap-1 rounded-[14px] px-0 py-2 text-xs transition-colors ${open ? "bg-surface2 font-semibold text-text" : "font-medium text-muted"}`}>
        <MoreHorizontal size={22} strokeWidth={1.75} aria-hidden="true" />
        Plus
      </button>
      <AnimatePresence>
        {open && (
          <motion.div role="menu" initial={{ opacity: 0, y: 8, scale: 0.97 }} animate={{ opacity: 1, y: 0, scale: 1 }} exit={{ opacity: 0, y: 8, scale: 0.97 }} transition={{ duration: 0.15 }} className="absolute bottom-[calc(100%+12px)] right-0 z-30 w-64 origin-bottom-right rounded-2xl border border-border bg-surface p-2 shadow-card">
            <div className="px-3 py-2.5">
              <p className="truncate font-semibold">{user.name}</p>
              <p className="truncate text-sm text-muted">{roleLabels[user.role]}</p>
            </div>
            {extra.map(({ to, label, icon: Icon }) => (
              <NavLink key={to} to={to} role="menuitem" className="flex items-center gap-3 rounded-xl px-3 py-2.5 text-[15px] font-medium text-muted transition-colors hover:bg-surface2 hover:text-text">
                <Icon size={18} strokeWidth={1.75} aria-hidden="true" />
                {label}
              </NavLink>
            ))}
            <button type="button" role="menuitem" onClick={logout} className="flex w-full items-center gap-3 rounded-xl px-3 py-2.5 text-left text-[15px] font-medium text-muted transition-colors hover:bg-surface2 hover:text-text">
              <LogOut size={18} strokeWidth={1.75} aria-hidden="true" />
              Déconnexion
            </button>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
