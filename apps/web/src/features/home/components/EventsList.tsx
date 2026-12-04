import { Link } from "react-router-dom";
import { Folder } from "lucide-react";
import { fileKinds } from "../../../core/ui/fileKinds";

const TINTS = [fileKinds.pdf, fileKinds.audio, fileKinds.photo];

// Événements dont des fichiers ont été ajoutés récemment ; un clic affiche leurs fichiers dans la bibliothèque.
export function EventsList({ events }: { events: { id: string; name: string; count: number }[] }) {
  return (
    <section className="rounded-[22px] border border-border bg-surface p-[22px] shadow-card">
      <div className="mb-4 flex items-center justify-between">
        <h2 className="text-lg font-bold tracking-tight">Événements récents</h2>
        <Link to="/bibliotheque" className="text-sm font-semibold text-text underline underline-offset-4">
          Tout voir
        </Link>
      </div>
      {events.length === 0 ? (
        <p className="text-sm text-muted">Aucun événement pour le moment. Lie un fichier à un événement au moment de l'ajouter pour le retrouver ici.</p>
      ) : (
        <div className="flex flex-wrap gap-3.5">
          {events.map((e, i) => {
            const tint = TINTS[i % TINTS.length];
            return (
              <Link key={e.id} to={`/bibliotheque?evenement=${e.id}`} className="flex min-w-0 flex-[1_1_180px] flex-col gap-3.5 rounded-2xl border border-border bg-surface2 p-4 transition-colors hover:border-muted">
                <span className="flex items-center gap-2.5">
                  <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full" style={{ background: tint.bg, color: tint.fg }}>
                    <Folder size={18} strokeWidth={1.75} aria-hidden="true" />
                  </span>
                  <span className="min-w-0 text-sm font-semibold leading-tight">{e.name}</span>
                </span>
                <span className="flex items-baseline justify-between">
                  <span className="text-[26px] font-bold tracking-[-0.03em]">{e.count}</span>
                  <span className="text-[13px] text-muted">fichier{e.count > 1 ? "s" : ""}</span>
                </span>
              </Link>
            );
          })}
        </div>
      )}
    </section>
  );
}
