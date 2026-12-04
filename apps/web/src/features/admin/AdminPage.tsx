import { ShieldCheck } from "lucide-react";
import { PlaceholderPage } from "../../core/ui/PlaceholderPage";
import { ApiStatus, DbStatus, StorageStatus } from "../health";

// Administration : les comptes et catégories arriveront à l'étape 9 ; en attendant, l'état technique du système.
export function AdminPage() {
  return (
    <div className="flex flex-col gap-4 lg:gap-5">
      <PlaceholderPage icon={ShieldCheck} title="Administration" description="Ici, l'administrateur gérera les comptes, les rôles et les catégories." step="étape 9" />
      <div className="grid gap-4 lg:grid-cols-3 lg:gap-5">
        <ApiStatus />
        <DbStatus />
        <StorageStatus />
      </div>
    </div>
  );
}
