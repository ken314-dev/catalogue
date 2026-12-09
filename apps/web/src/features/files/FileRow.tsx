import { useState } from "react";
import { useNavigate } from "react-router-dom";
import { Download } from "lucide-react";
import { ApiError } from "../../core/api";
import { FloatingMenu, MoreButton, useContextMenu } from "../../core/ui/FloatingMenu";
import { fileKinds } from "../../core/ui/fileKinds";
import { formatDate } from "../catalog";
import { FavoriteButton, useFavorite } from "./FavoriteButton";
import { fileIcon, fileTypeLabel } from "./fileDisplay";
import { fileMenuItems, type FileExplorer } from "./fileMenu";
import { filePagePath, openFile } from "./filesApi";
import { SelectBox } from "./SelectBox";
import { toUiKind, type FileRecord } from "./types";

// Une ligne de fichier (affichage en liste) : case de sélection, icône, titre et événement, catégorie, date, format.
// Un clic sur la ligne ouvre le fichier (ou le sélectionne si d'autres le sont) ; à droite : téléchargement et menu « ⋯ » (aussi au clic droit).
export function FileRow({ file, onError, explorer }: { file: FileRecord; onError: (message: string) => void; explorer?: FileExplorer }) {
  const [busy, setBusy] = useState<"download" | null>(null);
  const navigate = useNavigate();
  const ctx = useContextMenu();
  const k = fileKinds[toUiKind(file.kind)];
  const Icon = fileIcon(file);
  const canSelect = !!explorer?.canManage;
  const fav = useFavorite(file, onError);

  // « Ouvrir » affiche la page du fichier (lecteur et fiche) ; seul le téléchargement passe par un lien temporaire.
  const open = () => navigate(filePagePath(file.id));
  async function download() {
    setBusy("download");
    try {
      await openFile(file.id, true);
    } catch (err) {
      onError(err instanceof ApiError ? err.message : "Impossible d'ouvrir le fichier.");
    } finally {
      setBusy(null);
    }
  }

  const items = fileMenuItems((d) => (d ? void download() : open()), explorer);

  return (
    <li className={`group flex items-center gap-1 border-b border-border last:border-b-0 ${explorer?.selected ? "bg-accent/10" : ""}`} draggable={canSelect} onDragStart={explorer?.onDragStart} onDragEnd={explorer?.onDragEnd} onContextMenu={ctx.onContextMenu}>
      {canSelect && explorer && <SelectBox checked={explorer.selected} visible={explorer.selecting} label={`Sélectionner ${file.title}`} onToggle={explorer.onToggle} className="ml-1.5 shrink-0" />}
      <button
        type="button"
        onClick={(e) => (canSelect && (explorer?.selecting || e.ctrlKey || e.metaKey) ? explorer?.onToggle() : open())}
        disabled={busy !== null}
        aria-label={`Ouvrir ${file.title}`}
        className="flex min-w-0 flex-1 flex-wrap items-center gap-x-4 gap-y-1 rounded-2xl px-2 py-3 text-left transition-colors hover:bg-surface2 disabled:opacity-60"
      >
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
      <FavoriteButton favorite={fav.favorite} onToggle={fav.toggle} title={file.title} className={`h-10 w-10 shrink-0 hover:bg-surface2 transition-opacity focus-visible:opacity-100 group-hover:opacity-100 [@media(hover:none)]:opacity-100 ${fav.favorite ? "opacity-100" : "opacity-0"}`} />
      <button type="button" onClick={download} disabled={busy !== null} aria-label={`Télécharger ${file.title}`} className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full text-muted transition-colors hover:bg-surface2 hover:text-text disabled:opacity-60">
        <Download size={18} strokeWidth={1.75} aria-hidden="true" />
      </button>
      <MoreButton items={items} label={`Actions pour ${file.title}`} className="h-10 w-10 shrink-0 hover:bg-surface2" />
      {ctx.at && <FloatingMenu x={ctx.at.x} y={ctx.at.y} items={items} onClose={ctx.close} />}
    </li>
  );
}
