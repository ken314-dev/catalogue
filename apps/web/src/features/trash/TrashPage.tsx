import { useCallback, useEffect, useState } from "react";
import { AlertCircle, Check, Loader2, Trash2, Undo2, X } from "lucide-react";
import { ApiError } from "../../core/api";
import { Button } from "../../core/ui/Button";
import { ConfirmDialog } from "../../core/ui/ConfirmDialog";
import { fileKinds } from "../../core/ui/fileKinds";
import { usePageSubtitle } from "../../layout/pageHeader";
import { useUser } from "../auth";
import { fileIcon, formatSize, toUiKind, useNotifyFilesChanged } from "../files";
import { emptyTrash, listTrash, purgeFile, restoreFile, type TrashItem } from "./trashApi";

const day = (iso: string) => new Date(iso).toLocaleDateString("fr-FR", { day: "numeric", month: "long", year: "numeric" });

// Corbeille : les fichiers supprimés, récupérables (Restaurer) ou à effacer pour de bon. Rien ne s'efface tout seul.
// L'administrateur voit tout et peut vider la corbeille ; le contributeur ne voit que ses propres fichiers.
export function TrashPage() {
  const user = useUser();
  const changed = useNotifyFilesChanged();
  const [items, setItems] = useState<TrashItem[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [purging, setPurging] = useState<TrashItem | null>(null);
  const [emptying, setEmptying] = useState(false);
  usePageSubtitle(items && items.length > 0 ? `${items.length} fichier${items.length > 1 ? "s" : ""} supprimé${items.length > 1 ? "s" : ""}` : "Les fichiers supprimés");

  const load = useCallback(() => {
    setError(null);
    return listTrash().then(setItems, (err) => setError(err instanceof ApiError ? err.message : "Impossible de charger la corbeille."));
  }, []);
  useEffect(() => {
    void load();
  }, [load]);

  async function restore(item: TrashItem) {
    setBusyId(item.id);
    setError(null);
    setNotice(null);
    try {
      await restoreFile(item.id);
      setNotice(`« ${item.title} » est de retour dans la bibliothèque.`);
      changed();
      await load();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "La restauration a échoué.");
    } finally {
      setBusyId(null);
    }
  }

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="max-w-xl text-sm text-muted">Un fichier supprimé reste ici tant que tu ne l'effaces pas définitivement. Restaure-le pour le remettre dans la bibliothèque.</p>
        {user.role === "admin" && items && items.length > 0 && (
          <Button variant="ghost" icon={Trash2} onClick={() => setEmptying(true)} className="!border-bad/50 !text-bad">
            Vider la corbeille
          </Button>
        )}
      </div>

      {notice && (
        <div role="status" className="flex items-center gap-3 rounded-2xl border border-border bg-surface px-4 py-3 text-sm shadow-card">
          <Check size={18} strokeWidth={2} className="shrink-0 text-accent-text" aria-hidden="true" />
          <span className="flex-1">{notice}</span>
          <button type="button" onClick={() => setNotice(null)} aria-label="Fermer le message" className="shrink-0 text-muted">
            <X size={16} aria-hidden="true" />
          </button>
        </div>
      )}
      {error && (
        <div role="alert" className="flex items-start gap-2.5 rounded-2xl border border-bad/40 bg-bad/10 px-4 py-3 text-sm text-bad">
          <AlertCircle size={18} strokeWidth={1.75} className="mt-0.5 shrink-0" aria-hidden="true" />
          <span className="flex-1">{error}</span>
          <button type="button" onClick={() => setError(null)} aria-label="Fermer le message" className="shrink-0">
            <X size={16} aria-hidden="true" />
          </button>
        </div>
      )}

      {items === null && !error ? (
        <div className="h-40 animate-pulse rounded-[22px] border border-border bg-surface" aria-hidden="true" />
      ) : items && items.length === 0 ? (
        <div className="flex flex-col items-center gap-3 rounded-[22px] border border-border bg-surface px-4 py-12 text-center shadow-card">
          <span className="flex h-14 w-14 items-center justify-center rounded-full bg-surface2 text-faint">
            <Trash2 size={26} strokeWidth={1.5} aria-hidden="true" />
          </span>
          <p className="font-semibold">La corbeille est vide</p>
          <p className="max-w-sm text-sm text-muted">Les fichiers que tu supprimes depuis la bibliothèque arrivent ici.</p>
        </div>
      ) : (
        items && (
          <ul className="flex flex-col rounded-[22px] border border-border bg-surface px-3.5 py-2 shadow-card">
            {items.map((item) => {
              const k = fileKinds[toUiKind(item.kind)];
              const Icon = fileIcon(item);
              const busy = busyId === item.id;
              return (
                <li key={item.id} className="flex flex-wrap items-center gap-x-3 gap-y-2 border-b border-border py-3 last:border-b-0">
                  <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full" style={{ background: k.bg, color: k.fg }}>
                    <Icon size={20} strokeWidth={1.75} aria-hidden="true" />
                  </span>
                  <div className="min-w-0 flex-[1_1_220px]">
                    <p className="truncate text-[15px] font-semibold">{item.title}</p>
                    <p className="mt-0.5 truncate text-[13px] text-muted">
                      Supprimé le {day(item.deletedAt)}
                      {item.deletedBy ? ` par ${item.deletedBy}` : ""}
                      {item.folderName ? ` · dossier d'origine : ${item.folderName}` : ""} · {formatSize(item.sizeBytes)}
                    </p>
                  </div>
                  <div className="flex shrink-0 items-center gap-2">
                    <Button variant="ghost" icon={busy ? undefined : Undo2} onClick={() => restore(item)} disabled={busy} className="!px-4 !py-2">
                      {busy && <Loader2 size={16} className="animate-spin" aria-hidden="true" />}
                      Restaurer
                    </Button>
                    <button type="button" onClick={() => setPurging(item)} disabled={busy} aria-label={`Supprimer définitivement ${item.title}`} title="Supprimer définitivement" className="flex h-10 w-10 items-center justify-center rounded-full text-muted transition-colors hover:bg-surface2 hover:text-bad disabled:opacity-60">
                      <Trash2 size={18} strokeWidth={1.75} aria-hidden="true" />
                    </button>
                  </div>
                </li>
              );
            })}
          </ul>
        )
      )}

      <ConfirmDialog
        open={purging !== null}
        title="Supprimer définitivement ?"
        confirmLabel="Supprimer définitivement"
        danger
        onConfirm={async () => {
          if (!purging) return;
          await purgeFile(purging.id);
          setNotice(`« ${purging.title} » a été effacé définitivement.`);
          changed();
          await load();
        }}
        onClose={() => setPurging(null)}
      >
        <p>
          <strong className="text-text">« {purging?.title} »</strong> sera effacé pour de bon, y compris le fichier lui-même. Cette action est irréversible.
        </p>
      </ConfirmDialog>

      <ConfirmDialog
        open={emptying}
        title="Vider la corbeille ?"
        confirmLabel="Tout effacer"
        danger
        onConfirm={async () => {
          const r = await emptyTrash();
          setNotice(`${r.deleted} fichier${r.deleted > 1 ? "s ont été effacés" : " a été effacé"} définitivement.`);
          changed();
          await load();
        }}
        onClose={() => setEmptying(false)}
      >
        <p>
          Les <strong className="text-text">{items?.length ?? 0} fichiers</strong> de la corbeille seront effacés pour de bon, y compris les fichiers eux-mêmes. Cette action est irréversible.
        </p>
      </ConfirmDialog>
    </div>
  );
}
