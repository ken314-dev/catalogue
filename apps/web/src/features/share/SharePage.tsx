import { useEffect, useState } from "react";
import { useParams } from "react-router-dom";
import { Download, LinkIcon, Loader2 } from "lucide-react";
import { ApiError } from "../../core/api";
import { APP_NAME } from "../../core/config";
import { fileKinds } from "../../core/ui/fileKinds";
import { ThemeToggle } from "../../core/ui/ThemeToggle";
import { LogoMark } from "../../layout/Logo";
import { formatSize, toUiKind } from "../files";
import { AudioPlayer, PdfViewer, PhotoViewer } from "../preview";
import { formatDateTime, getPublicBytes, getPublicShare, publicContentUrl, publicDownloadUrl, type PublicShare } from "./shareApi";

const noNav = { index: 0, total: 1, onPrev: null, onNext: null };

// Page publique d'un lien de partage : sans compte, lecture seule. PDF, audio et photo se lisent ici ; tous les formats se téléchargent.
export function SharePage() {
  const { token = "" } = useParams();
  const [file, setFile] = useState<PublicShare | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    setFile(null);
    setError(null);
    getPublicShare(token).then(
      (f) => !cancelled && setFile(f),
      (err) => !cancelled && setError(err instanceof ApiError ? err.message : "Impossible de charger ce lien."),
    );
    return () => {
      cancelled = true;
    };
  }, [token]);

  const kind = file ? toUiKind(file.kind) : "pdf";
  const Icon = fileKinds[kind].icon;
  const download = publicDownloadUrl(token);

  return (
    <div className="min-h-dvh bg-bg text-text">
      <header className="flex items-center justify-between gap-3 border-b border-border px-4 py-3.5 sm:px-8">
        <div className="flex items-center gap-3">
          <LogoMark size={34} />
          <span className="text-base font-bold tracking-tight">{APP_NAME}</span>
        </div>
        <ThemeToggle />
      </header>

      <main className="mx-auto flex max-w-[960px] flex-col gap-5 px-4 py-6 sm:px-8 sm:py-9">
        {error ? (
          <div className="mx-auto mt-10 flex max-w-md flex-col items-center gap-3 rounded-[22px] border border-border bg-surface p-8 text-center shadow-card">
            <LinkIcon size={36} strokeWidth={1.5} className="text-faint" aria-hidden="true" />
            <p role="alert" className="font-semibold">
              {error}
            </p>
            <p className="text-sm text-muted">Demande un nouveau lien à la personne qui t'a envoyé celui-ci.</p>
          </div>
        ) : !file ? (
          <div className="flex justify-center py-20 text-muted" role="status" aria-label="Chargement">
            <Loader2 size={28} className="animate-spin" aria-hidden="true" />
          </div>
        ) : (
          <>
            <div className="flex flex-wrap items-end justify-between gap-4">
              <div className="min-w-0">
                <h1 className="break-words text-2xl font-bold tracking-tight sm:text-[28px]">{file.title}</h1>
                <p className="mt-1.5 text-sm text-muted">
                  {file.originalName}, {formatSize(file.sizeBytes)}. Lien valable jusqu'au {formatDateTime(file.expiresAt)}.
                </p>
              </div>
              <a href={download} className="inline-flex items-center gap-2 rounded-full border-2 border-text px-5 py-2.5 text-sm font-semibold text-text transition-colors hover:bg-surface2">
                <Download size={18} strokeWidth={2} aria-hidden="true" />
                Télécharger
              </a>
            </div>

            {file.viewable && file.kind === "audio" ? (
              <AudioPlayer fileId={token} title={file.title} subtitle={file.title} source={publicContentUrl(token)} />
            ) : file.viewable && file.kind === "image" ? (
              <PhotoViewer fileId={token} title={file.title} nav={noNav} source={publicContentUrl(token)} />
            ) : file.viewable ? (
              <PdfViewer fileId={token} title={file.title} onPages={() => {}} loadBytes={() => getPublicBytes(token)} />
            ) : (
              <div className="flex flex-col items-center gap-4 rounded-[22px] border border-border bg-surface px-6 py-14 text-center shadow-card">
                <span className="flex h-20 w-20 items-center justify-center rounded-full" style={{ background: fileKinds[kind].bg, color: fileKinds[kind].fg }}>
                  <Icon size={36} strokeWidth={1.5} aria-hidden="true" />
                </span>
                <p className="text-lg font-bold tracking-tight">{file.originalName}</p>
                <p className="max-w-sm text-sm text-muted">Ce format ne s'affiche pas dans le navigateur. Télécharge le fichier pour l'ouvrir dans son application.</p>
              </div>
            )}
          </>
        )}
      </main>
    </div>
  );
}
