import { Link, useLocation } from "react-router-dom";
import { ChevronLeft } from "lucide-react";
import { navItems } from "../app/navigation";
import { ThemeToggle } from "../core/ui/ThemeToggle";
import { useUser } from "../features/auth";
import { HeaderSearch } from "./HeaderSearch";
import { LogoMark } from "./Logo";
import { HeaderSlot, usePageHeader } from "./pageHeader";

// En-tête de chaque page : titre et sous-titre, recherche, bouton clair/sombre.
// Sur téléphone : pastille du logo, salutation ou titre, bouton clair/sombre, et la recherche sur une 2e ligne (sauf à l'accueil, qui a la sienne).
export function Header() {
  const { pathname } = useLocation();
  const user = useUser();
  const { subtitle: pageSubtitle, title: pageTitle, back, toolbar } = usePageHeader();
  // Une page « fille » (le détail d'un fichier : /bibliotheque/fichier/...) garde le menu de sa page mère.
  const current = navItems.find((item) => item.to === pathname) ?? navItems.find((item) => item.to !== "/" && pathname.startsWith(`${item.to}/`));
  const isHome = pathname === "/" || !current;
  const firstName = user.name.split(" ")[0];
  const title = isHome ? `Bonjour, ${firstName}` : (pageTitle ?? current.label);
  const subtitle = isHome ? null : (pageSubtitle ?? (pageTitle ? null : current.subtitle) ?? null);
  const showSearch = pathname !== "/recherche";

  return (
    <header className="flex flex-wrap items-center justify-between gap-x-4 gap-y-3 border-b border-border pb-4 lg:flex-nowrap lg:pb-3">
      <div className="flex w-full items-center justify-between gap-3 lg:hidden">
        <div className="flex min-w-0 items-center gap-2.5">
          <LogoMark size={34} />
          <div className="min-w-0">
            {isHome ? (
              <>
                <p className="text-[13px] text-muted">Bonjour</p>
                <h1 className="truncate text-lg font-bold leading-[1.1] tracking-tight">{firstName}</h1>
              </>
            ) : (
              <h1 className="truncate text-lg font-bold tracking-tight">{title}</h1>
            )}
          </div>
        </div>
        <ThemeToggle />
      </div>

      <div className={`hidden min-w-0 items-baseline gap-x-3 lg:flex ${toolbar ? "shrink-0" : ""}`}>
        {back && (
          <Link to={back.to} className="inline-flex max-w-[220px] shrink-0 items-center gap-1 self-center text-[13px] text-muted transition-colors hover:text-text">
            <ChevronLeft size={14} strokeWidth={2} aria-hidden="true" className="shrink-0" />
            <span className="truncate">{back.label}</span>
          </Link>
        )}
        <h1 className="min-w-0 shrink truncate text-2xl font-bold tracking-[-0.03em]">{title}</h1>
        {subtitle && <p className={`min-w-0 truncate text-sm text-muted ${toolbar ? "hidden 2xl:block" : "hidden xl:block"}`}>{subtitle}</p>}
      </div>
      <HeaderSlot className="hidden min-w-0 flex-1 justify-end lg:flex" />
      <div className="hidden shrink-0 items-center gap-2.5 lg:flex">
        {showSearch && <HeaderSearch collapsible />}
        <ThemeToggle />
      </div>

      {showSearch && !isHome && (
        <div className="w-full lg:hidden">
          <HeaderSearch />
        </div>
      )}
    </header>
  );
}
