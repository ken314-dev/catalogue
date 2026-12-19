import { useState } from "react";
import { Link } from "react-router-dom";
import { Bookmark, X } from "lucide-react";
import { ApiError } from "../../core/api";
import { describeParams, urlForParams } from "./searchState";
import { deleteSavedSearch, type SavedSearch } from "./searchApi";

// « Recherches enregistrées » : un clic relance la recherche avec ses critères ; la croix la supprime (la tienne seulement).
export function SavedSearches({ searches, loaded, onRemoved }: { searches: SavedSearch[]; loaded: boolean; onRemoved: (id: string) => void }) {
  const [error, setError] = useState<string | null>(null);

  async function remove(s: SavedSearch) {
    setError(null);
    try {
      await deleteSavedSearch(s.id);
      onRemoved(s.id);
    } catch (err) {
      if (err instanceof ApiError && err.status === 404) onRemoved(s.id);
      else setError(err instanceof ApiError ? err.message : "Impossible de supprimer cette recherche.");
    }
  }

  return (
    <aside aria-label="Recherches enregistrées" className="flex flex-col gap-3 rounded-[20px] border border-border bg-surface p-4 shadow-card sm:p-5">
      <h2 className="flex items-center gap-2 text-[15px] font-bold">
        <Bookmark size={17} strokeWidth={1.75} aria-hidden="true" />
        Recherches enregistrées
      </h2>
      {error && <p className="text-[13px] text-bad" role="alert">{error}</p>}
      {loaded && searches.length === 0 ? (
        <p className="text-[13px] leading-relaxed text-muted">Rien pour l'instant. Fais une recherche, puis touche « Enregistrer cette recherche » pour la retrouver ici en un clic.</p>
      ) : (
        <ul className="flex flex-col gap-1">
          {searches.map((s) => (
            <li key={s.id} className="group flex items-start gap-1 rounded-xl hover:bg-surface2">
              <Link to={urlForParams(s.params)} className="min-w-0 flex-1 rounded-xl px-3 py-2">
                <span className="block truncate text-sm font-semibold">{s.name}</span>
                <span className="block text-[13px] leading-snug text-muted">{describeParams(s.params)}</span>
              </Link>
              <button type="button" onClick={() => void remove(s)} aria-label={`Supprimer la recherche « ${s.name} »`} className="mt-2 mr-1 flex h-7 w-7 shrink-0 items-center justify-center rounded-full text-muted hover:bg-surface hover:text-text">
                <X size={15} strokeWidth={2} aria-hidden="true" />
              </button>
            </li>
          ))}
        </ul>
      )}
    </aside>
  );
}
