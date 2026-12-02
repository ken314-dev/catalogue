import { useEffect, useState } from "react";
import { ApiError } from "../../core/api";
import { Button } from "../../core/ui/Button";
import { Card } from "../../core/ui/Card";
import type { FileKind } from "../../core/ui/fileKinds";
import { getStats, listFiles, useFilesVersion, type ApiFileKind, type FileRecord, type HomeStats } from "../files";
import { ApiStatus, DbStatus, StorageStatus } from "../health";
import { ConsultationsChart } from "./components/ConsultationsChart";
import { EventsList } from "./components/EventsList";
import { RecentFiles } from "./components/RecentFiles";
import { StatCard } from "./components/StatCard";

const KINDS: { api: ApiFileKind; ui: FileKind }[] = [
  { api: "document", ui: "pdf" },
  { api: "audio", ui: "audio" },
  { api: "image", ui: "photo" },
];

// "2026-12-01" devient "Mar" (jour de la semaine abrégé).
const weekday = (iso: string) => {
  const [y, m, d] = iso.split("-").map(Number);
  const short = new Date(y, m - 1, d).toLocaleDateString("fr-FR", { weekday: "short" }).replace(".", "");
  return short.charAt(0).toUpperCase() + short.slice(1);
};

// Hauteur des petites barres d'une carte : proportionnelle au jour le plus actif (jamais invisible).
const barHeights = (days: number[]) => {
  const max = Math.max(...days, 0);
  return days.map((n) => (max === 0 ? 10 : Math.max(10, Math.round((n / max) * 100))));
};

function Skeleton({ className }: { className: string }) {
  return <div className={`animate-pulse rounded-3xl bg-surface2 ${className}`} aria-hidden="true" />;
}

// Page d'accueil : assemble les blocs du tableau de bord avec les vraies données du catalogue.
export function HomePage() {
  const version = useFilesVersion();
  const [stats, setStats] = useState<HomeStats | null>(null);
  const [recent, setRecent] = useState<FileRecord[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    let cancelled = false;
    setError(null);
    Promise.all([getStats(), listFiles({}, "recent", 5, 0)]).then(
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
    <div className="flex flex-col gap-4 lg:gap-5">
      {error && (
        <Card className="flex flex-wrap items-center justify-between gap-3 p-5" role="alert">
          <p className="text-sm text-bad">{error}</p>
          <Button variant="ghost" onClick={() => setAttempt((a) => a + 1)}>
            Réessayer
          </Button>
        </Card>
      )}

      <div className="grid gap-4 lg:gap-5 xl:grid-cols-[minmax(0,1fr)_340px]">
        <div className="flex min-w-0 flex-col gap-4 lg:gap-5">
          <div className="grid grid-cols-3 gap-2.5 sm:gap-4">
            {stats
              ? KINDS.map(({ api, ui }) => {
                  const k = stats.kinds[api];
                  return <StatCard key={ui} kind={ui} count={k.total} chip={k.thisMonth > 0 ? `+${k.thisMonth} ce mois` : "Aucun ce mois"} bars={barHeights(k.days)} />;
                })
              : KINDS.map(({ ui }) => <Skeleton key={ui} className="h-40 sm:h-48" />)}
          </div>
          {stats ? <ConsultationsChart labels={stats.days.map(weekday)} values={stats.consultations} /> : <Skeleton className="h-80" />}
          {stats ? <EventsList events={stats.events} /> : <Skeleton className="h-40" />}
        </div>
        {stats ? <RecentFiles files={recent} /> : <Skeleton className="h-96" />}
      </div>

      <div className="grid gap-4 lg:grid-cols-3 lg:gap-5">
        <ApiStatus />
        <DbStatus />
        <StorageStatus />
      </div>
    </div>
  );
}
