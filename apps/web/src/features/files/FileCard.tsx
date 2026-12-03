import { useState } from "react";
import { CalendarDays, Download } from "lucide-react";
import { ApiError } from "../../core/api";
import { fileKinds } from "../../core/ui/fileKinds";
import { formatDate } from "../catalog";
import { fileIcon, fileTypeLabel } from "./fileDisplay";
import { openFile } from "./filesApi";
import { formatSize, toUiKind, type FileRecord } from "./types";

// Un fichier en carte (affichage en grille) : la zone du haut montre l'icône du type
// (plus tard : la miniature), un clic sur la carte ouvre le fichier, le bouton en haut à droite le télécharge.
export function FileCard({ file, onError }: { file: FileRecord; onError: (message: string) => void }) {
  const [busy, setBusy] = useState<"open" | "download" | null>(null);
  const k = fileKinds[toUiKind(file.kind)];
  const Icon = fileIcon(file);

  async function run(download: boolean) {
    setBusy(download ? "download" : "open");
    try {
      await openFile(file.id, download);
    } catch (err) {
      onError(err instanceof ApiError ? err.message : "Impossible d'ouvrir le fichier.");
    } finally {
      setBusy(null);
    }
  }

  return (
    <li className="group relative min-w-0 overflow-hidden rounded-2xl border border-border bg-surface transition-colors hover:border-muted">
      <button type="button" onClick={() => run(false)} disabled={busy !== null} aria-label={`Ouvrir ${file.title}`} className="flex w-full flex-col text-left disabled:opacity-60">
        <span className="flex aspect-[4/3] items-center justify-center" style={{ background: k.bg, color: k.fg }}>
          <Icon size={44} strokeWidth={1.5} className="transition-transform duration-200 group-hover:scale-110" aria-hidden="true" />
        </span>
        <span className="flex min-w-0 flex-col gap-1.5 p-3">
          <span className="line-clamp-2 text-[15px] font-semibold leading-snug">{file.title}</span>
          <span className="flex min-w-0 flex-wrap items-center gap-x-2.5 gap-y-0.5 text-sm text-muted">
            {file.category && (
              <span className="inline-flex min-w-0 items-center gap-1.5">
                <span className="h-2 w-2 shrink-0 rounded-full" style={{ background: file.category.color }} aria-hidden="true" />
                <span className="truncate">{file.category.name}</span>
              </span>
            )}
          </span>
          <span className="text-sm text-muted">
            {fileTypeLabel(file)}, {formatDate(file.docDate ?? file.createdAt.slice(0, 10))}, {formatSize(file.sizeBytes)}
          </span>
          {file.event && (
            <span className="inline-flex min-w-0 items-center gap-1 text-sm text-muted">
              <CalendarDays size={14} strokeWidth={1.75} className="shrink-0" aria-hidden="true" />
              <span className="truncate">{file.event.name}</span>
            </span>
          )}
        </span>
      </button>
      <button type="button" onClick={() => run(true)} disabled={busy !== null} aria-label={`Télécharger ${file.title}`} className="absolute right-2 top-2 flex h-9 w-9 items-center justify-center rounded-full bg-surface/90 text-muted shadow-sm backdrop-blur transition-colors hover:text-text disabled:opacity-60">
        <Download size={17} strokeWidth={1.75} aria-hidden="true" />
      </button>
    </li>
  );
}
