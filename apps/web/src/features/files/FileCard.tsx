import { useState } from "react";
import { useNavigate } from "react-router-dom";
import { Download } from "lucide-react";
import { ApiError } from "../../core/api";
import { API_URL } from "../../core/config";
import { FloatingMenu, MoreButton, useContextMenu } from "../../core/ui/FloatingMenu";
import { fileKinds } from "../../core/ui/fileKinds";
import { formatDate } from "../catalog";
import { FavoriteButton, useFavorite } from "./FavoriteButton";
import { fileIcon, fileTypeLabel, photoGradient } from "./fileDisplay";
import { fileMenuItems, type FileExplorer } from "./fileMenu";
import { filePagePath, openFile } from "./filesApi";
import { SelectBox } from "./SelectBox";
import { toUiKind, type FileRecord } from "./types";

// Un fichier en carte (affichage en grille) : zone du haut avec la miniature (PDF et photos) ou l'icône du type, badge du format,
// titre sur 2 lignes, puis « date · catégorie ». Un clic ouvre le fichier (ou le sélectionne si d'autres le sont) ;
// en haut à droite : le menu « ⋯ » (aussi au clic droit) et le téléchargement ; en bas de la zone du haut : la case de sélection (à gauche) et l'étoile des favoris (à droite).
export function FileCard({ file, onError, explorer, columns }: { file: FileRecord; onError: (message: string) => void; explorer?: FileExplorer; columns?: number }) {
  // `columns` : nombre de fichiers par ligne choisi sur ordinateur (la grille impose alors la largeur). À 5 ou 6, la carte est plus compacte.
  const dense = (columns ?? 0) >= 5;
  const thumbH = dense ? 96 : 124;
  const [busy, setBusy] = useState<"download" | null>(null);
  const navigate = useNavigate();
  const ctx = useContextMenu();
  const kind = toUiKind(file.kind);
  const k = fileKinds[kind];
  const Icon = fileIcon(file);
  const isPhoto = kind === "photo";
  const canSelect = !!explorer?.canManage;
  const fav = useFavorite(file, onError);
  const [thumbBroken, setThumbBroken] = useState(false);
  const thumb = file.thumbUrl && !thumbBroken ? `${API_URL}${file.thumbUrl}` : null;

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
  const date = formatDate(file.docDate ?? file.createdAt.slice(0, 10));

  return (
    <li className={`group relative min-w-0 max-w-[290px] flex-[1_1_calc(50%-8px)] sm:flex-[1_1_200px] ${columns ? "lg:max-w-none" : ""}`} draggable={canSelect} onDragStart={explorer?.onDragStart} onDragEnd={explorer?.onDragEnd} onContextMenu={ctx.onContextMenu}>
      <button
        type="button"
        onClick={(e) => (canSelect && (explorer?.selecting || e.ctrlKey || e.metaKey) ? explorer?.onToggle() : open())}
        disabled={busy !== null}
        aria-label={`Ouvrir ${file.title}`}
        className={`block w-full overflow-hidden rounded-[20px] border bg-surface text-left shadow-card lift hover:border-muted disabled:opacity-60 ${explorer?.selected ? "border-accent ring-2 ring-accent/50" : "border-border"}`}
      >
        <span className="relative flex items-center justify-center" style={{ height: thumbH, background: isPhoto ? photoGradient(file.id) : "var(--surface2)" }}>
          {thumb ? (
            <img src={thumb} alt="" loading="lazy" draggable={false} onError={() => setThumbBroken(true)} className="absolute inset-0 h-full w-full object-cover object-top" />
          ) : (
            <span className="flex h-[54px] w-[54px] items-center justify-center rounded-full transition-transform duration-200 group-hover:scale-110" style={{ background: isPhoto ? "rgba(255,255,255,0.22)" : k.bg, color: isPhoto ? "#fff" : k.fg }}>
              <Icon size={24} strokeWidth={1.75} aria-hidden="true" />
            </span>
          )}
          <span className="absolute left-2.5 top-2.5 rounded-full border border-border bg-surface px-[9px] py-[3px] text-[11px] font-bold text-text">{fileTypeLabel(file)}</span>
        </span>
        <span className={`block ${dense ? "px-3 pb-3 pt-3" : "px-4 pb-4 pt-3.5"}`}>
          <span className={`line-clamp-2 min-h-9 font-semibold leading-[1.3] ${dense ? "text-[13px]" : "text-sm"}`}>{file.title}</span>
          <span className="mt-2 line-clamp-2 block text-xs text-muted">
            {date}
            {file.category ? ` · ${file.category.name}` : ""}
          </span>
        </span>
      </button>
      {canSelect && explorer && <SelectBox checked={explorer.selected} visible={explorer.selecting} label={`Sélectionner ${file.title}`} onToggle={explorer.onToggle} className="absolute left-2.5" style={{ top: thumbH - 34 }} />}
      <FavoriteButton favorite={fav.favorite} onToggle={fav.toggle} title={file.title} style={{ top: thumbH - 36 }} className={`absolute right-2.5 h-8 w-8 border border-border bg-surface transition-opacity focus-visible:opacity-100 group-hover:opacity-100 [@media(hover:none)]:opacity-100 ${fav.favorite ? "opacity-100" : "opacity-0"}`} />
      <div className="absolute right-2.5 top-2.5 flex items-center gap-1.5 opacity-0 transition-opacity focus-within:opacity-100 group-hover:opacity-100 [@media(hover:none)]:opacity-100">
        <MoreButton items={items} label={`Actions pour ${file.title}`} className="h-8 w-8 border border-border bg-surface" />
        <button type="button" onClick={download} disabled={busy !== null} aria-label={`Télécharger ${file.title}`} className={`${dense ? "hidden " : ""}flex h-8 w-8 items-center justify-center rounded-full border border-border bg-surface text-muted transition-colors hover:text-text disabled:opacity-60`}>
          <Download size={16} strokeWidth={1.75} aria-hidden="true" />
        </button>
      </div>
      {ctx.at && <FloatingMenu x={ctx.at.x} y={ctx.at.y} items={items} onClose={ctx.close} />}
    </li>
  );
}
