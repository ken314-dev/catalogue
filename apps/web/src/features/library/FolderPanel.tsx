import { useState } from "react";
import { ChevronDown, Plus } from "lucide-react";
import { flattenTree, NewFolderForm, pathLabel, type Folder } from "../folders";

const row = "flex w-full items-center justify-between gap-2 rounded-xl border text-left text-sm transition-colors";
const active = "border-border bg-surface2 font-semibold text-text";
const idle = "border-transparent text-muted hover:bg-surface2 hover:text-text";

// Volet « Dossiers » : l'arbre des dossiers, toujours visible, avec le nombre de fichiers de chacun (sous-dossiers compris).
// `selected` : identifiant du dossier, "root" (fichiers sans dossier) ou null (tous les fichiers). Sur téléphone, le volet se déplie à la demande.
export function FolderPanel({
  folders,
  unfiled,
  selected,
  canEdit,
  onSelect,
  onReload,
  deepCount,
}: {
  folders: Folder[];
  unfiled: number;
  selected: string | null;
  canEdit: boolean;
  onSelect: (id: string | null) => void;
  onReload: () => Promise<void>;
  deepCount: (id: string) => number;
}) {
  const [mobileOpen, setMobileOpen] = useState(false);
  const [creating, setCreating] = useState(false);
  const total = folders.reduce((sum, f) => sum + f.fileCount, 0) + unfiled;
  const tree = flattenTree(folders);
  const parent = selected && selected !== "root" ? folders.find((f) => f.id === selected) : undefined;
  const currentLabel = selected === "root" ? "Sans dossier" : selected ? pathLabel(folders, selected) || "Dossier" : "Tous les fichiers";

  const pick = (id: string | null) => {
    onSelect(id);
    setMobileOpen(false);
  };

  return (
    <nav aria-label="Dossiers" className="w-full shrink-0 rounded-[22px] border border-border bg-surface px-3.5 py-[18px] shadow-card lg:w-60">
      <div className="flex items-center justify-between gap-2 px-2 pb-2.5">
        <button type="button" onClick={() => setMobileOpen((o) => !o)} aria-expanded={mobileOpen} className="flex min-w-0 items-center gap-2 text-[13px] font-semibold text-muted lg:hidden">
          <span className="shrink-0">Dossier :</span>
          <span className="truncate text-text">{currentLabel}</span>
          <ChevronDown size={16} strokeWidth={2} className={`shrink-0 transition-transform ${mobileOpen ? "rotate-180" : ""}`} aria-hidden="true" />
        </button>
        <span className="hidden text-[13px] font-semibold uppercase tracking-[0.04em] text-faint lg:block">Dossiers</span>
        {canEdit && (
          <button type="button" onClick={() => setCreating((c) => !c)} aria-expanded={creating} aria-label="Nouveau dossier" className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg border border-border bg-surface2 text-text transition-colors hover:border-muted">
            <Plus size={14} strokeWidth={2.2} aria-hidden="true" />
          </button>
        )}
      </div>

      {creating && canEdit && (
        <NewFolderForm
          parentId={parent?.id ?? null}
          parentName={parent?.name ?? null}
          onCancel={() => setCreating(false)}
          onCreated={async (folder) => {
            await onReload();
            setCreating(false);
            pick(folder.id);
          }}
        />
      )}

      <div className={`${mobileOpen ? "flex" : "hidden"} max-h-[60vh] flex-col gap-1 overflow-y-auto lg:flex lg:max-h-[calc(100dvh-22rem)]`}>
        <button type="button" onClick={() => pick(null)} aria-current={selected === null ? "page" : undefined} className={`${row} px-3 py-2.5 font-semibold ${selected === null ? active : "border-transparent text-muted hover:bg-surface2 hover:text-text"}`}>
          <span className="truncate">Tous les fichiers</span>
          <span className="shrink-0 text-xs text-muted">{total}</span>
        </button>
        {tree.map(({ folder, depth }) => (
          <button
            key={folder.id}
            type="button"
            onClick={() => pick(folder.id)}
            aria-current={selected === folder.id ? "page" : undefined}
            className={`${row} py-2 pr-3 ${depth === 0 ? "py-2.5" : ""} ${selected === folder.id ? active : idle}`}
            style={{ paddingLeft: depth === 0 ? 12 : 28 + (depth - 1) * 16 }}
          >
            <span className="truncate">{folder.name}</span>
            <span className="shrink-0 text-xs">{deepCount(folder.id)}</span>
          </button>
        ))}
        {unfiled > 0 && (
          <button type="button" onClick={() => pick("root")} aria-current={selected === "root" ? "page" : undefined} className={`${row} px-3 py-2.5 ${selected === "root" ? active : idle}`}>
            <span className="truncate">Sans dossier</span>
            <span className="shrink-0 text-xs">{unfiled}</span>
          </button>
        )}
      </div>
    </nav>
  );
}
