import { Plus } from "lucide-react";
import { Button } from "../../core/ui/Button";
import { useUser } from "../auth";
import { useUploadDialog } from "./UploadDialogProvider";

// Bouton "Ajouter un fichier" : n'apparaît que pour les contributeurs et les administrateurs. `folderId` : dossier proposé par défaut.
export function AddFileButton({ folderId }: { folderId?: string | null }) {
  const user = useUser();
  const { open } = useUploadDialog();
  if (user.role === "reader") return null;
  return (
    <Button variant="outline" icon={Plus} onClick={() => open({ folderId })}>
      Ajouter un fichier
    </Button>
  );
}
