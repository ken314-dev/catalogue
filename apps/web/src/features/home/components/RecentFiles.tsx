import { useMemo, useState } from "react";
import { Check, ChevronDown } from "lucide-react";
import { ApiError } from "../../../core/api";
import { Dropdown } from "../../../core/ui/Dropdown";
import { fileKinds } from "../../../core/ui/fileKinds";
import { formatDate } from "../../catalog";
import { fileIcon, fileTypeLabel, openFile, toUiKind, type FileRecord } from "../../files";

const DAY = 86_400_000;
type Period = "week" | "month" | "all";
const PERIODS: { value: Period; label: string; days: number }[] = [
  { value: "week", label: "Cette semaine", days: 7 },
  { value: "month", label: "Ce mois", days: 30 },
  { value: "all", label: "Tout", days: Infinity },
];
const MAX_ROWS = 7;

// Derniers fichiers ajoutés (date d'ajout), sur la période choisie. Au départ : la plus courte période qui contient au moins un fichier.
// Un clic ouvre le fichier.
export function RecentFiles({ files }: { files: FileRecord[] }) {
  const [error, setError] = useState<string | null>(null);
  const [chosen, setChosen] = useState<Period | null>(null);

  const inPeriod = (p: Period) => files.filter((f) => Date.now() - new Date(f.createdAt).getTime() <= PERIODS.find((x) => x.value === p)!.days * DAY);
  const auto = useMemo<Period>(() => (["week", "month"] as Period[]).find((p) => files.some((f) => Date.now() - new Date(f.createdAt).getTime() <= PERIODS.find((x) => x.value === p)!.days * DAY)) ?? "all", [files]);
  const period = chosen ?? auto;
  const shown = inPeriod(period).slice(0, MAX_ROWS);

  async function open(id: string) {
    setError(null);
    try {
      await openFile(id);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Impossible d'ouvrir le fichier.");
    }
  }

  return (
    <section className="overflow-hidden rounded-[22px] border border-border bg-surface shadow-card">
      <div className="flex items-center justify-between border-b border-border bg-surface2 px-[22px] py-5">
        <h2 className="text-lg font-bold tracking-tight">Derniers ajouts</h2>
        <Dropdown
          align="right"
          panelClassName="w-44"
          button={({ open, toggle, panelId }) => (
            <button type="button" onClick={toggle} aria-expanded={open} aria-controls={panelId} className="flex items-center gap-1.5 text-[13px] text-muted transition-colors hover:text-text">
              {PERIODS.find((p) => p.value === period)?.label}
              <ChevronDown size={14} strokeWidth={2} className={`transition-transform ${open ? "rotate-180" : ""}`} aria-hidden="true" />
            </button>
          )}
        >
          {(close) => (
            <ul className="flex flex-col gap-0.5">
              {PERIODS.map((p) => (
                <li key={p.value}>
                  <button type="button" onClick={() => { setChosen(p.value); close(); }} className="flex w-full items-center justify-between rounded-xl px-3 py-2 text-left text-sm hover:bg-surface2">
                    {p.label}
                    {period === p.value && <Check size={16} strokeWidth={2} aria-hidden="true" />}
                  </button>
                </li>
              ))}
            </ul>
          )}
        </Dropdown>
      </div>
      {shown.length === 0 ? (
        <p className="px-[22px] py-5 text-sm text-muted">{files.length === 0 ? "Aucun fichier pour le moment. Les derniers fichiers ajoutés apparaîtront ici." : "Aucun ajout sur cette période. Choisis « Tout » pour voir les plus anciens."}</p>
      ) : (
        <ul className="flex flex-col px-3.5 pb-3.5 pt-2">
          {shown.map((f) => {
            const k = fileKinds[toUiKind(f.kind)];
            const Icon = fileIcon(f);
            return (
              <li key={f.id}>
                <button type="button" onClick={() => open(f.id)} className="flex w-full items-center gap-3.5 rounded-[14px] px-2 py-3 text-left transition-colors hover:bg-surface2">
                  <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full" style={{ background: k.bg, color: k.fg }}>
                    <Icon size={20} strokeWidth={1.75} aria-hidden="true" />
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-[15px] font-semibold">{f.title}</span>
                    <span className="mt-0.5 block text-[13px] text-muted">{formatDate(f.docDate ?? f.createdAt.slice(0, 10))}</span>
                  </span>
                  <span className="shrink-0 text-right">
                    <span className="block text-sm font-bold">{fileTypeLabel(f)}</span>
                    <span className="mt-0.5 block text-xs text-muted">{f.category?.name ?? ""}</span>
                  </span>
                </button>
              </li>
            );
          })}
        </ul>
      )}
      {error && (
        <p role="alert" className="px-[22px] pb-4 text-sm text-bad">
          {error}
        </p>
      )}
    </section>
  );
}
