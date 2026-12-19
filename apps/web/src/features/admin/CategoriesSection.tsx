import { useState } from "react";
import { Plus, ShieldAlert } from "lucide-react";
import { Button } from "../../core/ui/Button";
import { ConfirmDialog } from "../../core/ui/ConfirmDialog";
import { useNotifyFilesChanged } from "../files";
import { createCategory, deleteCategory, listCategories, updateCategory, type AdminCategory } from "./adminApi";
import { useLoad } from "./useLoad";
import { Badge, Field, FormDialog, INPUT, listCard, listRow, Loading, RowButton } from "./ui";

type Dialogs = { kind: "form"; category: AdminCategory | null } | { kind: "delete"; category: AdminCategory } | null;

export function CategoriesSection() {
  const { data, error, reload } = useLoad(listCategories);
  const notify = useNotifyFilesChanged();
  const [dialog, setDialog] = useState<Dialogs>(null);
  const close = () => setDialog(null);
  const done = () => {
    reload();
    notify();
  };

  if (!data) return <Loading error={error} onRetry={reload} />;
  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="text-sm text-muted">Chaque fichier a une catégorie. Une catégorie ne peut être supprimée que si elle ne contient aucun fichier.</p>
        <Button variant="solid" icon={Plus} onClick={() => setDialog({ kind: "form", category: null })}>
          Nouvelle catégorie
        </Button>
      </div>

      <ul className={listCard}>
        {data.map((c) => (
          <li key={c.id} className={listRow}>
            <span className="h-4 w-4 shrink-0 rounded-full" style={{ background: c.color }} aria-hidden="true" />
            <p className="flex min-w-0 flex-[1_1_200px] items-center gap-2 text-[15px] font-semibold">
              <span className="truncate">{c.name}</span>
              {c.confidential && (
                <Badge tone="accent">
                  <ShieldAlert size={12} className="mr-1" aria-hidden="true" />
                  Confidentiel
                </Badge>
              )}
            </p>
            <p className="text-[13px] text-muted sm:w-28">
              {c.filesCount} fichier{c.filesCount > 1 ? "s" : ""}
            </p>
            <div className="flex flex-wrap gap-2">
              <RowButton onClick={() => setDialog({ kind: "form", category: c })}>Modifier</RowButton>
              <RowButton danger disabled={c.filesCount > 0} title={c.filesCount > 0 ? "Cette catégorie contient des fichiers" : undefined} onClick={() => setDialog({ kind: "delete", category: c })}>
                Supprimer
              </RowButton>
            </div>
          </li>
        ))}
      </ul>

      {dialog?.kind === "form" && <CategoryForm category={dialog.category} onClose={close} onDone={done} />}
      {dialog?.kind === "delete" && (
        <ConfirmDialog
          open
          title="Supprimer cette catégorie ?"
          confirmLabel="Supprimer"
          danger
          onClose={close}
          onConfirm={async () => {
            await deleteCategory(dialog.category.id);
            done();
          }}
        >
          La catégorie « {dialog.category.name} » sera supprimée.
        </ConfirmDialog>
      )}
    </div>
  );
}

function CategoryForm({ category, onClose, onDone }: { category: AdminCategory | null; onClose: () => void; onDone: () => void }) {
  const [name, setName] = useState(category?.name ?? "");
  const [color, setColor] = useState(category?.color ?? "#6366f1");
  const [confidential, setConfidential] = useState(category?.confidential ?? false);
  const validColor = /^#[0-9a-fA-F]{6}$/.test(color);
  return (
    <FormDialog
      title={category ? "Modifier la catégorie" : "Nouvelle catégorie"}
      confirmLabel={category ? "Enregistrer" : "Créer"}
      onClose={onClose}
      onSubmit={async () => {
        if (category) await updateCategory(category.id, { name, color, confidential });
        else {
          const created = await createCategory({ name, color });
          if (confidential) await updateCategory(created.category.id, { confidential: true });
        }
        onDone();
      }}
    >
      <Field label="Nom" htmlFor="c-name">
        <input id="c-name" value={name} onChange={(e) => setName(e.target.value)} maxLength={40} className={INPUT} required />
      </Field>
      <Field label="Couleur" htmlFor="c-color" hint={validColor ? undefined : "Format attendu : #RRGGBB"}>
        <div className="flex items-center gap-3">
          <input type="color" aria-label="Choisir la couleur" value={validColor ? color : "#6366f1"} onChange={(e) => setColor(e.target.value)} className="h-11 w-14 shrink-0 cursor-pointer rounded-xl border border-border bg-surface2 p-1" />
          <input id="c-color" value={color} onChange={(e) => setColor(e.target.value)} maxLength={7} spellCheck={false} className={INPUT} />
        </div>
      </Field>
      <label className="flex cursor-pointer items-start gap-3 rounded-2xl border border-border bg-surface2 px-4 py-3">
        <input type="checkbox" checked={confidential} onChange={(e) => setConfidential(e.target.checked)} className="mt-1 h-4 w-4 shrink-0 accent-[var(--accent)]" />
        <span className="flex flex-col gap-0.5">
          <span className="text-sm font-semibold">Confidentiel : ne jamais envoyer à une IA externe</span>
          <span className="text-[13px] text-muted">Tous les fichiers de cette catégorie (présents et futurs) n'auront pas de bouton « Explication par Gemini ».</span>
        </span>
      </label>
    </FormDialog>
  );
}
