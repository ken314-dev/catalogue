import { Folder as FolderIcon, X } from "lucide-react";
import { SearchPicker } from "../../core/ui/SearchPicker";
import { createFolder } from "./foldersApi";
import { pathLabel } from "./folderTree";
import { useFolders } from "./useFolders";
import type { Folder } from "./types";

// Sans accents ni majuscules, pour comparer ce que la personne tape avec le nom des dossiers.
const plain = (s: string) => s.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();

// Choix du dossier d'un fichier : on cherche parmi les dossiers existants (par leur chemin complet),
// ou on en crée un nouveau à la racine. Les sous-dossiers se créent depuis la bibliothèque.
export function FolderPicker({ value, onChange, disabled }: { value: string | null; onChange: (id: string | null) => void; disabled?: boolean }) {
  const { folders, reload } = useFolders();
  const label = (f: Folder) => pathLabel(folders, f.id);

  if (value) {
    const path = pathLabel(folders, value);
    return (
      <div className="flex flex-col gap-2">
        <span className="text-sm font-semibold">
          Dossier <span className="font-normal text-faint">(facultatif)</span>
        </span>
        <div className="flex items-center gap-3 rounded-2xl border border-border bg-surface2 px-4 py-2.5">
          <FolderIcon size={19} strokeWidth={1.75} className="shrink-0 text-accent-text" aria-hidden="true" />
          <p className="min-w-0 flex-1 truncate font-semibold">{path || "Dossier"}</p>
          <button type="button" disabled={disabled} onClick={() => onChange(null)} aria-label={`Retirer le dossier ${path}`} className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-muted hover:bg-border hover:text-text">
            <X size={17} strokeWidth={1.75} aria-hidden="true" />
          </button>
        </div>
      </div>
    );
  }

  return (
    <SearchPicker<Folder>
      id="file-folder"
      label="Dossier"
      hint="facultatif"
      icon={FolderIcon}
      placeholder="Chercher un dossier ou en créer un"
      search={async (q) => {
        const wanted = plain(q);
        return folders.filter((f) => plain(pathLabel(folders, f.id)).includes(wanted)).slice(0, 8);
      }}
      getLabel={label}
      getHint={(f) => (f.fileCount > 0 ? `${f.fileCount} fichier${f.fileCount > 1 ? "s" : ""}` : undefined)}
      onPick={(f) => onChange(f.id)}
      onCreate={async (name) => {
        const created = await createFolder(name, null);
        await reload();
        onChange(created.id);
      }}
      createLabel={(name) => `Créer le dossier « ${name} »`}
      disabled={disabled}
      maxLength={80}
    />
  );
}
