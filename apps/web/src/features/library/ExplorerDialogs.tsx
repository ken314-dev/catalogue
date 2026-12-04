import { useEffect, useState } from "react";
import { ConfirmDialog } from "../../core/ui/ConfirmDialog";
import { TextPromptDialog } from "../../core/ui/TextPromptDialog";
import { DestinationDialog, folderImpact, selfAndDescendants, type Folder } from "../folders";
import type { FileRecord } from "../files";

// Les fenêtres de l'explorateur : une seule est ouverte à la fois.
export type ExplorerDialog =
  | { kind: "renameFile"; file: FileRecord }
  | { kind: "moveFiles"; ids: string[]; label: string; currentFolderId?: string | null }
  | { kind: "renameFolder"; folder: Folder }
  | { kind: "moveFolder"; folder: Folder }
  | { kind: "deleteFolder"; folder: Folder };

// Ce que la page sait faire ; chaque fonction appelle l'API et peut échouer (le message s'affiche dans la fenêtre).
export type ExplorerActions = {
  renameFile: (id: string, title: string) => Promise<void>;
  moveFiles: (ids: string[], folderId: string | null) => Promise<void>;
  renameFolder: (id: string, name: string) => Promise<void>;
  moveFolder: (id: string, parentId: string | null) => Promise<void>;
  deleteFolder: (folder: Folder) => Promise<void>;
};

export function ExplorerDialogs({ dialog, folders, actions, onClose }: { dialog: ExplorerDialog | null; folders: Folder[]; actions: ExplorerActions; onClose: () => void }) {
  // On garde le dernier contenu affiché pendant l'animation de fermeture.
  const [last, setLast] = useState<ExplorerDialog | null>(null);
  useEffect(() => {
    if (dialog) setLast(dialog);
  }, [dialog]);
  const d = dialog ?? last;
  const open = dialog !== null;

  return (
    <>
      <TextPromptDialog open={open && d?.kind === "renameFile"} title="Renommer le fichier" label="Titre du fichier" initial={d?.kind === "renameFile" ? d.file.title : ""} confirmLabel="Renommer" maxLength={200} onSubmit={(v) => (d?.kind === "renameFile" ? actions.renameFile(d.file.id, v) : Promise.resolve())} onClose={onClose} />
      <TextPromptDialog open={open && d?.kind === "renameFolder"} title="Renommer le dossier" label="Nom du dossier" initial={d?.kind === "renameFolder" ? d.folder.name : ""} confirmLabel="Renommer" maxLength={80} onSubmit={(v) => (d?.kind === "renameFolder" ? actions.renameFolder(d.folder.id, v) : Promise.resolve())} onClose={onClose} />
      <DestinationDialog
        open={open && d?.kind === "moveFiles"}
        title={d?.kind === "moveFiles" ? `Déplacer ${d.label}` : "Déplacer"}
        folders={folders}
        current={d?.kind === "moveFiles" ? d.currentFolderId : undefined}
        rootLabel="Sans dossier"
        onPick={(id) => (d?.kind === "moveFiles" ? actions.moveFiles(d.ids, id) : Promise.resolve())}
        onClose={onClose}
      />
      <DestinationDialog
        open={open && d?.kind === "moveFolder"}
        title={d?.kind === "moveFolder" ? `Déplacer le dossier « ${d.folder.name} »` : "Déplacer"}
        folders={folders}
        excluded={d?.kind === "moveFolder" ? selfAndDescendants(folders, d.folder.id) : undefined}
        current={d?.kind === "moveFolder" ? d.folder.parentId : null}
        rootLabel="Racine (premier niveau)"
        onPick={(id) => (d?.kind === "moveFolder" ? actions.moveFolder(d.folder.id, id) : Promise.resolve())}
        onClose={onClose}
      />
      <DeleteFolderDialog open={open && d?.kind === "deleteFolder"} folder={d?.kind === "deleteFolder" ? d.folder : null} onConfirm={(f) => actions.deleteFolder(f)} onClose={onClose} />
    </>
  );
}

// Suppression d'un dossier : la fenêtre indique d'abord ce qui sera emporté (sous-dossiers, fichiers).
function DeleteFolderDialog({ open, folder, onConfirm, onClose }: { open: boolean; folder: Folder | null; onConfirm: (folder: Folder) => Promise<void>; onClose: () => void }) {
  const [impact, setImpact] = useState<{ subfolders: number; files: number } | null>(null);
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    if (!open || !folder) return;
    let cancelled = false;
    setImpact(null);
    setFailed(false);
    folderImpact(folder.id).then(
      (r) => !cancelled && setImpact(r),
      () => !cancelled && setFailed(true),
    );
    return () => {
      cancelled = true;
    };
  }, [open, folder]);

  const plural = (n: number, one: string, many: string) => `${n} ${n > 1 ? many : one}`;
  return (
    <ConfirmDialog open={open} title="Supprimer ce dossier ?" confirmLabel="Supprimer le dossier" danger disabled={!impact} onConfirm={() => (folder ? onConfirm(folder) : Promise.resolve())} onClose={onClose}>
      <p>
        Le dossier <strong className="text-text">« {folder?.name} »</strong> sera supprimé.
      </p>
      {failed ? (
        <p className="mt-2 text-bad">Impossible de vérifier son contenu. Ferme cette fenêtre et réessaie.</p>
      ) : !impact ? (
        <p className="mt-2">Vérification du contenu…</p>
      ) : impact.files === 0 && impact.subfolders === 0 ? (
        <p className="mt-2">Il est vide.</p>
      ) : (
        <p className="mt-2">
          Il contient {impact.subfolders > 0 && <strong className="text-text">{plural(impact.subfolders, "sous-dossier", "sous-dossiers")}</strong>}
          {impact.subfolders > 0 && impact.files > 0 && " et "}
          {impact.files > 0 && <strong className="text-text">{plural(impact.files, "fichier", "fichiers")}</strong>}. Les sous-dossiers seront supprimés aussi ; les fichiers iront à la corbeille, d'où tu pourras les restaurer.
        </p>
      )}
    </ConfirmDialog>
  );
}
