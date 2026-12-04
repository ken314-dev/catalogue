import { useLocation } from "react-router-dom";
import { navItems } from "../app/navigation";
import { ThemeToggle } from "../core/ui/ThemeToggle";
import { useUser } from "../features/auth";
import { HeaderSearch } from "./HeaderSearch";
import { LogoMark } from "./Logo";
import { usePageHeader } from "./pageHeader";

// En-tête de chaque page : titre et sous-titre, recherche, bouton clair/sombre.
// Sur téléphone : pastille du logo, salutation ou titre, bouton clair/sombre, et la recherche sur une 2e ligne (sauf à l'accueil, qui a la sienne).
export function Header() {
  const { pathname } = useLocation();
  const user = useUser();
  const { subtitle: pageSubtitle } = usePageHeader();
  const current = navItems.find((item) => item.to === pathname);
  const isHome = pathname === "/" || !current;
  const firstName = user.name.split(" ")[0];
  const title = isHome ? `Bonjour, ${firstName}` : current.label;
  const subtitle = isHome ? null : (pageSubtitle ?? current.subtitle ?? null);
  const showSearch = pathname !== "/recherche";

  return (
    <header className="flex flex-wrap items-center justify-between gap-x-4 gap-y-3 border-b border-border pb-4 lg:pb-5">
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

      <div className="hidden min-w-0 lg:block">
        <h1 className="truncate text-[32px] font-bold tracking-[-0.03em]">{title}</h1>
        {subtitle && <p className="mt-1 text-sm text-muted">{subtitle}</p>}
      </div>
      <div className="hidden items-center gap-3 lg:flex">
        {showSearch && <HeaderSearch />}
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
