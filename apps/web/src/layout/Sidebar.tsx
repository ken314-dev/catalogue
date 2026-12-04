import { NavLink } from "react-router-dom";
import { LogOut } from "lucide-react";
import { motion } from "motion/react";
import { navItemsFor } from "../app/navigation";
import { roleLabels, useAuth, useUser } from "../features/auth";
import { AvatarRing } from "./AvatarRing";
import { Logo } from "./Logo";
import { navPillSpring } from "./navPill";

// Menu latéral (ordinateur et tablette large) : logo, profil, menus, déconnexion.
// Il tient toujours dans la hauteur de l'écran ; sur un écran très court, le profil rapetisse et la liste des menus défile.
export function Sidebar() {
  const user = useUser();
  const { logout } = useAuth();
  const initial = user.name.charAt(0).toUpperCase();
  return (
    <aside className="sticky top-5 hidden h-[calc(100dvh-2.5rem)] w-[264px] shrink-0 flex-col gap-6 overflow-hidden rounded-3xl border border-border bg-surface px-4 py-6 shadow-card lg:flex">
      <div className="shrink-0 px-2">
        <Logo />
      </div>

      <div className="flex shrink-0 flex-col items-center gap-1 pb-1 pt-2">
        <div className="hidden [@media(min-height:700px)]:block">
          <AvatarRing initial={initial} size={76} />
        </div>
        <div className="[@media(min-height:700px)]:hidden">
          <AvatarRing initial={initial} size={48} />
        </div>
        <p className="mt-2 max-w-full truncate text-lg font-bold">{user.name}</p>
        <p className="text-[13px] text-muted">{roleLabels[user.role]}</p>
      </div>

      <nav aria-label="Navigation principale" className="flex min-h-0 flex-1 flex-col gap-1.5 overflow-y-auto pr-0.5">
        {navItemsFor(user.role).map(({ to, label, icon: Icon }) => (
          <NavLink
            key={to}
            to={to}
            end={to === "/"}
            className={({ isActive }) =>
              `group relative flex shrink-0 items-center gap-3 rounded-[14px] border border-transparent px-3.5 py-3 text-[15px] transition-colors ${isActive ? "font-semibold text-text" : "font-medium text-muted hover:bg-surface2 hover:text-text"}`
            }
          >
            {({ isActive }) => (
              <>
                {isActive && <motion.span layoutId="sidebar-pill" transition={navPillSpring} className="absolute -inset-px rounded-[14px] border border-border bg-surface2" />}
                <Icon size={20} strokeWidth={1.75} aria-hidden="true" className="relative transition-transform duration-200 group-hover:scale-110" />
                <span className="relative">{label}</span>
              </>
            )}
          </NavLink>
        ))}
      </nav>

      <button type="button" onClick={logout} className="flex shrink-0 items-center gap-3 rounded-[14px] px-3.5 py-3 text-[15px] font-medium text-muted transition-colors hover:text-text">
        <LogOut size={20} strokeWidth={1.75} aria-hidden="true" />
        Déconnexion
      </button>
    </aside>
  );
}
