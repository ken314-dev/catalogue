import { LayoutGrid, List } from "lucide-react";
import type { ViewMode } from "./useViewMode";

// Bouton double : affichage en liste ou en grille.
export function ViewToggle({ value, onChange }: { value: ViewMode; onChange: (mode: ViewMode) => void }) {
  const base = "flex h-10 w-10 items-center justify-center rounded-xl transition-colors";
  const item = (mode: ViewMode, label: string, Icon: typeof List) => (
    <button type="button" aria-pressed={value === mode} aria-label={label} title={label} onClick={() => onChange(mode)} className={`${base} ${value === mode ? "bg-surface2 text-text" : "text-muted hover:text-text"}`}>
      <Icon size={19} strokeWidth={1.75} aria-hidden="true" />
    </button>
  );
  return (
    <div role="group" aria-label="Affichage" className="flex h-12 shrink-0 items-center gap-0.5 rounded-2xl border border-border bg-surface p-1">
      {item("list", "Affichage en liste", List)}
      {item("grid", "Affichage en grille", LayoutGrid)}
    </div>
  );
}
