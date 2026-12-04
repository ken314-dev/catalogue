import { useState } from "react";
import { Link } from "react-router-dom";
import { Folder } from "lucide-react";
import { ApiError } from "../../../core/api";
import { fileKinds, type FileKind } from "../../../core/ui/fileKinds";
import { HeaderSearch } from "../../../layout/HeaderSearch";
import { formatDate } from "../../catalog";
import { AddFileButton, fileIcon, fileTypeLabel, openFile, toUiKind, type FileRecord, type HomeStats } from "../../files";

const KINDS: { api: "document" | "audio" | "image"; ui: FileKind }[] = [
  { api: "document", ui: "pdf" },
  { api: "audio", ui: "audio" },
  { api: "image", ui: "photo" },
];

// Accueil du téléphone : recherche, trois tuiles, événements qui défilent, derniers ajouts, bouton « Ajouter » flottant.
export function MobileHome({ stats, recent }: { stats: HomeStats; recent: FileRecord[] }) {
  const [error, setError] = useState<string | null>(null);

  async function open(id: string) {
    setError(null);
    try {
      await openFile(id);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Impossible d'ouvrir le fichier.");
    }
  }

  return (
    <div className="flex flex-col gap-4">
      <HeaderSearch variant="box" placeholder="Rechercher un fichier ou une phrase" />

      <section aria-label="Contenu de la bibliothèque" className="grid grid-cols-3 gap-2.5">
        {KINDS.map(({ api, ui }) => {
          const k = fileKinds[ui];
          const Icon = k.icon;
          return (
            <Link key={ui} to={`/bibliotheque?type=${ui}`} className="flex min-w-0 flex-col gap-2 rounded-[18px] border border-border bg-surface px-3 py-3.5 shadow-card">
              <span className="flex h-[34px] w-[34px] items-center justify-center rounded-full" style={{ background: k.bg, color: k.fg }}>
                <Icon size={18} strokeWidth={1.75} aria-hidden="true" />
              </span>
              <span className="text-[26px] font-bold leading-none tracking-[-0.03em]">{stats.kinds[api].total}</span>
              <span className="text-[13px] text-muted">{k.label}</span>
            </Link>
          );
        })}
      </section>

      <section aria-label="Événements" className="flex flex-col gap-2.5">
        <div className="flex items-center justify-between">
          <h2 className="text-[17px] font-bold tracking-tight">Événements</h2>
          <Link to="/bibliotheque" className="text-sm font-semibold text-accent-text">
            Tout voir
          </Link>
        </div>
        {stats.events.length === 0 ? (
          <p className="text-sm text-muted">Aucun événement pour le moment.</p>
        ) : (
          <div className="flex gap-2.5 overflow-x-auto pb-1">
            {stats.events.map((e) => (
              <Link key={e.id} to={`/bibliotheque?evenement=${e.id}`} className="flex flex-[0_0_150px] flex-col gap-1.5 rounded-[18px] border border-border bg-surface p-3.5">
                <Folder size={22} strokeWidth={1.75} className="text-accent-text" aria-hidden="true" />
                <span className="text-sm font-semibold leading-[1.3]">{e.name}</span>
                <span className="text-[13px] text-muted">
                  {e.count} fichier{e.count > 1 ? "s" : ""}
                </span>
              </Link>
            ))}
          </div>
        )}
      </section>

      <section aria-label="Derniers ajouts" className="flex flex-col gap-2.5">
        <h2 className="text-[17px] font-bold tracking-tight">Derniers ajouts</h2>
        {recent.length === 0 ? (
          <p className="text-sm text-muted">Aucun fichier pour le moment.</p>
        ) : (
          <ul className="flex flex-col gap-2.5">
            {recent.slice(0, 5).map((f) => {
              const k = fileKinds[toUiKind(f.kind)];
              const Icon = fileIcon(f);
              return (
                <li key={f.id}>
                  <button type="button" onClick={() => open(f.id)} className="flex w-full items-center gap-3 rounded-[18px] border border-border bg-surface p-3 text-left">
                    <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full" style={{ background: k.bg, color: k.fg }}>
                      <Icon size={20} strokeWidth={1.75} aria-hidden="true" />
                    </span>
                    <span className="flex min-w-0 flex-1 flex-col gap-0.5">
                      <span className="truncate text-[15px] font-semibold">{f.title}</span>
                      <span className="text-[13px] text-muted">
                        {fileTypeLabel(f)}, {formatDate(f.docDate ?? f.createdAt.slice(0, 10))}
                      </span>
                    </span>
                  </button>
                </li>
              );
            })}
          </ul>
        )}
        {error && (
          <p role="alert" className="text-sm text-bad">
            {error}
          </p>
        )}
      </section>

      <AddFileButton variant="floating" label="Ajouter" />
    </div>
  );
}
