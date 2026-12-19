import { useEffect, useState } from "react";
import { Loader2, Star } from "lucide-react";
import { ApiError } from "../../core/api";
import { usePageSubtitle } from "../../layout/pageHeader";
import { FileCard, listFiles, useFilesVersion, type FileRecord } from "../files";

// Mes favoris : les fichiers marqués d'une étoile par la personne connectée (chacun a les siens). Les 100 plus récemment ajoutés au catalogue.
export function FavoritesPage() {
  const version = useFilesVersion();
  const [files, setFiles] = useState<FileRecord[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  usePageSubtitle(files ? (files.length > 0 ? `${files.length} fichier${files.length > 1 ? "s" : ""} en favori` : "Tes fichiers marqués d'une étoile") : null);

  useEffect(() => {
    let cancelled = false;
    listFiles({ favorite: true }, "recent", 100, 0).then(
      (r) => !cancelled && (setFiles(r.files), setError(null)),
      (err) => !cancelled && setError(err instanceof ApiError ? err.message : "Impossible de charger tes favoris."),
    );
    return () => {
      cancelled = true;
    };
  }, [version]);

  if (error) {
    return (
      <p role="alert" className="text-sm text-bad">
        {error}
      </p>
    );
  }
  if (!files) {
    return (
      <div className="flex justify-center py-20 text-muted" role="status" aria-label="Chargement">
        <Loader2 size={28} className="animate-spin" aria-hidden="true" />
      </div>
    );
  }
  if (files.length === 0) {
    return (
      <div className="mx-auto flex max-w-md flex-col items-center gap-3 rounded-[22px] border border-border bg-surface px-6 py-14 text-center shadow-card">
        <Star size={36} strokeWidth={1.5} className="text-faint" aria-hidden="true" />
        <p className="font-semibold">Aucun favori pour l'instant</p>
        <p className="text-sm text-muted">Touche l'étoile d'un fichier dans la bibliothèque, ou « Favori » sur sa page, pour le retrouver ici.</p>
      </div>
    );
  }
  return (
    <div className="flex flex-col gap-4">
      {actionError && (
        <p role="alert" className="text-sm text-bad">
          {actionError}
        </p>
      )}
      <ul className="rise flex flex-wrap gap-4">
        {files.map((f) => (
          <FileCard key={f.id} file={f} onError={setActionError} />
        ))}
      </ul>
    </div>
  );
}
