import { CalendarDays, Tag, X } from "lucide-react";
import { SearchPicker } from "../../core/ui/SearchPicker";
import { fileKinds } from "../../core/ui/fileKinds";
import { searchEvents, searchThemes, type CatalogEvent, type Category, type Theme } from "../catalog";
import type { FileSort } from "../files";
import type { KindParam, LibraryState } from "./libraryParams";

const field = "h-12 w-full rounded-2xl border border-border bg-surface2 px-4 text-[15px] text-text transition-shadow focus:border-accent focus:shadow-[0_0_0_4px_color-mix(in_srgb,var(--accent)_20%,transparent)]";

const KINDS: { value: KindParam | null; label: string }[] = [
  { value: null, label: "Tous" },
  { value: "pdf", label: fileKinds.pdf.label },
  { value: "audio", label: fileKinds.audio.label },
  { value: "photo", label: fileKinds.photo.label },
];

const SORT_LABELS: Record<FileSort, string> = { recent: "Ajoutés récemment", title: "Titre, de A à Z", date: "Date du document" };

function Chosen({ icon: Icon, label, onRemove, remove }: { icon: typeof Tag; label: string; onRemove: () => void; remove: string }) {
  return (
    <div className="flex h-12 items-center gap-3 rounded-2xl border border-border bg-surface2 px-4">
      <Icon size={19} strokeWidth={1.75} className="shrink-0 text-accent-text" aria-hidden="true" />
      <span className="min-w-0 flex-1 truncate font-semibold">{label}</span>
      <button type="button" onClick={onRemove} aria-label={remove} className="-mr-2 flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-muted hover:bg-border hover:text-text">
        <X size={17} strokeWidth={1.75} aria-hidden="true" />
      </button>
    </div>
  );
}

// Panneau de filtres : type, catégorie, événement, thème, période et tri.
export function LibraryFilters({
  state,
  categories,
  eventLabel,
  themeLabel,
  onChange,
  onPickEvent,
  onPickTheme,
}: {
  state: LibraryState;
  categories: Category[];
  eventLabel: string | null;
  themeLabel: string | null;
  onChange: (patch: Partial<LibraryState>, replace?: boolean) => void;
  onPickEvent: (event: CatalogEvent) => void;
  onPickTheme: (theme: Theme) => void;
}) {
  return (
    <div className="grid gap-5 sm:grid-cols-2">
      <div className="flex flex-col gap-2 sm:col-span-2">
        <span id="filter-kind-label" className="text-sm font-semibold">
          Type de fichier
        </span>
        <div role="group" aria-labelledby="filter-kind-label" className="flex flex-wrap gap-2">
          {KINDS.map((k) => {
            const on = state.kind === k.value;
            return (
              <button key={k.label} type="button" aria-pressed={on} onClick={() => onChange({ kind: k.value })} className={`inline-flex h-9 items-center rounded-full border px-4 text-sm font-medium transition-colors ${on ? "border-text bg-surface2 text-text" : "border-border text-muted hover:border-muted hover:text-text"}`}>
                {k.label}
              </button>
            );
          })}
        </div>
      </div>

      <div className="flex flex-col gap-2">
        <label htmlFor="filter-category" className="text-sm font-semibold">
          Catégorie
        </label>
        <select id="filter-category" value={state.categoryId ?? ""} onChange={(e) => onChange({ categoryId: e.target.value || null })} className={field}>
          <option value="">Toutes les catégories</option>
          {categories.map((c) => (
            <option key={c.id} value={c.id}>
              {c.name}
            </option>
          ))}
        </select>
      </div>

      <div className="flex flex-col gap-2">
        <label htmlFor="filter-sort" className="text-sm font-semibold">
          Trier par
        </label>
        <select id="filter-sort" value={state.sort} onChange={(e) => onChange({ sort: e.target.value as FileSort })} className={field}>
          {(Object.keys(SORT_LABELS) as FileSort[]).map((s) => (
            <option key={s} value={s}>
              {SORT_LABELS[s]}
            </option>
          ))}
        </select>
      </div>

      {state.eventId ? (
        <div className="flex flex-col gap-2">
          <span className="text-sm font-semibold">Événement</span>
          <Chosen icon={CalendarDays} label={eventLabel ?? "Événement"} remove="Retirer le filtre événement" onRemove={() => onChange({ eventId: null })} />
        </div>
      ) : (
        <SearchPicker<CatalogEvent> id="filter-event" label="Événement" icon={CalendarDays} placeholder="Tous les événements" search={searchEvents} getLabel={(e) => e.name} onPick={onPickEvent} />
      )}

      {state.themeId ? (
        <div className="flex flex-col gap-2">
          <span className="text-sm font-semibold">Thème</span>
          <Chosen icon={Tag} label={themeLabel ?? "Thème"} remove="Retirer le filtre thème" onRemove={() => onChange({ themeId: null })} />
        </div>
      ) : (
        <SearchPicker<Theme> id="filter-theme" label="Thème" icon={Tag} placeholder="Tous les thèmes" search={searchThemes} getLabel={(t) => t.name} getHint={(t) => (t.uses > 0 ? `${t.uses} fichier${t.uses > 1 ? "s" : ""}` : undefined)} onPick={onPickTheme} />
      )}

      <div className="flex flex-col gap-2">
        <label htmlFor="filter-from" className="text-sm font-semibold">
          Du
        </label>
        <input id="filter-from" type="date" value={state.from} max={state.to || undefined} onChange={(e) => onChange({ from: e.target.value }, true)} className={field} />
      </div>
      <div className="flex flex-col gap-2">
        <label htmlFor="filter-to" className="text-sm font-semibold">
          Au
        </label>
        <input id="filter-to" type="date" value={state.to} min={state.from || undefined} onChange={(e) => onChange({ to: e.target.value }, true)} className={field} />
      </div>
    </div>
  );
}
