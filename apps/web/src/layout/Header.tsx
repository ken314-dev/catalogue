import { Link, useLocation } from "react-router-dom";
import { Bell, Moon, Search, Sun } from "lucide-react";
import { AnimatePresence, motion } from "motion/react";
import { navItems } from "../app/navigation";
import { USER_PREVIEW } from "../core/config";
import { useTheme } from "../core/theme/ThemeProvider";

const circle = "relative flex h-11 w-11 shrink-0 items-center justify-center rounded-full border border-border bg-surface text-text transition-colors hover:border-muted hover:bg-surface2";

export function Header() {
  const { pathname } = useLocation();
  const { theme, toggle } = useTheme();
  const current = navItems.find((item) => item.to === pathname);
  const title = pathname === "/" || !current ? `Bonjour, ${USER_PREVIEW.name}` : current.label;

  return (
    <header className="flex items-center gap-4 border-b border-border pb-5">
      <h1 className="min-w-0 flex-1 truncate text-2xl font-bold tracking-tight lg:text-3xl">{title}</h1>

      <Link
        to="/recherche"
        className="hidden h-11 w-full max-w-xs items-center gap-2.5 rounded-full border border-border bg-surface px-4 text-sm text-muted transition-colors hover:border-muted hover:text-text md:flex"
      >
        <Search size={18} strokeWidth={1.75} aria-hidden="true" />
        Rechercher un fichier
      </Link>

      <div className="flex shrink-0 items-center gap-3">
        <motion.button type="button" whileTap={{ scale: 0.9 }} onClick={toggle} className={`${circle} overflow-hidden`} aria-label={theme === "dark" ? "Passer en mode clair" : "Passer en mode sombre"}>
          <AnimatePresence mode="wait" initial={false}>
            <motion.span
              key={theme}
              initial={{ rotate: -80, opacity: 0, scale: 0.5 }}
              animate={{ rotate: 0, opacity: 1, scale: 1 }}
              exit={{ rotate: 80, opacity: 0, scale: 0.5 }}
              transition={{ duration: 0.18 }}
              className="flex"
            >
              {theme === "dark" ? <Sun size={20} strokeWidth={1.75} /> : <Moon size={20} strokeWidth={1.75} />}
            </motion.span>
          </AnimatePresence>
        </motion.button>
        <motion.button type="button" whileTap={{ scale: 0.9 }} className={circle} aria-label="Notifications">
          <Bell size={20} strokeWidth={1.75} />
          <span className="absolute right-[11px] top-[10px] h-2 w-2 rounded-full bg-accent ring-2 ring-surface" aria-hidden="true" />
        </motion.button>
      </div>
    </header>
  );
}
