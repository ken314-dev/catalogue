import { Check, Columns3 } from "lucide-react";
import { Dropdown } from "../../core/ui/Dropdown";
import { COLUMN_CHOICES, type Columns } from "./useViewMode";

// Choix du nombre de fichiers par ligne en grille (3, 4, 5 ou 6). Le 4 convient à la plupart des écrans.
export function ColumnsPicker({ value, onChange }: { value: Columns; onChange: (n: Columns) => void }) {
  return (
    <Dropdown
      align="right"
      panelClassName="w-52"
      button={({ open, toggle, panelId }) => (
        <button type="button" onClick={toggle} aria-expanded={open} aria-controls={panelId} aria-label={`Fichiers par ligne : ${value}`} title="Fichiers par ligne" className={`flex h-[42px] items-center gap-1.5 rounded-xl border bg-surface px-3 text-sm font-medium transition-colors hover:border-muted ${open ? "border-muted text-text" : "border-border text-muted hover:text-text"}`}>
          <Columns3 size={17} strokeWidth={1.75} aria-hidden="true" />
          {value}
        </button>
      )}
    >
      {(close) => (
        <div role="radiogroup" aria-label="Fichiers par ligne" className="flex flex-col gap-0.5">
          <p className="px-3 pb-1 pt-1.5 text-xs font-semibold text-faint">Fichiers par ligne</p>
          {COLUMN_CHOICES.map((n) => (
            <button key={n} type="button" role="radio" aria-checked={value === n} onClick={() => { onChange(n); close(); }} className="flex w-full items-center justify-between rounded-xl px-3 py-2 text-left text-sm hover:bg-surface2">
              <span>
                {n} par ligne
                {n === 4 && <span className="ml-1.5 text-xs text-faint">(par défaut)</span>}
              </span>
              {value === n && <Check size={16} strokeWidth={2} aria-hidden="true" />}
            </button>
          ))}
        </div>
      )}
    </Dropdown>
  );
}
