import { Link } from "react-router-dom";
import { FolderOpen } from "lucide-react";
import { Card } from "../../../core/ui/Card";

export function EventsList({ events }: { events: { name: string; count: number }[] }) {
  return (
    <Card className="p-5 sm:p-6">
      <div className="flex items-center justify-between">
        <h2 className="text-lg font-bold tracking-tight">Événements récents</h2>
        <Link to="/bibliotheque" className="text-sm font-semibold text-accent-text hover:underline">
          Tout voir
        </Link>
      </div>
      <div className="mt-4 grid gap-3 sm:grid-cols-3">
        {events.map((e) => (
          <Link key={e.name} to="/bibliotheque" className="group flex items-center gap-3 rounded-2xl border border-border bg-surface2 p-3.5 transition-colors hover:border-muted">
            <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-surface text-accent-text transition-transform group-hover:scale-110">
              <FolderOpen size={20} strokeWidth={1.75} aria-hidden="true" />
            </span>
            <span className="min-w-0">
              <span className="block truncate text-sm font-semibold">{e.name}</span>
              <span className="text-sm text-muted">{e.count} fichiers</span>
            </span>
          </Link>
        ))}
      </div>
    </Card>
  );
}
