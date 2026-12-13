import { useState, type FormEvent, type ReactNode } from "react";
import { Loader2 } from "lucide-react";
import { ApiError } from "../../core/api";
import { Button } from "../../core/ui/Button";
import { Dialog } from "../../core/ui/Dialog";

// Style commun des champs de saisie de l'administration.
export const INPUT = "h-11 w-full rounded-2xl border border-border bg-surface2 px-4 text-[15px] text-text outline-none transition-shadow placeholder:text-faint focus:border-accent focus:shadow-[0_0_0_4px_color-mix(in_srgb,var(--accent)_20%,transparent)] disabled:opacity-60";

export function Field({ label, htmlFor, hint, children }: { label: string; htmlFor: string; hint?: string; children: ReactNode }) {
  return (
    <div className="flex flex-col gap-1.5">
      <label htmlFor={htmlFor} className="text-sm font-semibold">
        {label}
      </label>
      {children}
      {hint && <p className="text-[13px] text-faint">{hint}</p>}
    </div>
  );
}

// Fenêtre de formulaire : le bouton valide `onSubmit`; si l'API refuse, son message s'affiche et la fenêtre reste ouverte.
// À monter seulement quand elle doit être ouverte (les champs repartent de leurs valeurs de départ à chaque ouverture).
export function FormDialog({ title, confirmLabel, onSubmit, onClose, children, danger = false }: { title: string; confirmLabel: string; onSubmit: () => Promise<void>; onClose: () => void; children: ReactNode; danger?: boolean }) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  async function submit(e: FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      await onSubmit();
      onClose();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "L'action a échoué.");
      setBusy(false);
    }
  }
  return (
    <Dialog open title={title} onClose={onClose} busy={busy}>
      <form onSubmit={submit} className="flex flex-col gap-4 pb-3">
        {children}
        {error && (
          <p role="alert" className="text-sm text-bad">
            {error}
          </p>
        )}
        <div className="flex flex-wrap justify-end gap-2">
          <Button variant="ghost" onClick={onClose} disabled={busy}>
            Annuler
          </Button>
          <Button variant="solid" type="submit" disabled={busy} className={danger ? "!bg-none !bg-bad" : ""}>
            {busy && <Loader2 size={16} className="animate-spin" aria-hidden="true" />}
            {confirmLabel}
          </Button>
        </div>
      </form>
    </Dialog>
  );
}

export function Loading({ error, onRetry }: { error: string | null; onRetry: () => void }) {
  if (error) {
    return (
      <div className="flex flex-wrap items-center gap-3 rounded-[22px] border border-border bg-surface p-5" role="alert">
        <p className="text-sm text-bad">{error}</p>
        <Button variant="ghost" onClick={onRetry}>
          Réessayer
        </Button>
      </div>
    );
  }
  return (
    <div className="flex justify-center py-16 text-muted" role="status" aria-label="Chargement">
      <Loader2 size={26} className="animate-spin" aria-hidden="true" />
    </div>
  );
}

// Petite pastille d'état.
export function Badge({ children, tone = "neutral" }: { children: ReactNode; tone?: "neutral" | "bad" | "accent" }) {
  const cls = tone === "bad" ? "border-bad/50 text-bad" : tone === "accent" ? "border-accent/50 text-accent-text" : "border-border text-muted";
  return <span className={`inline-flex items-center rounded-full border px-2.5 py-0.5 text-xs font-semibold ${cls}`}>{children}</span>;
}

// Bouton d'action discret d'une ligne de liste.
export function RowButton({ children, danger = false, ...props }: React.ButtonHTMLAttributes<HTMLButtonElement> & { danger?: boolean }) {
  return (
    <button type="button" {...props} className={`rounded-[10px] border border-border px-3 py-1.5 text-[13px] font-semibold transition-colors hover:bg-surface2 disabled:cursor-not-allowed disabled:opacity-40 ${danger ? "text-accent-text" : "text-text"}`}>
      {children}
    </button>
  );
}

export const listCard = "overflow-hidden rounded-[22px] border border-border bg-surface shadow-card";
export const listRow = "flex flex-wrap items-center gap-x-4 gap-y-2.5 border-b border-border px-5 py-3.5 last:border-b-0";
