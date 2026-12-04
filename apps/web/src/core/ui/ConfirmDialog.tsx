import { useEffect, useState, type ReactNode } from "react";
import { Loader2 } from "lucide-react";
import { ApiError } from "../api";
import { Button } from "./Button";
import { Dialog } from "./Dialog";

// Demande confirmation avant une action. `onConfirm` peut échouer : le message de l'API s'affiche dans la fenêtre, qui reste ouverte.
export function ConfirmDialog({ open, title, children, confirmLabel, danger = false, disabled = false, onConfirm, onClose }: { open: boolean; title: string; children: ReactNode; confirmLabel: string; danger?: boolean; disabled?: boolean; onConfirm: () => Promise<void>; onClose: () => void }) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  useEffect(() => {
    if (open) {
      setBusy(false);
      setError(null);
    }
  }, [open]);

  async function confirm() {
    setBusy(true);
    setError(null);
    try {
      await onConfirm();
      onClose();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "L'action a échoué.");
      setBusy(false);
    }
  }

  return (
    <Dialog
      open={open}
      title={title}
      onClose={onClose}
      busy={busy}
      footer={
        <>
          <Button variant="ghost" onClick={onClose} disabled={busy}>
            Annuler
          </Button>
          <Button variant={danger ? "ghost" : "solid"} onClick={confirm} disabled={busy || disabled} data-autofocus className={danger ? "!border-bad/50 !text-bad" : ""}>
            {busy && <Loader2 size={16} className="animate-spin" aria-hidden="true" />}
            {confirmLabel}
          </Button>
        </>
      }
    >
      <div className="text-sm leading-relaxed text-muted">{children}</div>
      {error && (
        <p role="alert" className="mt-3 text-sm text-bad">
          {error}
        </p>
      )}
    </Dialog>
  );
}
