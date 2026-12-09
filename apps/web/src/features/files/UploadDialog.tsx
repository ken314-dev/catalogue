import { useEffect, useRef, useState, type DragEvent } from "react";
import { useNavigate } from "react-router-dom";
import { AlertCircle, CalendarDays, CheckCircle2, ExternalLink, FileText, Loader2, Type, UploadCloud, X } from "lucide-react";
import { AnimatePresence, motion } from "motion/react";
import { ApiError } from "../../core/api";
import { Button } from "../../core/ui/Button";
import { fileKinds } from "../../core/ui/fileKinds";
import { TextField } from "../../core/ui/TextField";
import { CategoryPicker, EventPicker, formatDate, ThemePicker, type CatalogEvent, type Theme } from "../catalog";
import { FolderPicker } from "../folders";
import { ACCEPTED_EXTENSIONS, DOCUMENT_EXTENSIONS, filePagePath, MAX_UPLOAD_MB, uploadFile } from "./filesApi";
import { guessMime, makeThumbnail } from "./thumbnail";
import { formatSize, titleFromFileName, toUiKind, type ApiFileKind, type FileRecord } from "./types";

type Phase = "idle" | "uploading" | "done";

// Type provisoire d'après l'extension, pour afficher la bonne icône avant l'envoi (l'API vérifie ensuite le vrai contenu).
function guessKind(name: string): ApiFileKind {
  const ext = name.split(".").pop()?.toLowerCase() ?? "";
  if (DOCUMENT_EXTENSIONS.includes(ext)) return "document";
  if (["mp3", "m4a", "wav", "ogg", "aac"].includes(ext)) return "audio";
  return "image";
}

export function UploadDialog({ open, onClose, defaultFolderId, onUploaded }: { open: boolean; onClose: () => void; defaultFolderId: string | null; onUploaded: () => void }) {
  const [file, setFile] = useState<File | null>(null);
  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [folderId, setFolderId] = useState<string | null>(defaultFolderId);
  const [categoryId, setCategoryId] = useState<string | null>(null);
  const [categoryError, setCategoryError] = useState<string | null>(null);
  const [event, setEvent] = useState<CatalogEvent | null>(null);
  const [themes, setThemes] = useState<Theme[]>([]);
  const [docDate, setDocDate] = useState("");
  const [phase, setPhase] = useState<Phase>("idle");
  const [progress, setProgress] = useState(0);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<FileRecord | null>(null);
  const [dragging, setDragging] = useState(false);
  const navigate = useNavigate();
  const inputRef = useRef<HTMLInputElement>(null);
  const panelRef = useRef<HTMLDivElement>(null);
  // Tant que la personne n'a pas écrit elle-même le titre ou la date, on les propose automatiquement.
  const titleTouched = useRef(false);
  const dateTouched = useRef(false);
  const busy = phase === "uploading";

  function reset() {
    setFile(null);
    setTitle("");
    setDescription("");
    setFolderId(defaultFolderId);
    setCategoryId(null);
    setCategoryError(null);
    setEvent(null);
    setThemes([]);
    setDocDate("");
    titleTouched.current = false;
    dateTouched.current = false;
    setPhase("idle");
    setProgress(0);
    setError(null);
    setResult(null);
  }

  // À la fermeture, on repart d'un formulaire vide ; à l'ouverture, le focus va dans la fenêtre.
  useEffect(() => {
    if (!open) {
      reset();
      return;
    }
    setFolderId(defaultFolderId); // dossier ouvert dans la bibliothèque, proposé d'office
    const previous = document.activeElement as HTMLElement | null;
    panelRef.current?.focus();
    return () => previous?.focus?.();
  }, [open, defaultFolderId]);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && !busy && onClose();
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [open, busy, onClose]);

  function choose(picked: File | undefined) {
    if (!picked) return;
    const ext = picked.name.split(".").pop()?.toLowerCase() ?? "";
    if (!ACCEPTED_EXTENSIONS.includes(ext)) return setError("Format non accepté. Formats acceptés : documents (PDF, Word, Excel, PowerPoint, texte, OpenDocument), audio (mp3, m4a, wav, ogg, aac) et images (jpg, png, webp, gif).");
    if (picked.size === 0) return setError("Le fichier est vide.");
    if (picked.size > MAX_UPLOAD_MB * 1024 * 1024) return setError(`Le fichier dépasse la taille maximale (${MAX_UPLOAD_MB} Mo).`);
    setError(null);
    setFile(picked);
    if (!titleTouched.current) setTitle(titleFromFileName(picked.name));
  }

  function onDrop(e: DragEvent) {
    e.preventDefault();
    setDragging(false);
    if (!busy) choose(e.dataTransfer.files[0]);
  }

  async function submit() {
    if (!file) return;
    if (!categoryId) {
      setCategoryError("Choisis une catégorie pour classer ce fichier.");
      document.querySelector<HTMLElement>('[aria-labelledby="category-label"] button')?.focus();
      return;
    }
    setError(null);
    setPhase("uploading");
    setProgress(0);
    try {
      const thumbnail = await makeThumbnail(file, guessMime(file)); // PDF et photos : petite image pour la grille (sinon null)
      const { file: created } = await uploadFile(file, { title, description, folderId, categoryId, themeIds: themes.map((t) => t.id), eventId: event?.id ?? null, docDate }, setProgress, thumbnail);
      setResult(created);
      setPhase("done");
      onUploaded();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "L'envoi a échoué.");
      setPhase("idle");
    }
  }

  function openResult() {
    if (!result) return;
    onClose();
    navigate(filePagePath(result.id));
  }

  const SelectedIcon = file ? fileKinds[toUiKind(guessKind(file.name))].icon : UploadCloud;

  return (
    <AnimatePresence>
      {open && (
        <motion.div className="fixed inset-0 z-50 flex items-end justify-center bg-black/55 p-3 backdrop-blur-sm sm:items-center sm:p-6" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} transition={{ duration: 0.18 }} onMouseDown={(e) => e.target === e.currentTarget && !busy && onClose()}>
          <motion.div
            ref={panelRef}
            tabIndex={-1}
            role="dialog"
            aria-modal="true"
            aria-labelledby="upload-title"
            initial={{ opacity: 0, y: 24, scale: 0.98 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 16, scale: 0.98, transition: { duration: 0.15 } }}
            transition={{ type: "spring", stiffness: 380, damping: 32 }}
            className="flex max-h-[92dvh] w-full max-w-xl flex-col overflow-y-auto rounded-3xl border border-border bg-surface p-6 shadow-card outline-none sm:p-7"
          >
            <div className="flex items-start justify-between gap-4">
              <h2 id="upload-title" className="text-xl font-bold tracking-tight">
                {phase === "done" ? "Fichier ajouté" : "Ajouter un fichier"}
              </h2>
              <button type="button" onClick={onClose} disabled={busy} aria-label="Fermer" className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-muted transition-colors hover:bg-surface2 hover:text-text disabled:opacity-40">
                <X size={20} strokeWidth={1.75} />
              </button>
            </div>

            {phase === "done" && result ? (
              <div className="mt-5 flex flex-col gap-5">
                <div className="flex items-center gap-4 rounded-2xl border border-border bg-surface2 p-4">
                  <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-full" style={{ background: "color-mix(in srgb, var(--ok) 16%, transparent)", color: "var(--ok)" }}>
                    <CheckCircle2 size={24} strokeWidth={1.75} aria-hidden="true" />
                  </span>
                  <div className="min-w-0">
                    <p className="truncate font-semibold">{result.title}</p>
                    <p className="text-sm text-muted">
                      {fileKinds[toUiKind(result.kind)].label}, {formatSize(result.sizeBytes)}
                    </p>
                  </div>
                </div>
                {(result.category || result.folder || result.event || result.themes.length > 0 || result.docDate) && (
                  <ul className="flex flex-wrap gap-2 text-sm" aria-label="Classement du fichier">
                    {result.category && (
                      <li className="inline-flex items-center gap-2 rounded-full border border-border bg-surface2 px-3 py-1 font-medium">
                        <span className="h-2.5 w-2.5 rounded-full" style={{ background: result.category.color }} aria-hidden="true" />
                        {result.category.name}
                      </li>
                    )}
                    {result.folder && <li className="rounded-full border border-border bg-surface2 px-3 py-1">Dossier : {result.folder.name}</li>}
                    {result.event && <li className="rounded-full border border-border bg-surface2 px-3 py-1">{result.event.name}</li>}
                    {result.docDate && <li className="rounded-full border border-border bg-surface2 px-3 py-1">{formatDate(result.docDate)}</li>}
                    {result.themes.map((t) => (
                      <li key={t.id} className="rounded-full border border-border bg-surface2 px-3 py-1">
                        {t.name}
                      </li>
                    ))}
                  </ul>
                )}
                {error && <p role="alert" className="text-sm text-bad">{error}</p>}
                <div className="flex flex-wrap justify-end gap-3">
                  <Button variant="ghost" onClick={reset}>
                    Ajouter un autre
                  </Button>
                  <Button variant="outline" icon={ExternalLink} onClick={openResult}>
                    Ouvrir le fichier
                  </Button>
                </div>
              </div>
            ) : (
              <div className="mt-5 flex flex-col gap-5">
                <label
                  onDragOver={(e) => {
                    e.preventDefault();
                    setDragging(true);
                  }}
                  onDragLeave={() => setDragging(false)}
                  onDrop={onDrop}
                  className={`flex cursor-pointer items-center gap-4 rounded-2xl border-2 border-dashed p-5 transition-colors focus-within:border-accent ${dragging ? "border-accent bg-surface2" : "border-border hover:border-muted"} ${busy ? "pointer-events-none opacity-70" : ""}`}
                >
                  <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-full bg-surface2 text-accent-text">
                    <SelectedIcon size={24} strokeWidth={1.75} aria-hidden="true" />
                  </span>
                  <span className="min-w-0 flex-1">
                    {file ? (
                      <>
                        <span className="block truncate font-semibold">{file.name}</span>
                        <span className="text-sm text-muted">{formatSize(file.size)}, clique pour changer</span>
                      </>
                    ) : (
                      <>
                        <span className="block font-semibold">Glisse un fichier ici ou clique pour le choisir</span>
                        <span className="text-sm text-muted">PDF, Word, audio ou image, {MAX_UPLOAD_MB} Mo maximum</span>
                      </>
                    )}
                  </span>
                  <input ref={inputRef} type="file" className="sr-only" accept={ACCEPTED_EXTENSIONS.map((e) => `.${e}`).join(",")} onChange={(e) => choose(e.target.files?.[0])} disabled={busy} />
                </label>

                <TextField id="file-title" label="Titre" icon={Type} value={title} onChange={(e) => {
                    titleTouched.current = true;
                    setTitle(e.target.value);
                  }} placeholder="Nom affiché dans le catalogue" maxLength={200} disabled={busy} />

                <CategoryPicker
                  value={categoryId}
                  onChange={(id) => {
                    setCategoryId(id);
                    setCategoryError(null);
                  }}
                  error={categoryError}
                  disabled={busy}
                />

                <FolderPicker value={folderId} onChange={setFolderId} disabled={busy} />

                <EventPicker
                  value={event}
                  onChange={(ev) => {
                    setEvent(ev);
                    if (ev?.eventDate && !dateTouched.current) setDocDate(ev.eventDate);
                  }}
                  disabled={busy}
                />

                <TextField
                  id="file-date"
                  label="Date du document (facultatif)"
                  icon={CalendarDays}
                  type="date"
                  value={docDate}
                  onChange={(e) => {
                    dateTouched.current = true;
                    setDocDate(e.target.value);
                  }}
                  disabled={busy}
                />

                <div className="flex flex-col gap-2">
                  <label htmlFor="file-description" className="text-sm font-semibold">
                    Description <span className="font-normal text-faint">(facultatif)</span>
                  </label>
                  <div className="flex items-start gap-3 rounded-2xl border border-border bg-surface2 px-4 py-3 transition-shadow focus-within:border-accent focus-within:shadow-[0_0_0_4px_color-mix(in_srgb,var(--accent)_20%,transparent)]">
                    <FileText size={19} strokeWidth={1.75} className="mt-0.5 shrink-0 text-faint" aria-hidden="true" />
                    <textarea id="file-description" rows={2} value={description} onChange={(e) => setDescription(e.target.value)} maxLength={2000} disabled={busy} placeholder="De quoi parle ce fichier ?" className="min-w-0 flex-1 resize-none bg-transparent text-[15px] text-text outline-none placeholder:text-faint" />
                  </div>
                </div>

                <ThemePicker selected={themes} onChange={setThemes} contextText={`${title} ${description}`} disabled={busy} />

                {busy && (
                  <div role="progressbar" aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(progress * 100)} aria-label="Envoi en cours">
                    <div className="h-2 overflow-hidden rounded-full bg-surface2">
                      <motion.div className="h-full rounded-full" style={{ background: "linear-gradient(90deg, var(--c2), var(--c1))" }} animate={{ width: `${Math.round(progress * 100)}%` }} transition={{ duration: 0.2 }} />
                    </div>
                    <p className="mt-2 text-sm text-muted">Envoi en cours : {Math.round(progress * 100)} %</p>
                  </div>
                )}

                {error && (
                  <div role="alert" className="flex items-start gap-2.5 rounded-2xl border border-bad/40 bg-bad/10 px-4 py-3 text-sm text-bad">
                    <AlertCircle size={18} strokeWidth={1.75} className="mt-0.5 shrink-0" aria-hidden="true" />
                    <span>{error}</span>
                  </div>
                )}

                <div className="flex justify-end gap-3">
                  <Button variant="ghost" onClick={onClose} disabled={busy}>
                    Annuler
                  </Button>
                  <Button variant="solid" onClick={submit} disabled={!file || busy} className="disabled:opacity-50">
                    {busy && <Loader2 size={18} className="animate-spin" aria-hidden="true" />}
                    {busy ? "Envoi..." : "Ajouter le fichier"}
                  </Button>
                </div>
              </div>
            )}
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
