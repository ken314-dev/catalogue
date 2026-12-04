import { useEffect, useRef, useState, type FormEvent } from "react";
import { FolderPlus, Loader2 } from "lucide-react";
import { ApiError } from "../../core/api";
import { Button } from "../../core/ui/Button";
import { createFolder } from "./foldersApi";
import type { Folder } from "./types";

// Petit formulaire pour créer un dossier dans le dossier ouvert (ou à la racine).
export function NewFolderForm({ parentId, parentName, onCreated, onCancel }: { parentId: string | null; parentName: string | null; onCreated: (folder: Folder) => void; onCancel: () => void }) {
  const [name, setName] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  useEffect(() => inputRef.current?.focus(), []);

  async function submit(e: FormEvent) {
    e.preventDefault();
    if (!name.trim()) return setError("Donne un nom au dossier.");
    setBusy(true);
    setError(null);
    try {
      onCreated(await createFolder(name, parentId));
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "La création a échoué.");
      setBusy(false);
    }
  }

  return (
    <form onSubmit={submit} onKeyDown={(e) => e.key === "Escape" && !busy && onCancel()} className="mx-1 mb-2 flex flex-col gap-3 rounded-2xl border border-border bg-surface2/60 p-3">
      <label htmlFor="new-folder-name" className="text-[13px] font-semibold">
        Nouveau dossier {parentName ? `dans « ${parentName} »` : "à la racine"}
      </label>
      <div className="flex flex-col gap-3">
        <div className="flex h-11 min-w-0 flex-1 items-center gap-2.5 rounded-xl border border-border bg-surface px-3 transition-shadow focus-within:border-accent focus-within:shadow-[0_0_0_4px_color-mix(in_srgb,var(--accent)_20%,transparent)]">
          <FolderPlus size={19} strokeWidth={1.75} className="shrink-0 text-faint" aria-hidden="true" />
          <input ref={inputRef} id="new-folder-name" value={name} onChange={(e) => setName(e.target.value)} maxLength={80} disabled={busy} placeholder="Nom du dossier" className="h-full min-w-0 flex-1 bg-transparent text-[15px] text-text outline-none placeholder:text-faint" />
        </div>
        <div className="flex flex-wrap gap-2">
          <Button variant="ghost" onClick={onCancel} disabled={busy}>
            Annuler
          </Button>
          <Button variant="solid" type="submit" disabled={busy}>
            {busy && <Loader2 size={16} className="animate-spin" aria-hidden="true" />}
            Créer le dossier
          </Button>
        </div>
      </div>
      {error && (
        <p role="alert" className="text-sm text-bad">
          {error}
        </p>
      )}
    </form>
  );
}
