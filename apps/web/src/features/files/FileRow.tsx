import { useState } from "react";
import { CalendarDays, Download, Folder } from "lucide-react";
import { ApiError } from "../../core/api";
import { fileKinds } from "../../core/ui/fileKinds";
import { formatDate } from "../catalog";
import { fileIcon, fileTypeLabel } from "./fileDisplay";
import { openFile } from "./filesApi";
import { formatSize, toUiKind, type FileRecord } from "./types";

// Une ligne de fichier : un clic ouvre le fichier, le bouton à droite le télécharge.
// `showFolder` : affiche aussi le dossier (utile dans les résultats de recherche, qui couvrent tous les dossiers).
export function FileRow({ file, showFolder = false, onError }: { file: FileRecord; showFolder?: boolean; onError: (message: string) => void }) {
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

  const date = formatDate(file.docDate ?? file.createdAt.slice(0, 10));

  return (
    <li className="flex items-center gap-2 border-b border-border last:border-b-0">
      <button type="button" onClick={() => run(false)} disabled={busy !== null} aria-label={`Ouvrir ${file.title}`} className="group -mx-1 flex min-w-0 flex-1 items-center gap-3 rounded-2xl px-1 py-3 text-left transition-colors hover:bg-surface2 disabled:opacity-60 sm:-mx-2 sm:px-2">
        <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full" style={{ background: k.bg, color: k.fg }}>
          <Icon size={20} strokeWidth={1.75} aria-hidden="true" />
        </span>
        <span className="min-w-0 flex-1">
          <span className="block truncate text-[15px] font-semibold">{file.title}</span>
          <span className="mt-0.5 flex flex-wrap items-center gap-x-3 gap-y-0.5 text-sm text-muted">
            {file.category && (
              <span className="inline-flex items-center gap-1.5">
                <span className="h-2 w-2 rounded-full" style={{ background: file.category.color }} aria-hidden="true" />
                {file.category.name}
              </span>
            )}
            <span>
              {fileTypeLabel(file)}, {date}, {formatSize(file.sizeBytes)}
            </span>
            {file.event && (
              <span className="inline-flex min-w-0 items-center gap-1">
                <CalendarDays size={14} strokeWidth={1.75} className="shrink-0" aria-hidden="true" />
                <span className="truncate">{file.event.name}</span>
              </span>
            )}
            {showFolder && file.folder && (
              <span className="inline-flex min-w-0 items-center gap-1">
                <Folder size={14} strokeWidth={1.75} className="shrink-0" aria-hidden="true" />
                <span className="truncate">{file.folder.name}</span>
              </span>
            )}
          </span>
          {file.themes.length > 0 && (
            <span className="mt-1.5 hidden flex-wrap gap-1.5 sm:flex">
              {file.themes.slice(0, 4).map((t) => (
                <span key={t.id} className="rounded-full border border-border px-2 py-0.5 text-xs text-muted">
                  {t.name}
                </span>
              ))}
              {file.themes.length > 4 && <span className="px-1 py-0.5 text-xs text-faint">+{file.themes.length - 4}</span>}
            </span>
          )}
        </span>
      </button>
      <button type="button" onClick={() => run(true)} disabled={busy !== null} aria-label={`Télécharger ${file.title}`} className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full text-muted transition-colors hover:bg-surface2 hover:text-text disabled:opacity-60">
        <Download size={19} strokeWidth={1.75} aria-hidden="true" />
      </button>
    </li>
  );
}
