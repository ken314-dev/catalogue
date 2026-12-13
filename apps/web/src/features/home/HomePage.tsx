import { useEffect, useState } from "react";
import { ApiError } from "../../core/api";
import { Button } from "../../core/ui/Button";
import { Card } from "../../core/ui/Card";
import type { FileKind } from "../../core/ui/fileKinds";
import { getStats, listFiles, useFilesVersion, type ApiFileKind, type FileRecord, type HomeStats } from "../files";
import { ConsultationsChart } from "./components/ConsultationsChart";
import { EventsList } from "./components/EventsList";
import { MobileHome } from "./components/MobileHome";
import { RecentFiles } from "./components/RecentFiles";
import { StatCard } from "./components/StatCard";

const KINDS: { api: ApiFileKind; ui: FileKind }[] = [
  { api: "document", ui: "pdf" },
  { api: "audio", ui: "audio" },
  { api: "image", ui: "photo" },
];

// Hauteur des petites barres d'une carte : proportionnelle au jour le plus actif (jamais invisible).
const barHeights = (days: number[]) => {
  const max = Math.max(...days, 0);
  return days.map((n) => (max === 0 ? 10 : Math.max(10, Math.round((n / max) * 100))));
};

function Skeleton({ className }: { className: string }) {
  return <div className={`animate-pulse rounded-3xl bg-surface2 ${className}`} aria-hidden="true" />;
}

// Page d'accueil : assemble les blocs du tableau de bord avec les vraies données du catalogue.
// Colonne de l'accueil (ordinateur) : défile seule, sous les trois cartes du haut qui restent en place.
const COLUMN = "flex min-h-0 min-w-0 flex-col overflow-y-auto -mx-2 px-2 pb-2 [scrollbar-width:thin] [&>*]:shrink-0";

export function HomePage() {
  const version = useFilesVersion();
  const [stats, setStats] = useState<HomeStats | null>(null);
  const [recent, setRecent] = useState<FileRecord[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    let cancelled = false;
    setError(null);
    Promise.all([getStats(), listFiles({}, "recent", 30, 0)]).then(
      ([s, r]) => {
        if (cancelled) return;
        setStats(s);
        setRecent(r.files);
      },
      (err) => !cancelled && setError(err instanceof ApiError ? err.message : "Impossible de charger les chiffres du catalogue."),
    );
    return () => {
      cancelled = true;
    };
  }, [version, attempt]);

  return (
    <div className="flex flex-col gap-4 lg:min-h-0 lg:flex-1 lg:gap-5">
      {error && (
        <Card className="flex flex-wrap items-center justify-between gap-3 p-5" role="alert">
          <p className="text-sm text-bad">{error}</p>
          <Button variant="ghost" onClick={() => setAttempt((a) => a + 1)}>
            Réessayer
          </Button>
        </Card>
      )}

      {stats ? (
        <div className="lg:hidden">
          <MobileHome stats={stats} recent={recent} />
        </div>
      ) : (
        <div className="flex flex-col gap-3 lg:hidden">
          <Skeleton className="h-12" />
          <Skeleton className="h-24" />
          <Skeleton className="h-40" />
        </div>
      )}

      <div className="hidden flex-col gap-5 lg:flex lg:min-h-0 lg:flex-1">
        <div className="grid shrink-0 grid-cols-3 gap-5">
          {stats
            ? KINDS.map(({ api, ui }) => {
                const k = stats.kinds[api];
                return <StatCard key={ui} kind={ui} count={k.total} chip={k.thisMonth > 0 ? `+${k.thisMonth} ce mois` : "Aucun ce mois"} bars={barHeights(k.days.slice(-6))} />;
              })
            : KINDS.map(({ ui }) => <Skeleton key={ui} className="h-36" />)}
        </div>
        <div className="flex min-h-0 flex-1 flex-wrap items-start gap-5 lg:flex-nowrap lg:items-stretch">
          <div className={`${COLUMN} flex-[3_1_480px] flex-col gap-5`}>
            {stats ? <ConsultationsChart stats={stats} /> : <Skeleton className="h-80" />}
            {stats ? <EventsList events={stats.events} /> : <Skeleton className="h-40" />}
          </div>
          <div className={`${COLUMN} flex-[2_1_320px]`}>{stats ? <RecentFiles files={recent} /> : <Skeleton className="h-96" />}</div>
        </div>
      </div>
    </div>
  );
}
