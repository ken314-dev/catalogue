import { useEffect, useState } from "react";
import { CalendarDays, FileText, Loader2, ShieldAlert, Type } from "lucide-react";
import { ApiError } from "../../core/api";
import { Button } from "../../core/ui/Button";
import { Dialog } from "../../core/ui/Dialog";
import { TextField } from "../../core/ui/TextField";
import { CategoryPicker, EventPicker, ThemePicker, type CatalogEvent, type Theme } from "../catalog";
import { updateFile, type FilePatch, type FileRecord } from "../files";
import { FolderPicker } from "../folders";

// Modification de la fiche d'un fichier déjà ajouté : titre, catégorie, dossier, événement, date, description, thèmes.
// Seuls les champs changés sont envoyés à l'API.
export function EditFileDialog({ file, open, onClose, onSaved }: { file: FileRecord; open: boolean; onClose: () => void; onSaved: (file: FileRecord) => void }) {
  const [title, setTitle] = useState("");
  const [categoryId, setCategoryId] = useState<string | null>(null);
  const [folderId, setFolderId] = useState<string | null>(null);
  const [event, setEvent] = useState<CatalogEvent | null>(null);
  const [docDate, setDocDate] = useState("");
  const [description, setDescription] = useState("");
  const [themes, setThemes] = useState<Theme[]>([]);
  const [confidential, setConfidential] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // À chaque ouverture, le formulaire repart de la fiche actuelle.
  useEffect(() => {
    if (!open) return;
    setTitle(file.title);
    setCategoryId(file.category?.id ?? null);
    setFolderId(file.folder?.id ?? null);
    setEvent(file.event);
    setDocDate(file.docDate ?? "");
    setDescription(file.description ?? "");
    setThemes(file.themes.map((t) => ({ ...t, uses: 0 })));
    setConfidential(file.confidentialSelf);
    setBusy(false);
    setError(null);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);

  async function save() {
    const name = title.trim();
    if (!name) return setError("Le titre ne peut pas être vide.");
    if (!categoryId) return setError("Choisis une catégorie.");
    const patch: FilePatch = {};
    if (name !== file.title) patch.title = name;
    if (categoryId !== file.category?.id) patch.categoryId = categoryId;
    if (folderId !== (file.folder?.id ?? null)) patch.folderId = folderId;
    if ((event?.id ?? null) !== (file.event?.id ?? null)) patch.eventId = event?.id ?? null;
    if ((docDate || null) !== file.docDate) patch.docDate = docDate || null;
    if (description.trim() !== (file.description ?? "")) patch.description = description.trim() || null;
    const ids = themes.map((t) => t.id);
    if (ids.length !== file.themes.length || ids.some((id) => !file.themes.some((t) => t.id === id))) patch.themeIds = ids;
    if (confidential !== file.confidentialSelf) patch.confidential = confidential;
    if (Object.keys(patch).length === 0) return onClose();

    setBusy(true);
    setError(null);
    try {
      onSaved(await updateFile(file.id, patch));
      onClose();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "La modification a échoué.");
      setBusy(false);
    }
  }

  return (
    <Dialog
      open={open}
      title="Modifier le fichier"
      size="lg"
      onClose={onClose}
      busy={busy}
      footer={
        <>
          <Button variant="ghost" onClick={onClose} disabled={busy}>
            Annuler
          </Button>
          <Button variant="solid" onClick={save} disabled={busy}>
            {busy && <Loader2 size={16} className="animate-spin" aria-hidden="true" />}
            Enregistrer
          </Button>
        </>
      }
    >
      <div className="flex flex-col gap-5 pb-2">
        <TextField id="edit-title" label="Titre" icon={Type} value={title} onChange={(e) => setTitle(e.target.value)} maxLength={200} disabled={busy} />
        <CategoryPicker value={categoryId} onChange={setCategoryId} disabled={busy} />
        <FolderPicker value={folderId} onChange={setFolderId} disabled={busy} />
        <EventPicker
          value={event}
          onChange={(ev) => {
            setEvent(ev);
            if (ev?.eventDate && !docDate) setDocDate(ev.eventDate);
          }}
          disabled={busy}
        />
        <TextField id="edit-date" label="Date du document (facultatif)" icon={CalendarDays} type="date" value={docDate} onChange={(e) => setDocDate(e.target.value)} disabled={busy} />
        <div className="flex flex-col gap-2">
          <label htmlFor="edit-description" className="text-sm font-semibold">
            Description <span className="font-normal text-faint">(facultatif)</span>
          </label>
          <div className="flex items-start gap-3 rounded-2xl border border-border bg-surface2 px-4 py-3 transition-shadow focus-within:border-accent focus-within:shadow-[0_0_0_4px_color-mix(in_srgb,var(--accent)_20%,transparent)]">
            <FileText size={19} strokeWidth={1.75} className="mt-0.5 shrink-0 text-faint" aria-hidden="true" />
            <textarea id="edit-description" rows={3} value={description} onChange={(e) => setDescription(e.target.value)} maxLength={2000} disabled={busy} placeholder="De quoi parle ce fichier ?" className="min-w-0 flex-1 resize-none bg-transparent text-[15px] text-text outline-none placeholder:text-faint" />
          </div>
        </div>
        <ThemePicker selected={themes} onChange={setThemes} contextText={`${title} ${description}`} disabled={busy} />
        <label className="flex cursor-pointer items-start gap-3 rounded-2xl border border-border bg-surface2 px-4 py-3">
          <input type="checkbox" checked={confidential} onChange={(e) => setConfidential(e.target.checked)} disabled={busy} className="mt-1 h-4 w-4 shrink-0 accent-[var(--accent)]" />
          <span className="flex flex-col gap-0.5">
            <span className="flex items-center gap-2 text-sm font-semibold">
              <ShieldAlert size={16} strokeWidth={1.75} aria-hidden="true" />
              Confidentiel : ne jamais envoyer à une IA externe
            </span>
            <span className="text-[13px] text-muted">Bloque le bouton « Explication par Gemini » pour ce fichier. {file.confidential && !file.confidentialSelf ? "Sa catégorie est déjà confidentielle : il reste bloqué même sans cette case." : ""}</span>
          </span>
        </label>
        {error && (
          <p role="alert" className="text-sm text-bad">
            {error}
          </p>
        )}
      </div>
    </Dialog>
  );
}
