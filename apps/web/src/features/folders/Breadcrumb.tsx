import { ChevronRight } from "lucide-react";
import type { Folder } from "./types";

// Fil d'Ariane : Bibliothèque > Rapports > 2026. Chaque niveau (sauf le dernier) ramène à ce dossier.
export function Breadcrumb({ path, onOpen }: { path: Folder[]; onOpen: (id: string | null) => void }) {
  const link = "rounded-lg px-1.5 py-1 font-medium text-muted transition-colors hover:bg-surface2 hover:text-text";
  return (
    <nav aria-label="Chemin du dossier">
      <ol className="flex flex-wrap items-center gap-0.5 text-sm">
        <li className="flex items-center gap-0.5">
          {path.length === 0 ? (
            <span aria-current="page" className="px-1.5 py-1 font-semibold text-text">
              Bibliothèque
            </span>
          ) : (
            <button type="button" onClick={() => onOpen(null)} className={link}>
              Bibliothèque
            </button>
          )}
        </li>
        {path.map((f, i) => {
          const last = i === path.length - 1;
          return (
            <li key={f.id} className="flex items-center gap-0.5">
              <ChevronRight size={15} strokeWidth={1.75} className="text-faint" aria-hidden="true" />
              {last ? (
                <span aria-current="page" className="px-1.5 py-1 font-semibold text-text">
                  {f.name}
                </span>
              ) : (
                <button type="button" onClick={() => onOpen(f.id)} className={link}>
                  {f.name}
                </button>
              )}
            </li>
          );
        })}
      </ol>
    </nav>
  );
}
