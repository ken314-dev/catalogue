import { Plus, Upload } from "lucide-react";
import { useUser } from "../auth";
import { useUploadDialog } from "./UploadDialogProvider";

// Bouton d'ajout de fichier : n'apparaît que pour les contributeurs et les administrateurs. `folderId` : dossier proposé par défaut.
// "toolbar" : bouton à contour (barres d'outils) ; "floating" : bouton flottant du téléphone.
export function AddFileButton({ folderId, variant = "toolbar", label = "Ajouter un fichier" }: { folderId?: string | null; variant?: "toolbar" | "floating"; label?: string }) {
  const user = useUser();
  const { open } = useUploadDialog();
  if (user.role === "reader") return null;
  if (variant === "floating") {
    return (
      <button type="button" onClick={() => open({ folderId })} aria-label="Ajouter un fichier" className="fixed bottom-[92px] right-[18px] z-20 flex h-[52px] items-center gap-2 rounded-full border-2 border-accent bg-bg px-5 text-[15px] font-semibold text-text shadow-card lg:hidden">
        <Plus size={18} strokeWidth={2} aria-hidden="true" />
        {label}
      </button>
    );
  }
  return (
    <button type="button" onClick={() => open({ folderId })} className="inline-flex items-center gap-2 whitespace-nowrap rounded-xl border border-text px-[18px] py-2.5 text-sm font-semibold text-text transition-colors hover:bg-surface2">
      <Upload size={16} strokeWidth={2} aria-hidden="true" />
      {label}
    </button>
  );
}
