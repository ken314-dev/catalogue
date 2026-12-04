import { CalendarDays, Check, Tag, X } from "lucide-react";
import { Dropdown } from "../../core/ui/Dropdown";
import { SearchPicker } from "../../core/ui/SearchPicker";
import { formatDate, searchEvents, searchThemes, type CatalogEvent, type Category, type Theme } from "../catalog";
import type { LibraryState } from "./libraryParams";

const field = "h-11 w-full rounded-xl border border-border bg-surface2 px-3 text-[15px] text-text transition-shadow focus:border-accent focus:shadow-[0_0_0_4px_color-mix(in_srgb,var(--accent)_20%,transparent)]";

// Pastille de filtre : en pointillés tant qu'elle ne filtre rien ; avec un trait plein, le choix et une croix pour le retirer quand elle filtre.
function Pill({ label, active, open, panelId, onToggle, onClear, clearLabel }: { label: string; active: boolean; open: boolean; panelId: string; onToggle: () => void; onClear: () => void; clearLabel: string }) {
  return (
    <span className={`inline-flex items-center rounded-full border text-[13px] transition-colors ${active ? "border-solid border-text bg-surface text-text" : `border-dashed ${open ? "border-muted text-text" : "border-border text-muted hover:border-muted hover:text-text"}`}`}>
      <button type="button" onClick={onToggle} aria-expanded={open} aria-controls={panelId} className={`max-w-[220px] truncate rounded-full py-[7px] ${active ? "pl-3.5 pr-1.5 font-medium" : "px-3.5"}`}>
        {label}
      </button>
      {active && (
        <button type="button" onClick={onClear} aria-label={clearLabel} className="mr-1 flex h-6 w-6 items-center justify-center rounded-full text-muted hover:bg-surface2 hover:text-text">
          <X size={14} strokeWidth={2.25} aria-hidden="true" />
        </button>
      )}
    </span>
  );
}

// Barre de filtres : Catégorie, Thème, Événement, Période. Chaque pastille ouvre une petite fenêtre de choix.
export function LibraryFilters({
  state,
  categories,
  eventLabel,
  themeLabel,
  onChange,
  onPickEvent,
  onPickTheme,
  onClearAll,
  canClear,
}: {
  state: LibraryState;
  categories: Category[];
  eventLabel: string | null;
  themeLabel: string | null;
  onChange: (patch: Partial<LibraryState>, replace?: boolean) => void;
  onPickEvent: (event: CatalogEvent) => void;
  onPickTheme: (theme: Theme) => void;
  onClearAll: () => void;
  canClear: boolean;
}) {
  const category = categories.find((c) => c.id === state.categoryId);
  const periodActive = !!(state.from || state.to);
  const periodLabel = state.from && state.to ? `Du ${formatDate(state.from)} au ${formatDate(state.to)}` : state.from ? `Depuis le ${formatDate(state.from)}` : state.to ? `Jusqu'au ${formatDate(state.to)}` : "Période";

  return (
    <div className="flex flex-wrap items-center gap-2" role="group" aria-label="Filtres">
      <span className="mr-1 text-[13px] text-faint">Filtres :</span>

      <Dropdown button={({ open, toggle, panelId }) => <Pill label={category?.name ?? "Catégorie"} active={!!state.categoryId} open={open} panelId={panelId} onToggle={toggle} onClear={() => onChange({ categoryId: null })} clearLabel="Retirer le filtre catégorie" />}>
        {(close) => (
          <ul className="flex max-h-72 flex-col gap-0.5 overflow-y-auto">
            <li>
              <button type="button" onClick={() => { onChange({ categoryId: null }); close(); }} className="flex w-full items-center justify-between rounded-xl px-3 py-2 text-left text-sm text-muted hover:bg-surface2 hover:text-text">
                Toutes les catégories
                {!state.categoryId && <Check size={16} strokeWidth={2} aria-hidden="true" />}
              </button>
            </li>
            {categories.map((c) => (
              <li key={c.id}>
                <button type="button" onClick={() => { onChange({ categoryId: c.id }); close(); }} className="flex w-full items-center gap-2.5 rounded-xl px-3 py-2 text-left text-sm hover:bg-surface2">
                  <span className="h-2 w-2 shrink-0 rounded-full" style={{ background: c.color }} aria-hidden="true" />
                  <span className="min-w-0 flex-1 truncate">{c.name}</span>
                  {state.categoryId === c.id && <Check size={16} strokeWidth={2} aria-hidden="true" />}
                </button>
              </li>
            ))}
          </ul>
        )}
      </Dropdown>

      <Dropdown panelClassName="w-72 p-3" button={({ open, toggle, panelId }) => <Pill label={themeLabel ?? "Thème"} active={!!state.themeId} open={open} panelId={panelId} onToggle={toggle} onClear={() => onChange({ themeId: null })} clearLabel="Retirer le filtre thème" />}>
        {(close) => (
          <SearchPicker<Theme> id="filter-theme" label="Thème" icon={Tag} placeholder="Chercher un thème" search={searchThemes} getLabel={(t) => t.name} getHint={(t) => (t.uses > 0 ? `${t.uses} fichier${t.uses > 1 ? "s" : ""}` : undefined)} onPick={(t) => { onPickTheme(t); close(); }} />
        )}
      </Dropdown>

      <Dropdown panelClassName="w-72 p-3" button={({ open, toggle, panelId }) => <Pill label={eventLabel ?? "Événement"} active={!!state.eventId} open={open} panelId={panelId} onToggle={toggle} onClear={() => onChange({ eventId: null })} clearLabel="Retirer le filtre événement" />}>
        {(close) => <SearchPicker<CatalogEvent> id="filter-event" label="Événement" icon={CalendarDays} placeholder="Chercher un événement" search={searchEvents} getLabel={(e) => e.name} onPick={(e) => { onPickEvent(e); close(); }} />}
      </Dropdown>

      <Dropdown panelClassName="w-72 p-3" button={({ open, toggle, panelId }) => <Pill label={periodLabel} active={periodActive} open={open} panelId={panelId} onToggle={toggle} onClear={() => onChange({ from: "", to: "" })} clearLabel="Retirer le filtre période" />}>
        {() => (
          <div className="flex flex-col gap-3">
            <div className="flex flex-col gap-1.5">
              <label htmlFor="filter-from" className="text-[13px] font-semibold">
                Du
              </label>
              <input id="filter-from" type="date" value={state.from} max={state.to || undefined} onChange={(e) => onChange({ from: e.target.value }, true)} className={field} />
            </div>
            <div className="flex flex-col gap-1.5">
              <label htmlFor="filter-to" className="text-[13px] font-semibold">
                Au
              </label>
              <input id="filter-to" type="date" value={state.to} min={state.from || undefined} onChange={(e) => onChange({ to: e.target.value }, true)} className={field} />
            </div>
          </div>
        )}
      </Dropdown>

      {canClear && (
        <button type="button" onClick={onClearAll} className="px-2 text-[13px] font-semibold text-accent-text hover:underline">
          Effacer les filtres
        </button>
      )}
    </div>
  );
}
