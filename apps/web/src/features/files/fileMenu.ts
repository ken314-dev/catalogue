import { Download, ExternalLink, FolderInput, Pencil, Trash2 } from "lucide-react";
import type { MenuItem } from "../../core/ui/FloatingMenu";

// Ce que la bibliothèque sait faire d'un fichier (renommer, déplacer, corbeille) ; fourni par la page, appliqué par la carte ou la ligne.
export type FileExplorer = {
  selecting: boolean; // au moins un fichier est sélectionné : un clic sélectionne au lieu d'ouvrir
  selected: boolean;
  onToggle: () => void;
  canManage: boolean; // la personne a le droit de modifier ce fichier
  onRename: () => void;
  onMove: () => void;
  onTrash: () => void;
  onDragStart: (e: React.DragEvent) => void;
  onDragEnd: () => void;
};

export function fileMenuItems(run: (download: boolean) => void, explorer?: FileExplorer): MenuItem[] {
  const items: MenuItem[] = [
    { label: "Ouvrir", icon: ExternalLink, onSelect: () => run(false) },
    { label: "Télécharger", icon: Download, onSelect: () => run(true) },
  ];
  if (explorer?.canManage) {
    items.push({ label: "Renommer", icon: Pencil, onSelect: explorer.onRename }, { label: "Déplacer vers…", icon: FolderInput, onSelect: explorer.onMove }, { label: "Mettre à la corbeille", icon: Trash2, onSelect: explorer.onTrash, danger: true });
  }
  return items;
}
