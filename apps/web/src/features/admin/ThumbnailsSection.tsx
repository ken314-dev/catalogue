import { useRef, useState } from "react";
import { CheckCircle2, ImagePlus, Square } from "lucide-react";
import { Button } from "../../core/ui/Button";
import { getFileBytes, makeThumbnail, uploadThumbnail, useNotifyFilesChanged } from "../files";
import { getMissingThumbnails, type MissingThumb } from "./adminApi";
import { useLoad } from "./useLoad";
import { Loading } from "./ui";

type Run = { state: "idle" } | { state: "running"; done: number; failed: number; total: number; current: string } | { state: "finished"; done: number; failed: number; stopped: boolean };

// Crée d'un coup les miniatures manquantes (PDF et photos). Le travail se fait dans le navigateur, fichier par fichier :
// laisse cette page ouverte jusqu'à la fin ; on peut arrêter et reprendre plus tard.
export function ThumbnailsSection() {
  const { data, error, reload } = useLoad(getMissingThumbnails);
  const notify = useNotifyFilesChanged();
  const [run, setRun] = useState<Run>({ state: "idle" });
  const stop = useRef(false);

  async function start(files: MissingThumb[]) {
    stop.current = false;
    let done = 0;
    let failed = 0;
    for (const f of files) {
      if (stop.current) break;
      setRun({ state: "running", done, failed, total: files.length, current: f.title });
      try {
        const bytes = await getFileBytes(f.id, false);
        const mime = f.kind === "image" ? f.mimeType : "application/pdf";
        const blob = await makeThumbnail(new Blob([bytes], { type: mime }), mime);
        if (!blob) throw new Error("miniature impossible");
        await uploadThumbnail(f.id, blob);
        done++;
      } catch {
        failed++;
      }
    }
    setRun({ state: "finished", done, failed, stopped: stop.current });
    notify();
    reload();
  }

  if (!data) return <Loading error={error} onRetry={reload} />;
  const running = run.state === "running";
  const pct = run.state === "running" ? Math.round(((run.done + run.failed) / run.total) * 100) : 0;

  return (
    <div className="flex max-w-2xl flex-col gap-4">
      <div className="flex flex-col gap-4 rounded-[22px] border border-border bg-surface p-5 shadow-card">
        <div>
          <p className="text-[17px] font-bold tracking-tight">{data.total === 0 ? "Toutes les miniatures sont créées" : `${data.total} miniature${data.total > 1 ? "s" : ""} manquante${data.total > 1 ? "s" : ""}`}</p>
          <p className="mt-1 text-sm text-muted">
            Seuls les PDF et les photos ont une miniature (première page ou image réduite). Elle s'affiche dans la grille de la bibliothèque. Laisse cette page ouverte pendant la création.
          </p>
        </div>

        {running && (
          <div className="flex flex-col gap-2" role="status" aria-live="polite">
            <div className="h-2.5 overflow-hidden rounded-full bg-surface2" role="progressbar" aria-valuenow={pct} aria-valuemin={0} aria-valuemax={100} aria-label="Progression">
              <div className="h-full rounded-full transition-[width] duration-200" style={{ width: `${pct}%`, background: "linear-gradient(90deg, var(--btn-a), var(--btn-b))" }} />
            </div>
            <p className="truncate text-[13px] text-muted">
              {run.done + run.failed} sur {run.total} : {run.current}
            </p>
          </div>
        )}

        {run.state === "finished" && (
          <p className="flex items-start gap-2 text-sm" role="status">
            <CheckCircle2 size={18} strokeWidth={1.75} className="mt-0.5 shrink-0 text-accent-text" aria-hidden="true" />
            <span>
              {run.stopped ? "Arrêté : " : "Terminé : "}
              {run.done} miniature{run.done > 1 ? "s" : ""} créée{run.done > 1 ? "s" : ""}
              {run.failed > 0 ? `, ${run.failed} impossible${run.failed > 1 ? "s" : ""} (fichier illisible ou protégé)` : ""}.
            </span>
          </p>
        )}

        <div className="flex flex-wrap gap-2">
          {running ? (
            <Button variant="ghost" icon={Square} onClick={() => (stop.current = true)}>
              Arrêter
            </Button>
          ) : (
            <Button variant="solid" icon={ImagePlus} disabled={data.files.length === 0} onClick={() => void start(data.files)}>
              Créer les miniatures manquantes
            </Button>
          )}
        </div>
      </div>
    </div>
  );
}
