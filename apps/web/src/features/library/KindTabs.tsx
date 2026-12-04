import type { KindCounts } from "../files";
import type { KindParam } from "./libraryParams";

const TABS: { value: KindParam | null; label: string; count: keyof KindCounts }[] = [
  { value: null, label: "Tous", count: "all" },
  { value: "pdf", label: "Documents", count: "document" },
  { value: "audio", label: "Audios", count: "audio" },
  { value: "photo", label: "Photos", count: "image" },
];

// Onglets « Tous, Documents, Audios, Photos » avec le nombre de fichiers de chacun (selon les autres critères en cours).
export function KindTabs({ value, counts, onChange }: { value: KindParam | null; counts: KindCounts | null; onChange: (kind: KindParam | null) => void }) {
  return (
    <div role="group" aria-label="Filtrer par type" className="flex flex-wrap gap-2">
      {TABS.map((t) => {
        const on = value === t.value;
        return (
          <button key={t.label} type="button" aria-pressed={on} onClick={() => onChange(t.value)} className={`rounded-full border px-4 py-[9px] text-sm font-semibold transition-colors ${on ? "border-text bg-text text-bg" : "border-border bg-surface text-muted hover:border-muted hover:text-text"}`}>
            {t.label}
            {counts && <span className="ml-1.5 font-medium opacity-80">{counts[t.count]}</span>}
          </button>
        );
      })}
    </div>
  );
}
