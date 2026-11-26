import { NavLink } from "react-router-dom";
import { motion } from "motion/react";
import { navItemsFor } from "../app/navigation";
import { useUser } from "../features/auth";
import { navPillSpring, navPillStyle } from "./navPill";

// Barre du bas (téléphone) : seuls les menus marqués mobile: true y figurent.
export function BottomNav() {
  const user = useUser();
  return (
    <nav aria-label="Navigation principale" className="fixed inset-x-0 bottom-0 z-20 flex gap-1 border-t border-border bg-surface/90 p-2 pb-[max(0.5rem,env(safe-area-inset-bottom))] backdrop-blur-xl lg:hidden">
      {navItemsFor(user.role)
        .filter((item) => item.mobile)
        .map(({ to, label, shortLabel, icon: Icon }) => (
          <NavLink
            key={to}
            to={to}
            end={to === "/"}
            className={({ isActive }) => `relative flex min-w-0 flex-1 flex-col items-center gap-0.5 rounded-2xl px-0 py-2 text-[10.5px] transition-colors ${isActive ? "font-semibold text-text" : "font-medium text-muted"}`}
          >
            {({ isActive }) => (
              <>
                {isActive && <motion.span layoutId="bottom-pill" transition={navPillSpring} className="absolute inset-0 rounded-2xl border border-border" style={navPillStyle} />}
                <Icon size={22} strokeWidth={1.75} aria-hidden="true" className={`relative ${isActive ? "text-accent-text" : ""}`} />
                <span className="relative max-w-full truncate">{shortLabel ?? label}</span>
              </>
            )}
          </NavLink>
        ))}
    </nav>
  );
}
