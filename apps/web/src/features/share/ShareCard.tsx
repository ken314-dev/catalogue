import { useEffect, useState } from "react";
import { Check, Copy, Link2, Loader2 } from "lucide-react";
import { ApiError } from "../../core/api";
import { Collapsible } from "../../core/ui/Collapsible";
import { ConfirmDialog } from "../../core/ui/ConfirmDialog";
import { createShare, formatDateTime, getShare, revokeShare, SHARE_DURATIONS, sharePageUrl, type ShareInfo } from "./shareApi";

// Carte rétractable « Partager par lien » de la page d'un fichier (visible seulement pour qui peut gérer le fichier).
// Le lien n'est affiché qu'à sa création : le serveur n'en garde que l'empreinte. Ensuite on voit son état (expiration, ouvertures).
export function ShareCard({ fileId }: { fileId: string }) {
  const [share, setShare] = useState<ShareInfo | null | undefined>(undefined); // undefined : chargement
  const [url, setUrl] = useState<string | null>(null);
  const [days, setDays] = useState(7);
  const [busy, setBusy] = useState(false);
  const [copied, setCopied] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [revoking, setRevoking] = useState(false);

  useEffect(() => {
    let cancelled = false;
    setShare(undefined);
    setUrl(null);
    setCopied(false);
    setError(null);
    getShare(fileId).then(
      (s) => !cancelled && setShare(s),
      (err) => {
        if (cancelled) return;
        setShare(null);
        setError(err instanceof ApiError ? err.message : "Impossible de lire l'état du lien.");
      },
    );
    return () => {
      cancelled = true;
    };
  }, [fileId]);

  async function create() {
    setBusy(true);
    setError(null);
    try {
      const made = await createShare(fileId, days);
      setUrl(sharePageUrl(made.token));
      setCopied(false);
      setShare({ createdAt: new Date().toISOString(), expiresAt: made.expiresAt, expired: false, opens: 0, lastOpenedAt: null });
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Le lien n'a pas pu être créé.");
    } finally {
      setBusy(false);
    }
  }

  async function copy(input: HTMLInputElement | null) {
    if (!url) return;
    try {
      await navigator.clipboard.writeText(url);
      setCopied(true);
    } catch {
      input?.select(); // presse-papiers refusé : le lien est sélectionné, il suffit de le copier à la main
    }
  }

  const live = share && !share.expired;

  return (
    <>
      <Collapsible title="Partager par lien" icon={Link2}>
        <div className="flex flex-col gap-3 p-5">

      {share === undefined ? (
        <p className="flex items-center gap-2 text-sm text-muted" role="status">
          <Loader2 size={16} className="animate-spin" aria-hidden="true" />
          Chargement
        </p>
      ) : (
        <>
          {!share && <p className="text-sm text-muted">Crée un lien pour envoyer ce fichier à quelqu'un qui n'a pas de compte. Il pourra le lire ou le télécharger, sans rien modifier.</p>}

          {url && (
            <div className="flex flex-col gap-2">
              <label htmlFor="share-url" className="text-[13px] text-muted">
                Copie ce lien maintenant : il ne sera plus affiché ensuite.
              </label>
              <div className="flex gap-2">
                <input id="share-url" readOnly value={url} onFocus={(e) => e.currentTarget.select()} className="min-w-0 flex-1 rounded-xl border border-border bg-surface2 px-3 py-2.5 text-[13px] text-text outline-none focus-visible:border-accent" />
                <button type="button" onClick={(e) => void copy(e.currentTarget.previousElementSibling as HTMLInputElement)} className="flex shrink-0 items-center gap-2 rounded-xl border border-text px-3.5 py-2.5 text-sm font-semibold text-text transition-colors hover:bg-surface2">
                  {copied ? <Check size={16} strokeWidth={2} aria-hidden="true" /> : <Copy size={16} strokeWidth={2} aria-hidden="true" />}
                  {copied ? "Copié" : "Copier"}
                </button>
              </div>
            </div>
          )}

          {share && (
            <p className={`text-sm ${share.expired ? "text-bad" : "text-muted"}`} role="status">
              {share.expired ? "Le lien a expiré le " : "Lien actif jusqu'au "}
              <b className="text-text">{formatDateTime(share.expiresAt)}</b>
              {share.opens > 0 ? `, ouvert ${share.opens} fois` : ", pas encore ouvert"}
              {share.lastOpenedAt && share.opens > 0 ? ` (dernière fois le ${formatDateTime(share.lastOpenedAt)})` : ""}.
            </p>
          )}

          <div className="flex flex-wrap items-center gap-2.5">
            <label htmlFor="share-days" className="text-sm text-muted">
              Valable
            </label>
            <select id="share-days" value={days} onChange={(e) => setDays(Number(e.target.value))} className="rounded-xl border border-border bg-surface2 px-3 py-2.5 text-sm font-medium text-text outline-none focus-visible:border-accent">
              {SHARE_DURATIONS.map((d) => (
                <option key={d.days} value={d.days}>
                  {d.label}
                </option>
              ))}
            </select>
            <button type="button" onClick={create} disabled={busy} className="flex flex-1 items-center justify-center gap-2 rounded-xl border border-text px-3.5 py-2.5 text-sm font-semibold text-text transition-colors hover:bg-surface2 disabled:opacity-60">
              {busy && <Loader2 size={16} className="animate-spin" aria-hidden="true" />}
              {share ? "Créer un nouveau lien" : "Créer le lien"}
            </button>
          </div>
          {share && <p className="text-[13px] text-faint">Un nouveau lien remplace l'ancien : l'ancien cesse de fonctionner.</p>}

          {live && (
            <button type="button" onClick={() => setRevoking(true)} className="rounded-xl border border-border px-3.5 py-2.5 text-sm font-semibold text-accent-text transition-colors hover:bg-surface2">
              Révoquer le lien
            </button>
          )}
        </>
      )}

      {error && (
        <p role="alert" className="text-sm text-bad">
          {error}
        </p>
      )}
        </div>
      </Collapsible>

      <ConfirmDialog
        open={revoking}
        title="Révoquer le lien ?"
        confirmLabel="Révoquer"
        danger
        onClose={() => setRevoking(false)}
        onConfirm={async () => {
          await revokeShare(fileId);
          setShare(null);
          setUrl(null);
        }}
      >
        Le lien cessera de fonctionner tout de suite pour toutes les personnes qui l'ont reçu.
      </ConfirmDialog>
    </>
  );
}
