import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { Loader2 } from "lucide-react";
import { ApiError } from "../../core/api";
import { Button } from "../../core/ui/Button";
import { getActivity, type ActivityEntry } from "./adminApi";
import { Loading, listCard } from "./ui";

const text = (v: unknown): string => (typeof v === "string" ? v : "");
const plural = (n: unknown, one: string, many: string) => `${Number(n) || 0} ${Number(n) === 1 ? one : many}`;

// Une phrase lisible pour chaque action du journal.
function describe(e: ActivityEntry): string {
  const d = e.detail ?? {};
  switch (e.action) {
    case "open": return "a consulté";
    case "download": return "a téléchargé";
    case "file_rename": return "a renommé";
    case "file_move": return "a déplacé";
    case "file_edit": return "a modifié les informations de";
    case "file_trash": return "a mis à la corbeille";
    case "file_restore": return "a restauré";
    case "file_purge": return "a supprimé définitivement";
    case "files_move": return `a déplacé ${plural(d.count, "fichier", "fichiers")}`;
    case "files_trash": return `a mis ${plural(d.count, "fichier", "fichiers")} à la corbeille`;
    case "folder_rename": return `a renommé le dossier « ${text(d.from)} » en « ${text(d.to)} »`;
    case "folder_move": return `a déplacé le dossier « ${text(d.name)} »`;
    case "folder_delete": return `a supprimé le dossier « ${text(d.name)} »`;
    case "share_create": return "a créé un lien de partage pour";
    case "share_revoke": return "a révoqué le lien de partage de";
    case "share_open": return "Un visiteur a ouvert le lien de partage de";
    case "share_download": return "Un visiteur a téléchargé via le lien de partage";
    case "user_create": return `a créé le compte ${text(d.email)}`;
    case "user_update": return `a modifié le compte ${text(d.email)}${Array.isArray(d.changes) ? ` (${d.changes.map((c) => describeChange(String(c))).join(", ")})` : ""}`;
    case "category_create": return `a créé la catégorie « ${text(d.name)} »`;
    case "category_update": return `a modifié la catégorie « ${text(d.from)} »${d.to && d.to !== d.from ? ` (devenue « ${text(d.to)} »)` : ""}`;
    case "category_confidential": return `a rendu la catégorie « ${text(d.name)} » ${d.confidential ? "confidentielle" : "non confidentielle"}`;
    case "ai_enable": return "a activé l'explication par Gemini";
    case "ai_disable": return "a désactivé l'explication par Gemini";
    case "ai_explain": return `a envoyé des extraits à Gemini (IA de Google) pour expliquer un résultat de recherche${d.question ? ` : « ${text(d.question)} »` : ""}, document`;
    case "category_delete": return `a supprimé la catégorie « ${text(d.name)} »`;
    case "theme_update": return `a renommé le thème « ${text(d.from)} » en « ${text(d.to)} »`;
    case "theme_merge": return `a fusionné le thème « ${text(d.from)} » dans « ${text(d.into)} »`;
    case "theme_delete": return `a supprimé le thème « ${text(d.name)} »`;
    case "event_update": return `a modifié l'événement « ${text(d.from)} »${d.to && d.to !== d.from ? ` (devenu « ${text(d.to)} »)` : ""}`;
    case "event_merge": return `a fusionné l'événement « ${text(d.from)} » dans « ${text(d.into)} »`;
    case "event_delete": return `a supprimé l'événement « ${text(d.name)} »`;
    default: return e.action;
  }
}

function describeChange(c: string): string {
  if (c.startsWith("role:")) return "rôle changé";
  if (c === "name") return "nom changé";
  if (c === "password") return "mot de passe changé";
  if (c === "disabled") return "désactivé";
  if (c === "enabled") return "réactivé";
  return c;
}

const when = (iso: string) => new Date(iso).toLocaleString("fr-FR", { dateStyle: "long", timeStyle: "short" });

export function ActivitySection() {
  const [onlyActions, setOnlyActions] = useState(true);
  const [entries, setEntries] = useState<ActivityEntry[] | null>(null);
  const [next, setNext] = useState<number | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [more, setMore] = useState(false);
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    let cancelled = false;
    setEntries(null);
    setError(null);
    getActivity(null, onlyActions).then(
      (r) => {
        if (cancelled) return;
        setEntries(r.entries);
        setNext(r.next);
      },
      (err) => !cancelled && setError(err instanceof ApiError ? err.message : "Impossible de charger le journal."),
    );
    return () => {
      cancelled = true;
    };
  }, [onlyActions, attempt]);

  async function loadMore() {
    if (next === null) return;
    setMore(true);
    try {
      const r = await getActivity(next, onlyActions);
      setEntries((cur) => [...(cur ?? []), ...r.entries]);
      setNext(r.next);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Impossible de charger la suite.");
    } finally {
      setMore(false);
    }
  }

  return (
    <div className="flex flex-col gap-4">
      <label className="flex w-fit items-center gap-2.5 text-sm text-muted">
        <input type="checkbox" checked={!onlyActions} onChange={(e) => setOnlyActions(!e.target.checked)} className="h-4 w-4 accent-[var(--accent)]" />
        Afficher aussi les consultations et les téléchargements
      </label>

      {!entries ? (
        <Loading error={error} onRetry={() => setAttempt((a) => a + 1)} />
      ) : entries.length === 0 ? (
        <p className="rounded-[22px] border border-border bg-surface p-8 text-center text-sm text-muted">Aucune action enregistrée.</p>
      ) : (
        <>
          <ul className={listCard}>
            {entries.map((e) => (
              <li key={e.id} className="flex flex-col gap-0.5 border-b border-border px-5 py-3 last:border-b-0">
                <p className="text-[15px] leading-snug">
                  <span className="font-semibold">{e.userName ?? (e.action.startsWith("share_") ? "" : "Compte supprimé")}</span>
                  {e.userName || !e.action.startsWith("share_") ? " " : ""}
                  {describe(e)}
                  {e.fileId && e.fileTitle && (
                    <>
                      {" "}
                      <Link to={`/bibliotheque/fichier/${e.fileId}`} className="font-semibold text-accent-text underline-offset-2 hover:underline">
                        {e.fileTitle}
                      </Link>
                    </>
                  )}
                  {e.fileId && !e.fileTitle && <span className="text-muted"> (fichier supprimé)</span>}
                </p>
                <p className="text-[13px] text-faint">{when(e.createdAt)}</p>
              </li>
            ))}
          </ul>
          {next !== null && (
            <div className="flex justify-center">
              <Button variant="ghost" onClick={loadMore} disabled={more}>
                {more && <Loader2 size={16} className="animate-spin" aria-hidden="true" />}
                Afficher les actions plus anciennes
              </Button>
            </div>
          )}
        </>
      )}
    </div>
  );
}
