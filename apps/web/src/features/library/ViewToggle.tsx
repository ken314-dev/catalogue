import { LayoutGrid, List } from "lucide-react";
import type { ViewMode } from "./useViewMode";

// Bouton double : affichage en grille ou en liste.
export function ViewToggle({ value, onChange }: { value: ViewMode; onChange: (mode: ViewMode) => void }) {
  const item = (mode: ViewMode, label: string, Icon: typeof List) => (
    <button type="button" aria-pressed={value === mode} aria-label={label} title={label} onClick={() => onChange(mode)} className={`flex h-[34px] w-9 items-center justify-center rounded-[9px] text-text transition-colors ${value === mode ? "bg-surface2" : "hover:bg-surface2/60"}`}>
      <Icon size={18} strokeWidth={1.75} aria-hidden="true" />
    </button>
  );
  return (
    <div role="group" aria-label="Affichage" className="flex rounded-xl border border-border bg-surface p-[3px]">
      {item("grid", "Affichage en grille", LayoutGrid)}
      {item("list", "Affichage en liste", List)}
    </div>
  );
}
