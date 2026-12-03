import { useState } from "react";
import { Link } from "react-router-dom";
import { ChevronRight } from "lucide-react";
import { ApiError } from "../../../core/api";
import { Card } from "../../../core/ui/Card";
import { fileKinds } from "../../../core/ui/fileKinds";
import { formatDate } from "../../catalog";
import { fileIcon, fileTypeLabel, openFile, toUiKind, type FileRecord } from "../../files";

// Derniers fichiers ajoutés : un clic ouvre le fichier.
export function RecentFiles({ files }: { files: FileRecord[] }) {
  const [error, setError] = useState<string | null>(null);

  async function open(id: string) {
    setError(null);
    try {
      await openFile(id);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Impossible d'ouvrir le fichier.");
    }
  }

  return (
    <Card className="p-5 sm:p-6">
      <div className="flex items-center justify-between">
        <h2 className="text-lg font-bold tracking-tight">Derniers ajouts</h2>
        <Link to="/bibliotheque" className="text-sm font-semibold text-accent-text hover:underline">
          Tout voir
        </Link>
      </div>
      {files.length === 0 ? (
        <p className="mt-4 text-sm text-muted">Aucun fichier pour le moment. Les derniers fichiers ajoutés apparaîtront ici.</p>
      ) : (
        <ul className="mt-3 flex flex-col">
          {files.map((f) => {
            const k = fileKinds[toUiKind(f.kind)];
            const Icon = fileIcon(f);
            return (
              <li key={f.id} className="border-b border-border last:border-b-0">
                <button type="button" onClick={() => open(f.id)} className="group -mx-2 flex w-[calc(100%+1rem)] items-center gap-3 rounded-2xl px-2 py-3 text-left transition-colors hover:bg-surface2">
                  <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full" style={{ background: k.bg, color: k.fg }}>
                    <Icon size={20} strokeWidth={1.75} aria-hidden="true" />
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-[15px] font-semibold">{f.title}</span>
                    <span className="text-sm text-muted">
                      {fileTypeLabel(f)}, {formatDate(f.docDate ?? f.createdAt.slice(0, 10))}
                    </span>
                  </span>
                  <ChevronRight size={18} strokeWidth={1.75} className="shrink-0 text-faint transition-transform group-hover:translate-x-0.5" aria-hidden="true" />
                </button>
              </li>
            );
          })}
        </ul>
      )}
      {error && (
        <p role="alert" className="mt-3 text-sm text-bad">
          {error}
        </p>
      )}
    </Card>
  );
}
