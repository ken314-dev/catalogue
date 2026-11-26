import { ApiStatus, DbStatus } from "../health";
import { ConsultationsChart } from "./components/ConsultationsChart";
import { EventsList } from "./components/EventsList";
import { RecentFiles } from "./components/RecentFiles";
import { StatCard } from "./components/StatCard";
import { sampleEvents, sampleRecent, sampleStats, sampleWeek } from "./sampleData";

// Page d'accueil : assemble les blocs du tableau de bord (données d'exemple pour l'instant).
export function HomePage() {
  return (
    <div className="flex flex-col gap-4 lg:gap-5">
      <p className="w-fit rounded-full border border-border bg-surface px-3 py-1 text-xs text-muted">Aperçu avec des données d'exemple (les vraies données arrivent à l'étape 7)</p>

      <div className="grid gap-4 lg:gap-5 xl:grid-cols-[minmax(0,1fr)_340px]">
        <div className="flex min-w-0 flex-col gap-4 lg:gap-5">
          <div className="grid grid-cols-3 gap-2.5 sm:gap-4">
            {sampleStats.map((s) => (
              <StatCard key={s.kind} {...s} />
            ))}
          </div>
          <ConsultationsChart labels={sampleWeek.labels} values={sampleWeek.values} />
          <EventsList events={sampleEvents} />
        </div>
        <RecentFiles files={sampleRecent} />
      </div>

      <div className="grid gap-4 lg:grid-cols-2 lg:gap-5">
        <ApiStatus />
        <DbStatus />
      </div>
    </div>
  );
}
