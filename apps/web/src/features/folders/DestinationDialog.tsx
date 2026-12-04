import { useEffect, useState } from "react";
import { Folder as FolderIcon, FolderOpen, Loader2 } from "lucide-react";
import { ApiError } from "../../core/api";
import { Button } from "../../core/ui/Button";
import { Dialog } from "../../core/ui/Dialog";
import { flattenTree } from "./folderTree";
import type { Folder } from "./types";

// Choix d'un dossier de destination (déplacer un fichier ou un dossier). `excluded` : destinations impossibles (grisées) ;
// `current` : l'endroit actuel (« ici maintenant »), absent si les éléments viennent d'endroits différents. `rootLabel` : « Sans dossier » pour des fichiers, « Racine » pour un dossier.
export function DestinationDialog({ open, title, folders, excluded, current, rootLabel, confirmLabel = "Déplacer ici", onPick, onClose }: { open: boolean; title: string; folders: Folder[]; excluded?: Set<string>; current?: string | null; rootLabel: string; confirmLabel?: string; onPick: (folderId: string | null) => Promise<void>; onClose: () => void }) {
  const [target, setTarget] = useState<string | null | undefined>(undefined); // undefined : rien de choisi
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  useEffect(() => {
    if (open) {
      setTarget(undefined);
      setBusy(false);
      setError(null);
    }
  }, [open]);

  const entries: { id: string | null; label: string; depth: number; disabled: boolean }[] = [
    { id: null, label: rootLabel, depth: 0, disabled: false },
    ...flattenTree(folders).map(({ folder, depth }) => ({ id: folder.id, label: folder.name, depth: depth + 1, disabled: excluded?.has(folder.id) ?? false })),
  ];

  async function confirm() {
    if (target === undefined) return;
    setBusy(true);
    setError(null);
    try {
      await onPick(target);
      onClose();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Le déplacement a échoué.");
      setBusy(false);
    }
  }

  return (
    <Dialog
      open={open}
      title={title}
      onClose={onClose}
      busy={busy}
      footer={
        <>
          <Button variant="ghost" onClick={onClose} disabled={busy}>
            Annuler
          </Button>
          <Button variant="solid" onClick={confirm} disabled={busy || target === undefined || (current !== undefined && target === current)}>
            {busy && <Loader2 size={16} className="animate-spin" aria-hidden="true" />}
            {confirmLabel}
          </Button>
        </>
      }
    >
      <ul role="listbox" aria-label="Dossiers de destination" className="flex flex-col gap-0.5 pb-2">
        {entries.map((e) => {
          const isCurrent = current !== undefined && e.id === current;
          const chosen = target === e.id;
          const Icon = e.id === null ? FolderOpen : FolderIcon;
          return (
            <li key={e.id ?? "root"} role="option" aria-selected={chosen} aria-disabled={e.disabled}>
              <button
                type="button"
                disabled={e.disabled || busy}
                onClick={() => setTarget(e.id)}
                style={{ paddingLeft: 12 + e.depth * 18 }}
                className={`flex w-full items-center gap-2.5 rounded-xl border py-2.5 pr-3 text-left text-sm transition-colors ${chosen ? "border-accent bg-accent/10 font-semibold" : "border-transparent hover:bg-surface2"} ${e.disabled ? "cursor-not-allowed opacity-40" : ""}`}
              >
                <Icon size={17} strokeWidth={1.75} className="shrink-0 text-accent-text" aria-hidden="true" />
                <span className="min-w-0 flex-1 truncate">{e.label}</span>
                {isCurrent && <span className="shrink-0 text-xs text-muted">ici maintenant</span>}
              </button>
            </li>
          );
        })}
      </ul>
      {error && (
        <p role="alert" className="pb-2 text-sm text-bad">
          {error}
        </p>
      )}
    </Dialog>
  );
}
