import { useState } from "react";
import { ChevronDown, FolderInput, FolderPlus, Pencil, Plus, Trash2 } from "lucide-react";
import { FloatingMenu, MoreButton, useContextMenu, type MenuItem } from "../../core/ui/FloatingMenu";
import { flattenTree, NewFolderForm, pathLabel, selfAndDescendants, type Folder } from "../folders";
import { currentDrag, endDrag, isCatalogueDrag, startDrag, DRAG_MIME, type DragPayload } from "./dragState";

const row = "flex w-full items-center justify-between gap-2 rounded-xl border text-left text-sm transition-colors";
const active = "border-border bg-surface2 font-semibold text-text";
const idle = "border-transparent text-muted hover:bg-surface2 hover:text-text";
const dropOk = "!border-accent bg-accent/10 text-text";

export type FolderActions = {
  onRename: (folder: Folder) => void;
  onMove: (folder: Folder) => void;
  onDelete?: (folder: Folder) => void; // réservé à l'administrateur (absent sinon)
  onDrop: (targetId: string | null, payload: DragPayload) => void; // targetId null : à la racine
};

// Volet « Dossiers » : l'arbre des dossiers, toujours visible, avec le nombre de fichiers de chacun (sous-dossiers compris).
// `selected` : identifiant du dossier, "root" (fichiers sans dossier) ou null (tous les fichiers). Sur téléphone, le volet se déplie à la demande.
// Pour qui peut modifier : menu « ⋯ » ou clic droit sur un dossier (sous-dossier, renommer, déplacer, supprimer) et glisser-déposer
// (un fichier ou un dossier déposé sur un dossier s'y range ; un dossier déposé sur « Tous les fichiers » revient à la racine).
export function FolderPanel({
  folders,
  unfiled,
  selected,
  canEdit,
  onSelect,
  onReload,
  deepCount,
  actions,
}: {
  folders: Folder[];
  unfiled: number;
  selected: string | null;
  canEdit: boolean;
  onSelect: (id: string | null) => void;
  onReload: () => Promise<void>;
  deepCount: (id: string) => number;
  actions: FolderActions;
}) {
  const [mobileOpen, setMobileOpen] = useState(false);
  const [creating, setCreating] = useState<{ id: string | null; name: string | null } | null>(null);
  const [over, setOver] = useState<string | null>(null); // destination survolée pendant un glisser ("root" : la racine)
  const total = folders.reduce((sum, f) => sum + f.fileCount, 0) + unfiled;
  const tree = flattenTree(folders);
  const current = selected && selected !== "root" ? folders.find((f) => f.id === selected) : undefined;
  const currentLabel = selected === "root" ? "Sans dossier" : selected ? pathLabel(folders, selected) || "Dossier" : "Tous les fichiers";

  const pick = (id: string | null) => {
    onSelect(id);
    setMobileOpen(false);
  };

  // Une destination accepte-t-elle ce qu'on glisse ? (un dossier ne va ni dans lui-même, ni dans ses descendants, ni là où il est déjà)
  function accepts(targetId: string | null): boolean {
    const drag = currentDrag();
    if (!drag) return false;
    if (drag.type === "files") return true;
    if (selfAndDescendants(folders, drag.id).has(targetId ?? "")) return false;
    return (folders.find((f) => f.id === drag.id)?.parentId ?? null) !== targetId;
  }
  const dropProps = (targetId: string | null, key: string, filesAllowed = true) => ({
    onDragOver: (e: React.DragEvent) => {
      if (!canEdit || !isCatalogueDrag(e) || !accepts(targetId) || (!filesAllowed && currentDrag()?.type === "files")) return;
      e.preventDefault();
      e.dataTransfer.dropEffect = "move";
      setOver(key);
    },
    onDragLeave: () => setOver((o) => (o === key ? null : o)),
    onDrop: (e: React.DragEvent) => {
      setOver(null);
      if (!canEdit || !isCatalogueDrag(e)) return;
      e.preventDefault();
      try {
        const payload = JSON.parse(e.dataTransfer.getData(DRAG_MIME)) as DragPayload;
        if (!filesAllowed && payload.type === "files") return;
        if (accepts(targetId)) actions.onDrop(targetId, payload);
      } finally {
        endDrag();
      }
    },
  });

  return (
    <nav aria-label="Dossiers" className="w-full shrink-0 rounded-[22px] border border-border bg-surface px-3.5 py-[18px] shadow-card lg:sticky lg:top-5 lg:flex lg:max-h-[calc(100dvh-9rem)] lg:w-[280px] lg:flex-col">
      <div className="flex items-center justify-between gap-2 px-2 pb-2.5">
        <button type="button" onClick={() => setMobileOpen((o) => !o)} aria-expanded={mobileOpen} className="flex min-w-0 items-center gap-2 text-[13px] font-semibold text-muted lg:hidden">
          <span className="shrink-0">Dossier :</span>
          <span className="truncate text-text">{currentLabel}</span>
          <ChevronDown size={16} strokeWidth={2} className={`shrink-0 transition-transform ${mobileOpen ? "rotate-180" : ""}`} aria-hidden="true" />
        </button>
        <span className="hidden text-[13px] font-semibold uppercase tracking-[0.04em] text-faint lg:block">Dossiers</span>
        {canEdit && (
          <button type="button" onClick={() => setCreating(creating ? null : { id: current?.id ?? null, name: current?.name ?? null })} aria-expanded={creating !== null} aria-label="Nouveau dossier" className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg border border-border bg-surface2 text-text transition-colors hover:border-muted">
            <Plus size={14} strokeWidth={2.2} aria-hidden="true" />
          </button>
        )}
      </div>

      {creating && canEdit && (
        <NewFolderForm
          parentId={creating.id}
          parentName={creating.name}
          onCancel={() => setCreating(null)}
          onCreated={async (folder) => {
            await onReload();
            setCreating(null);
            pick(folder.id);
          }}
        />
      )}

      <div className={`${mobileOpen ? "flex" : "hidden"} max-h-[60vh] flex-col gap-1 overflow-y-auto lg:flex lg:max-h-none lg:min-h-0 lg:flex-1`}>
        <button type="button" onClick={() => pick(null)} aria-current={selected === null ? "page" : undefined} className={`${row} px-3 py-2.5 font-semibold ${over === "all" ? dropOk : selected === null ? active : "border-transparent text-muted hover:bg-surface2 hover:text-text"}`} {...dropProps(null, "all", false)}>
          <span className="truncate">Tous les fichiers</span>
          <span className="shrink-0 text-xs text-muted">{total}</span>
        </button>
        {tree.map(({ folder, depth }) => (
          <FolderRow
            key={folder.id}
            folder={folder}
            depth={depth}
            isSelected={selected === folder.id}
            highlighted={over === folder.id}
            count={deepCount(folder.id)}
            canEdit={canEdit}
            menu={[
              { label: "Nouveau sous-dossier", icon: FolderPlus, onSelect: () => (setMobileOpen(true), setCreating({ id: folder.id, name: folder.name })) },
              { label: "Renommer", icon: Pencil, onSelect: () => actions.onRename(folder) },
              { label: "Déplacer vers…", icon: FolderInput, onSelect: () => actions.onMove(folder) },
              ...(actions.onDelete ? [{ label: "Supprimer", icon: Trash2, danger: true, onSelect: () => actions.onDelete?.(folder) } as MenuItem] : []),
            ]}
            onPick={() => pick(folder.id)}
            onDragStartFolder={(e) => startDrag(e, { type: "folder", id: folder.id })}
            dropProps={dropProps(folder.id, folder.id)}
          />
        ))}
        {(unfiled > 0 || canEdit) && (
          <button type="button" onClick={() => pick("root")} aria-current={selected === "root" ? "page" : undefined} className={`${row} px-3 py-2.5 ${over === "root" ? dropOk : selected === "root" ? active : idle}`} {...dropProps(null, "root")}>
            <span className="truncate">Sans dossier</span>
            <span className="shrink-0 text-xs">{unfiled}</span>
          </button>
        )}
      </div>
    </nav>
  );
}

function FolderRow({ folder, depth, isSelected, highlighted, count, canEdit, menu, onPick, onDragStartFolder, dropProps }: { folder: Folder; depth: number; isSelected: boolean; highlighted: boolean; count: number; canEdit: boolean; menu: MenuItem[]; onPick: () => void; onDragStartFolder: (e: React.DragEvent) => void; dropProps: Record<string, unknown> }) {
  const ctx = useContextMenu();
  return (
    <div className="group relative" draggable={canEdit} onDragStart={onDragStartFolder} onDragEnd={endDrag} onContextMenu={canEdit ? ctx.onContextMenu : undefined} {...dropProps}>
      <button
        type="button"
        onClick={onPick}
        aria-current={isSelected ? "page" : undefined}
        title={folder.name}
        className={`${row} py-2 pr-3 [@media(hover:none)]:pr-10 ${depth === 0 ? "py-2.5" : ""} ${highlighted ? dropOk : isSelected ? active : idle}`}
        style={{ paddingLeft: depth === 0 ? 12 : 28 + (depth - 1) * 16 }}
      >
        <span className="truncate">{folder.name}</span>
        <span className="shrink-0 text-xs">{count}</span>
      </button>
      {canEdit && <MoreButton items={menu} label={`Actions pour le dossier ${folder.name}`} className="absolute right-1.5 top-1/2 h-7 w-7 -translate-y-1/2 border border-border bg-surface2 opacity-0 transition-opacity focus-visible:opacity-100 group-hover:opacity-100 [@media(hover:none)]:opacity-100" />}
      {ctx.at && <FloatingMenu x={ctx.at.x} y={ctx.at.y} items={menu} onClose={ctx.close} />}
    </div>
  );
}
