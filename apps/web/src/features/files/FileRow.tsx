import { useState } from "react";
import { Download } from "lucide-react";
import { ApiError } from "../../core/api";
import { fileKinds } from "../../core/ui/fileKinds";
import { formatDate } from "../catalog";
import { fileIcon, fileTypeLabel } from "./fileDisplay";
import { openFile } from "./filesApi";
import { toUiKind, type FileRecord } from "./types";

// Une ligne de fichier (affichage en liste) : icône, titre et événement, catégorie, date, format.
// Un clic sur la ligne ouvre le fichier ; le bouton à droite le télécharge.
export function FileRow({ file, onError }: { file: FileRecord; onError: (message: string) => void }) {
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
    <li className="flex items-center gap-1 border-b border-border last:border-b-0">
      <button type="button" onClick={() => run(false)} disabled={busy !== null} aria-label={`Ouvrir ${file.title}`} className="flex min-w-0 flex-1 flex-wrap items-center gap-x-4 gap-y-1 rounded-2xl px-2 py-3 text-left transition-colors hover:bg-surface2 disabled:opacity-60">
        <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full" style={{ background: k.bg, color: k.fg }}>
          <Icon size={20} strokeWidth={1.75} aria-hidden="true" />
        </span>
        <span className="min-w-0 flex-[3_1_220px]">
          <span className="block truncate text-[15px] font-semibold">{file.title}</span>
          <span className="mt-0.5 block truncate text-[13px] text-muted">{file.event?.name ?? "Aucun événement"}</span>
        </span>
        <span className="min-w-0 flex-[1_1_110px] truncate text-[13px] text-muted">{file.category?.name ?? ""}</span>
        <span className="min-w-0 flex-[1_1_110px] text-[13px] text-muted">{formatDate(file.docDate ?? file.createdAt.slice(0, 10))}</span>
        <span className="w-[60px] shrink-0 text-right text-[13px] font-bold">{fileTypeLabel(file)}</span>
      </button>
      <button type="button" onClick={() => run(true)} disabled={busy !== null} aria-label={`Télécharger ${file.title}`} className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full text-muted transition-colors hover:bg-surface2 hover:text-text disabled:opacity-60">
        <Download size={18} strokeWidth={1.75} aria-hidden="true" />
      </button>
    </li>
  );
}
