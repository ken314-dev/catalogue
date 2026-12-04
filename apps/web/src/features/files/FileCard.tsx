import { useState } from "react";
import { Download } from "lucide-react";
import { ApiError } from "../../core/api";
import { fileKinds } from "../../core/ui/fileKinds";
import { formatDate } from "../catalog";
import { fileIcon, fileTypeLabel, photoGradient } from "./fileDisplay";
import { openFile } from "./filesApi";
import { toUiKind, type FileRecord } from "./types";

// Un fichier en carte (affichage en grille) : zone du haut avec l'icône du type (plus tard : la miniature), badge du format,
// titre sur 2 lignes, puis « date · catégorie ». Un clic ouvre le fichier ; le bouton en haut à droite le télécharge.
export function FileCard({ file, onError }: { file: FileRecord; onError: (message: string) => void }) {
  const [busy, setBusy] = useState<"open" | "download" | null>(null);
  const kind = toUiKind(file.kind);
  const k = fileKinds[kind];
  const Icon = fileIcon(file);
  const isPhoto = kind === "photo";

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
    <li className="group relative min-w-0 max-w-[290px] flex-[1_1_calc(50%-8px)] sm:flex-[1_1_200px]">
      <button type="button" onClick={() => run(false)} disabled={busy !== null} aria-label={`Ouvrir ${file.title}`} className="block w-full overflow-hidden rounded-[20px] border border-border bg-surface text-left shadow-card transition-colors hover:border-muted disabled:opacity-60">
        <span className="relative flex h-[124px] items-center justify-center" style={{ background: isPhoto ? photoGradient(file.id) : "var(--surface2)" }}>
          <span className="flex h-[54px] w-[54px] items-center justify-center rounded-full transition-transform duration-200 group-hover:scale-110" style={{ background: isPhoto ? "rgba(255,255,255,0.22)" : k.bg, color: isPhoto ? "#fff" : k.fg }}>
            <Icon size={24} strokeWidth={1.75} aria-hidden="true" />
          </span>
          <span className="absolute left-2.5 top-2.5 rounded-full border border-border bg-surface px-[9px] py-[3px] text-[11px] font-bold text-text">{fileTypeLabel(file)}</span>
        </span>
        <span className="block px-4 pb-4 pt-3.5">
          <span className="line-clamp-2 min-h-9 text-sm font-semibold leading-[1.3]">{file.title}</span>
          <span className="mt-2 block truncate text-xs text-muted">
            {date}
            {file.category ? ` · ${file.category.name}` : ""}
          </span>
        </span>
      </button>
      <button type="button" onClick={() => run(true)} disabled={busy !== null} aria-label={`Télécharger ${file.title}`} className="absolute right-2.5 top-2.5 flex h-8 w-8 items-center justify-center rounded-full border border-border bg-surface text-muted opacity-0 transition-opacity hover:text-text focus-visible:opacity-100 group-hover:opacity-100 disabled:opacity-60 [@media(hover:none)]:opacity-100">
        <Download size={16} strokeWidth={1.75} aria-hidden="true" />
      </button>
    </li>
  );
}
