import { useEffect, useState, type FormEvent } from "react";
import { Loader2 } from "lucide-react";
import { ApiError } from "../api";
import { Button } from "./Button";
import { Dialog } from "./Dialog";

// Demande un texte (renommer un dossier ou un fichier). Si l'API refuse (nom déjà pris...), son message s'affiche dans la fenêtre.
export function TextPromptDialog({ open, title, label, initial, confirmLabel, maxLength, onSubmit, onClose }: { open: boolean; title: string; label: string; initial: string; confirmLabel: string; maxLength: number; onSubmit: (value: string) => Promise<void>; onClose: () => void }) {
  const [value, setValue] = useState(initial);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  useEffect(() => {
    if (open) {
      setValue(initial);
      setBusy(false);
      setError(null);
    }
  }, [open, initial]);

  async function submit(e: FormEvent) {
    e.preventDefault();
    if (!value.trim()) return setError("Le nom ne peut pas être vide.");
    if (value.trim() === initial.trim()) return onClose();
    setBusy(true);
    setError(null);
    try {
      await onSubmit(value.trim());
      onClose();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "L'action a échoué.");
      setBusy(false);
    }
  }

  return (
    <Dialog open={open} title={title} onClose={onClose} busy={busy}>
      <form onSubmit={submit} className="flex flex-col gap-4 pb-3">
        <div className="flex flex-col gap-2">
          <label htmlFor="prompt-value" className="text-sm font-semibold">
            {label}
          </label>
          <input id="prompt-value" value={value} onChange={(e) => setValue(e.target.value)} maxLength={maxLength} disabled={busy} onFocus={(e) => e.currentTarget.select()} className="h-12 rounded-2xl border border-border bg-surface2 px-4 text-[15px] text-text outline-none transition-shadow focus:border-accent focus:shadow-[0_0_0_4px_color-mix(in_srgb,var(--accent)_20%,transparent)]" />
        </div>
        {error && (
          <p role="alert" className="text-sm text-bad">
            {error}
          </p>
        )}
        <div className="flex flex-wrap justify-end gap-2">
          <Button variant="ghost" onClick={onClose} disabled={busy}>
            Annuler
          </Button>
          <Button variant="solid" type="submit" disabled={busy}>
            {busy && <Loader2 size={16} className="animate-spin" aria-hidden="true" />}
            {confirmLabel}
          </Button>
        </div>
      </form>
    </Dialog>
  );
}
