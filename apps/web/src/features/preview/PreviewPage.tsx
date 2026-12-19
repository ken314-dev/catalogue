import { useEffect, useMemo, useRef, useState } from "react";
import { Link, useLocation, useNavigate, useParams, useSearchParams } from "react-router-dom";
import { ChevronLeft, Download, FileQuestion, Loader2, Star, Trash2 } from "lucide-react";
import { ApiError } from "../../core/api";
import { Button } from "../../core/ui/Button";
import { ConfirmDialog } from "../../core/ui/ConfirmDialog";
import { fileKinds } from "../../core/ui/fileKinds";
import { usePageTitle } from "../../layout/pageHeader";
import { useUser } from "../auth";
import { fileIcon, fileTypeLabel, filePagePath, formatSize, getFile, getFileBytes, listFiles, makeThumbnail, openFile, thumbnailFromSource, toUiKind, trashFile, uploadThumbnail, useFavorite, useFilesVersion, useNotifyFilesChanged, type FileRecord } from "../files";
import { pathLabel, useFolders } from "../folders";
import { ShareCard } from "../share";
import { AudioPlayer } from "./AudioPlayer";
import { EditFileDialog } from "./EditFileDialog";
import { InfoCard } from "./InfoCard";
import { PdfViewer } from "./PdfViewer";
import { PhotoViewer } from "./PhotoViewer";

// Page d'un fichier : lecteur à gauche (PDF, audio ou photo), fiche et actions à droite.
// Les autres formats (Word, Excel...) ne s'affichent pas dans le navigateur : la page propose de les télécharger.
export function PreviewPage() {
  const { id = "" } = useParams();
  const [searchParams] = useSearchParams();
  const location = useLocation();
  const cameFrom = (location.state as { back?: { to?: string; label?: string } } | null)?.back;
  const navigate = useNavigate();
  const user = useUser();
  const notify = useNotifyFilesChanged();
  const version = useFilesVersion();
  const { folders } = useFolders(version);
  const [file, setFile] = useState<FileRecord | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [pages, setPages] = useState<number | null>(null);
  const [editing, setEditing] = useState(false);
  const [trashing, setTrashing] = useState(false);
  const [downloading, setDownloading] = useState(false);
  const [actionError, setActionError] = useState<string | null>(null);
  const [photos, setPhotos] = useState<string[]>([]);
  const fav = useFavorite(file, setActionError);
  const triedThumb = useRef<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    setFile(null);
    setError(null);
    setPages(null);
    setActionError(null);
    getFile(id).then(
      (f) => !cancelled && setFile(f),
      (err) => !cancelled && setError(err instanceof ApiError ? err.message : "Impossible de charger ce fichier."),
    );
    return () => {
      cancelled = true;
    };
  }, [id]);

  // Photos du même dossier, pour passer de l'une à l'autre.
  const imageFolder = file?.kind === "image" ? (file.folder?.id ?? "root") : null;
  useEffect(() => {
    if (!imageFolder) return setPhotos([]);
    let cancelled = false;
    listFiles({ kind: "image", folder: imageFolder }, "date", 200, 0).then(
      (r) => !cancelled && setPhotos(r.files.map((f) => f.id)),
      () => !cancelled && setPhotos([]),
    );
    return () => {
      cancelled = true;
    };
  }, [imageFolder, version]);

  // Anciens fichiers sans miniature : la première personne autorisée qui ouvre un PDF ou une photo la crée (une seule tentative par fichier).
  const canWrite = user.role !== "reader";
  const needsThumb = !!file && canWrite && !file.thumbUrl && triedThumb.current !== file.id;
  const saveThumb = (fileId: string, blob: Blob | null) => {
    if (!blob) return;
    uploadThumbnail(fileId, blob)
      .then(() => getFile(fileId))
      .then((fresh) => setFile((cur) => (cur && cur.id === fresh.id ? { ...cur, thumbUrl: fresh.thumbUrl } : cur)))
      .catch(() => {});
  };
  useEffect(() => {
    if (!file || file.kind !== "image" || !needsThumb) return;
    triedThumb.current = file.id;
    const { id: fileId, mimeType } = file;
    getFileBytes(fileId, false)
      .then((bytes) => makeThumbnail(new Blob([bytes], { type: mimeType }), mimeType))
      .then((blob) => saveThumb(fileId, blob))
      .catch(() => {});
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [file?.id, file?.kind, needsThumb]);

  const path = pathLabel(folders, file?.folder?.id ?? null);
  // Arrivé depuis la page Recherche : le lien de retour y ramène, avec la même recherche.
  const fromSearch = cameFrom?.to?.startsWith("/recherche") ? cameFrom.to : null;
  const back = useMemo(
    () => (fromSearch ? { to: fromSearch, label: "Recherche" } : { to: file?.folder ? `/bibliotheque?dossier=${file.folder.id}` : "/bibliotheque", label: ["Bibliothèque", path || file?.folder?.name].filter(Boolean).join(" / ") }),
    [file?.folder, path, fromSearch],
  );
  usePageTitle(file?.title ?? (error ? "Fichier introuvable" : "Fichier"), back);

  if (error) {
    return (
      <div className="mx-auto flex max-w-md flex-col items-center gap-4 rounded-[22px] border border-border bg-surface p-8 text-center shadow-card">
        <FileQuestion size={40} strokeWidth={1.5} className="text-faint" aria-hidden="true" />
        <p role="alert" className="font-semibold">
          {error}
        </p>
        <Button variant="ghost" onClick={() => navigate("/bibliotheque")}>
          Retour à la bibliothèque
        </Button>
      </div>
    );
  }
  if (!file) {
    return (
      <div className="flex justify-center py-20 text-muted" role="status" aria-label="Chargement">
        <Loader2 size={28} className="animate-spin" aria-hidden="true" />
      </div>
    );
  }

  const canManage = user.role === "admin" || (user.role === "contributor" && file.uploadedBy === user.id);
  const isPdf = file.mimeType === "application/pdf";
  const kind = toUiKind(file.kind);
  const Icon = fileIcon(file);
  const at = photos.indexOf(file.id);
  const go = (to: number) => () => navigate(filePagePath(photos[to]));

  async function download() {
    if (!file) return;
    setDownloading(true);
    setActionError(null);
    try {
      await openFile(file.id, true);
    } catch (err) {
      setActionError(err instanceof ApiError ? err.message : "Le téléchargement a échoué.");
    } finally {
      setDownloading(false);
    }
  }

  return (
    <div className="flex flex-wrap items-start gap-5 lg:min-h-0 lg:flex-1 lg:flex-nowrap lg:items-stretch">
      <Link to={back.to} className="inline-flex max-w-full items-center gap-1.5 text-[13px] text-muted hover:text-text lg:hidden">
        <ChevronLeft size={14} strokeWidth={2} aria-hidden="true" className="shrink-0" />
        <span className="truncate">{back.label}</span>
      </Link>

      <section aria-label="Aperçu" className="flex min-w-0 flex-[3_1_520px] flex-col gap-3.5 lg:-mx-2 lg:min-h-0 lg:overflow-y-auto lg:px-2 lg:pb-2 lg:[scrollbar-width:thin] lg:[&>*]:shrink-0">
        {file.kind === "audio" ? (
          <AudioPlayer key={file.id} fileId={file.id} title={file.title} subtitle={file.event?.name ?? file.title} />
        ) : file.kind === "image" ? (
          <PhotoViewer key={file.id} fileId={file.id} title={file.title} nav={{ index: Math.max(at, 0), total: photos.length, onPrev: at > 0 ? go(at - 1) : null, onNext: at >= 0 && at < photos.length - 1 ? go(at + 1) : null }} />
        ) : isPdf ? (
          <PdfViewer
            key={file.id}
            fileId={file.id}
            title={file.title}
            onPages={setPages}
            initialPage={Number(searchParams.get("page")) || undefined}
            onFirstPage={(canvas) => {
              if (!needsThumb) return;
              triedThumb.current = file.id;
              void thumbnailFromSource(canvas).then((blob) => saveThumb(file.id, blob));
            }}
          />
        ) : (
          <div className="flex flex-col items-center gap-4 rounded-[22px] border border-border bg-surface px-6 py-14 text-center shadow-card">
            <span className="flex h-20 w-20 items-center justify-center rounded-full" style={{ background: fileKinds[kind].bg, color: fileKinds[kind].fg }}>
              <Icon size={36} strokeWidth={1.5} aria-hidden="true" />
            </span>
            <div>
              <p className="text-lg font-bold tracking-tight">{file.originalName}</p>
              <p className="mt-1 text-sm text-muted">
                {fileTypeLabel(file)}, {formatSize(file.sizeBytes)}
              </p>
            </div>
            <p className="max-w-sm text-sm text-muted">Ce format ne s'affiche pas dans le navigateur. Télécharge le fichier pour l'ouvrir dans son application.</p>
            <Button variant="solid" icon={downloading ? Loader2 : Download} onClick={download} disabled={downloading}>
              Télécharger
            </Button>
          </div>
        )}
      </section>

      <aside className="flex min-w-0 flex-[1_1_300px] flex-col gap-4 lg:-mx-2 lg:min-h-0 lg:overflow-y-auto lg:px-2 lg:pb-2 lg:[scrollbar-width:thin] lg:[&>*]:shrink-0">
        <section aria-labelledby="actions-title" className="flex flex-col gap-3 rounded-[22px] border border-border bg-surface p-5 shadow-card">
          <h2 id="actions-title" className="text-[17px] font-bold tracking-tight">
            Actions
          </h2>
          <div className="flex flex-wrap gap-2.5">
            <button type="button" onClick={download} disabled={downloading} className="flex flex-[1_1_130px] items-center justify-center gap-2 rounded-xl border border-text px-3.5 py-[11px] text-sm font-semibold text-text transition-colors hover:bg-surface2 disabled:opacity-60">
              {downloading ? <Loader2 size={16} className="animate-spin" aria-hidden="true" /> : <Download size={16} strokeWidth={2} aria-hidden="true" />}
              Télécharger
            </button>
            <button type="button" onClick={fav.toggle} aria-pressed={fav.favorite} className="flex flex-[1_1_110px] items-center justify-center gap-2 rounded-xl border border-border bg-surface2 px-3.5 py-[11px] text-sm font-semibold text-text transition-colors hover:border-muted">
              <Star size={16} strokeWidth={1.75} aria-hidden="true" className={fav.favorite ? "fill-accent text-accent" : ""} />
              Favori
            </button>
          </div>
          {canManage && (
            <button type="button" onClick={() => setTrashing(true)} className="flex items-center justify-center gap-2 rounded-xl border border-border px-3.5 py-[11px] text-sm font-semibold text-accent-text transition-colors hover:bg-surface2">
              <Trash2 size={16} strokeWidth={1.75} aria-hidden="true" />
              Mettre à la corbeille
            </button>
          )}
          {actionError && (
            <p role="alert" className="text-sm text-bad">
              {actionError}
            </p>
          )}
        </section>

        <InfoCard file={file} folderPath={path} pages={isPdf ? pages : null} canEdit={canManage} onEdit={() => setEditing(true)} />

        {canManage && <ShareCard key={file.id} fileId={file.id} />}
      </aside>

      <EditFileDialog
        file={file}
        open={editing}
        onClose={() => setEditing(false)}
        onSaved={(updated) => {
          setFile(updated);
          notify();
        }}
      />
      <ConfirmDialog
        open={trashing}
        title="Mettre à la corbeille ?"
        confirmLabel="Mettre à la corbeille"
        danger
        onClose={() => setTrashing(false)}
        onConfirm={async () => {
          await trashFile(file.id);
          notify();
          navigate(back.to, { replace: true });
        }}
      >
        « {file.title} » ira dans la corbeille. Tu pourras le restaurer depuis la page Corbeille.
      </ConfirmDialog>
    </div>
  );
}
