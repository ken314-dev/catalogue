import { Link, useLocation } from "react-router-dom";
import { Bell, Search } from "lucide-react";
import { motion } from "motion/react";
import { navItems } from "../app/navigation";
import { ThemeToggle } from "../core/ui/ThemeToggle";
import { useUser } from "../features/auth";
import { UserMenu } from "./UserMenu";

export function Header() {
  const { pathname } = useLocation();
  const user = useUser();
  const current = navItems.find((item) => item.to === pathname);
  const title = pathname === "/" || !current ? `Bonjour, ${user.name.split(" ")[0]}` : current.label;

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
        <ThemeToggle />
        <motion.button type="button" whileTap={{ scale: 0.9 }} className="relative flex h-11 w-11 shrink-0 items-center justify-center rounded-full border border-border bg-surface text-text transition-colors hover:border-muted hover:bg-surface2" aria-label="Notifications">
          <Bell size={20} strokeWidth={1.75} />
          <span className="absolute right-[11px] top-[10px] h-2 w-2 rounded-full bg-accent ring-2 ring-surface" aria-hidden="true" />
        </motion.button>
        <UserMenu />
      </div>
    </header>
  );
}
