import type { ReactNode } from "react";
import { Info } from "lucide-react";
import { Collapsible } from "../../core/ui/Collapsible";
import { formatDate } from "../catalog";
import { fileTypeLabel, formatSize, type FileRecord } from "../files";

function Field({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="flex flex-col gap-[3px] border-b border-border py-3 last:border-b-0">
      <dt className="text-xs uppercase tracking-[0.04em] text-faint">{label}</dt>
      <dd className="break-words text-[15px] font-medium">{children}</dd>
    </div>
  );
}

const none = <span className="font-normal text-faint">Non renseigné</span>;

// La fiche du fichier (carte rétractable, repliée au départ) : tout ce qui sert à le classer, plus sa taille, son format et qui l'a ajouté.
// « Date du document » est la date du contenu (la réunion, le rapport) ; « Importé le » est le jour où le fichier a été ajouté.
export function InfoCard({ file, folderPath, pages, canEdit, onEdit }: { file: FileRecord; folderPath: string; pages: number | null; canEdit: boolean; onEdit: () => void }) {
  const type = pages ? `${fileTypeLabel(file)}, ${pages} page${pages > 1 ? "s" : ""}` : fileTypeLabel(file);
  return (
    <Collapsible title="Informations" icon={Info}>
      {canEdit && (
        <div className="flex justify-end px-5 pt-3.5">
          <button type="button" onClick={onEdit} className="rounded-[10px] border border-border px-3 py-1.5 text-[13px] font-semibold text-text transition-colors hover:bg-surface2">
            Modifier
          </button>
        </div>
      )}
      <dl className="px-5 pb-3.5 pt-1.5">
        <Field label="Catégorie">
          {file.category ? (
            <span className="inline-flex items-center gap-2">
              <span className="h-2.5 w-2.5 rounded-full" style={{ background: file.category.color }} aria-hidden="true" />
              {file.category.name}
            </span>
          ) : (
            none
          )}
        </Field>
        <Field label={file.themes.length > 1 ? "Thèmes" : "Thème"}>{file.themes.length ? file.themes.map((t) => t.name).join(", ") : none}</Field>
        <Field label="Événement">{file.event?.name ?? none}</Field>
        <Field label="Date du document">{file.docDate ? formatDate(file.docDate) : none}</Field>
        <Field label="Importé le">{formatDate(file.createdAt.slice(0, 10))}</Field>
        <Field label="Dossier">{folderPath || (file.folder ? file.folder.name : <span className="font-normal text-faint">Aucun dossier</span>)}</Field>
        <Field label="Type">{type}</Field>
        <Field label="Taille">{formatSize(file.sizeBytes)}</Field>
        {file.confidential && <Field label="Confidentialité">Confidentiel : jamais envoyé à une IA externe{file.confidentialSelf ? "" : " (par sa catégorie)"}</Field>}
        <Field label="Ajouté par">{file.uploadedByName ?? none}</Field>
        {file.description && <Field label="Description">{<span className="whitespace-pre-line font-normal leading-relaxed">{file.description}</span>}</Field>}
      </dl>
    </Collapsible>
  );
}
