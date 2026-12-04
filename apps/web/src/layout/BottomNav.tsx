import { NavLink } from "react-router-dom";
import { motion } from "motion/react";
import { navItemsFor } from "../app/navigation";
import { useUser } from "../features/auth";
import { MoreMenu } from "./MoreMenu";
import { navPillSpring } from "./navPill";

// Barre du bas (téléphone) : les menus marqués mobile: true, puis « Plus » (les autres menus, le profil, la déconnexion).
export function BottomNav() {
  const user = useUser();
  return (
    <nav aria-label="Navigation principale" className="fixed inset-x-0 bottom-0 z-20 flex border-t border-border bg-surface p-2 pb-[max(0.5rem,env(safe-area-inset-bottom))] lg:hidden">
      {navItemsFor(user.role)
        .filter((item) => item.mobile)
        .map(({ to, label, shortLabel, icon: Icon }) => (
          <NavLink
            key={to}
            to={to}
            end={to === "/"}
            className={({ isActive }) => `relative flex min-w-0 flex-1 flex-col items-center gap-1 rounded-[14px] px-0 py-2 text-xs transition-colors ${isActive ? "font-semibold text-text" : "font-medium text-muted"}`}
          >
            {({ isActive }) => (
              <>
                {isActive && <motion.span layoutId="bottom-pill" transition={navPillSpring} className="absolute inset-0 rounded-[14px] bg-surface2" />}
                <Icon size={22} strokeWidth={1.75} aria-hidden="true" className="relative" />
                <span className="relative max-w-full truncate">{shortLabel ?? label}</span>
              </>
            )}
          </NavLink>
        ))}
      <MoreMenu />
    </nav>
  );
}
