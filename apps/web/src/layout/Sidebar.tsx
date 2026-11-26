import { NavLink } from "react-router-dom";
import { LogOut } from "lucide-react";
import { motion } from "motion/react";
import { navItemsFor } from "../app/navigation";
import { roleLabels, useAuth, useUser } from "../features/auth";
import { Logo } from "./Logo";
import { navPillSpring, navPillStyle } from "./navPill";

// Menu latéral (ordinateur et tablette large).
// Il tient toujours dans la hauteur de l'écran : le profil se compacte et la liste des menus défile si besoin.
export function Sidebar() {
  const user = useUser();
  const { logout } = useAuth();
  const initial = user.name.charAt(0).toUpperCase();
  return (
    <aside className="sticky top-5 hidden h-[calc(100dvh-2.5rem)] w-64 shrink-0 flex-col gap-4 overflow-hidden rounded-3xl border border-border bg-surface p-4 shadow-card lg:flex">
      <div className="shrink-0 px-2 pt-1">
        <Logo />
      </div>

      {/* Profil grand (écran haut) */}
      <div className="hidden shrink-0 flex-col items-center gap-1 py-2 [@media(min-height:780px)]:flex">
        <div className="h-[76px] w-[76px] rounded-full p-[3px]" style={{ background: "linear-gradient(135deg, var(--c2), var(--c1))" }}>
          <div className="flex h-full w-full items-center justify-center rounded-full bg-surface2 text-2xl font-bold">{initial}</div>
        </div>
        <p className="mt-2 text-lg font-bold">{user.name}</p>
        <p className="text-sm text-muted">{roleLabels[user.role]}</p>
      </div>

      {/* Profil compact (écran court) */}
      <div className="flex shrink-0 items-center gap-3 rounded-2xl border border-border bg-surface2 p-2.5 [@media(min-height:780px)]:hidden">
        <div className="h-11 w-11 shrink-0 rounded-full p-[2px]" style={{ background: "linear-gradient(135deg, var(--c2), var(--c1))" }}>
          <div className="flex h-full w-full items-center justify-center rounded-full bg-surface2 text-base font-bold">{initial}</div>
        </div>
        <div className="min-w-0">
          <p className="truncate text-sm font-bold leading-tight">{user.name}</p>
          <p className="truncate text-xs text-muted">{roleLabels[user.role]}</p>
        </div>
      </div>

      <nav aria-label="Navigation principale" className="flex min-h-0 flex-1 flex-col gap-1 overflow-y-auto pr-0.5">
        {navItemsFor(user.role).map(({ to, label, icon: Icon }) => (
          <NavLink
            key={to}
            to={to}
            end={to === "/"}
            className={({ isActive }) =>
              `group relative flex shrink-0 items-center gap-3 rounded-2xl px-3.5 py-2.5 text-[15px] transition-colors ${
                isActive ? "font-semibold text-text" : "font-medium text-muted hover:bg-surface2 hover:text-text"
              }`
            }
          >
            {({ isActive }) => (
              <>
                {isActive && <motion.span layoutId="sidebar-pill" transition={navPillSpring} className="absolute inset-0 rounded-2xl border border-border" style={navPillStyle} />}
                <Icon size={20} strokeWidth={1.75} aria-hidden="true" className={`relative transition-transform duration-200 group-hover:scale-110 ${isActive ? "text-accent-text" : ""}`} />
                <span className="relative">{label}</span>
              </>
            )}
          </NavLink>
        ))}
      </nav>

      <button type="button" onClick={logout} className="flex shrink-0 items-center gap-3 rounded-2xl border-t border-border px-3.5 pb-2 pt-4 text-[15px] font-medium text-muted transition-colors hover:text-text">
        <LogOut size={20} strokeWidth={1.75} aria-hidden="true" />
        Déconnexion
      </button>
    </aside>
  );
}
