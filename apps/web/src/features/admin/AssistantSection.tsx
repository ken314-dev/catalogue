import { useState } from "react";
import { CheckCircle2, Info, ShieldAlert, Sparkles, TriangleAlert } from "lucide-react";
import { ApiError } from "../../core/api";
import { getAi, setAi, type AiState } from "./adminApi";
import { Loading } from "./ui";
import { useLoad } from "./useLoad";

const card = "flex flex-col gap-4 rounded-[22px] border border-border bg-surface p-5 shadow-card";
const plural = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;

// Administration > Assistant IA : l'explication par Gemini est éteinte tant que tu ne l'allumes pas.
// L'explication « locale » (Comprendre ce résultat) n'a pas besoin de réglage : elle ne quitte jamais le serveur.
export function AssistantSection() {
  const { data, error, reload } = useLoad(getAi);
  const [state, setState] = useState<AiState | null>(null);
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  const ai = state ?? data;

  if (!ai) return <Loading error={error} onRetry={reload} />;

  async function toggle() {
    setBusy(true);
    setProblem(null);
    try {
      setState(await setAi(!ai!.enabled));
    } catch (err) {
      setProblem(err instanceof ApiError ? err.message : "Impossible de changer ce réglage.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="grid gap-4 lg:grid-cols-2 lg:gap-5">
      <section className={card} aria-labelledby="ai-gemini">
        <div className="flex items-start justify-between gap-4">
          <div className="flex flex-col gap-1">
            <h2 id="ai-gemini" className="flex items-center gap-2 text-[17px] font-bold">
              <Sparkles size={19} strokeWidth={1.75} aria-hidden="true" />
              Explication par Gemini
            </h2>
            <p className="text-sm text-muted">Sur la page Recherche, le bouton « Explication par Gemini » rédige quelques phrases pour dire de quoi parle un résultat. Il est réservé aux administrateurs et aux contributeurs.</p>
          </div>
          <button type="button" role="switch" aria-checked={ai.enabled} aria-label="Autoriser l'explication par Gemini" disabled={busy} onClick={() => void toggle()} className={`relative h-7 w-12 shrink-0 rounded-full border transition-colors disabled:opacity-60 ${ai.enabled ? "border-accent bg-accent" : "border-border bg-surface2"}`}>
            <span className={`absolute top-0.5 h-5 w-5 rounded-full bg-white shadow transition-all ${ai.enabled ? "left-[26px]" : "left-0.5"}`} />
          </button>
        </div>
        <p className="flex items-center gap-2 text-sm font-semibold" role="status">
          {ai.enabled ? <CheckCircle2 size={17} className="text-ok" aria-hidden="true" /> : <Info size={17} className="text-muted" aria-hidden="true" />}
          {ai.enabled ? "Activée" : "Désactivée (réglage par défaut)"}
        </p>
        {problem && <p role="alert" className="text-sm text-bad">{problem}</p>}
        {ai.enabled && !ai.keyPresent && (
          <p className="flex items-start gap-2 rounded-2xl border border-border bg-surface2 px-4 py-3 text-[13px] leading-relaxed" role="status">
            <TriangleAlert size={17} className="mt-0.5 shrink-0 text-bad" aria-hidden="true" />
            <span>La clé Gemini est absente : ajoute <code>GEMINI_API_KEY=…</code> dans le fichier <code>apps/api/.env</code>, puis relance l'API. Le bouton reste grisé tant qu'elle manque.</span>
          </p>
        )}
        <dl className="grid grid-cols-2 gap-3 text-sm">
          <div>
            <dt className="text-xs text-faint">Clé Gemini</dt>
            <dd className="font-semibold">{ai.keyPresent ? "Présente" : "Absente"}</dd>
          </div>
          <div>
            <dt className="text-xs text-faint">Modèle</dt>
            <dd className="font-semibold">{ai.model}</dd>
          </div>
          <div>
            <dt className="text-xs text-faint">Envois (30 derniers jours)</dt>
            <dd className="font-semibold">{ai.sentLast30Days}</dd>
          </div>
          <div>
            <dt className="text-xs text-faint">Explications gardées</dt>
            <dd className="font-semibold">{ai.savedExplanations}</dd>
          </div>
        </dl>
        <p className="text-[13px] text-muted">Chaque envoi est inscrit dans l'onglet Journal (qui, quel document, quelle question). Une même question sur un même document n'est envoyée qu'une fois : la réponse est gardée.</p>
      </section>

      <section className={card} aria-labelledby="ai-conf">
        <h2 id="ai-conf" className="flex items-center gap-2 text-[17px] font-bold">
          <ShieldAlert size={19} strokeWidth={1.75} aria-hidden="true" />
          Documents confidentiels
        </h2>
        <p className="text-sm text-muted">Un document confidentiel n'a jamais de bouton Gemini : rien ne part chez Google. Tu peux marquer un fichier (bouton Modifier de sa fiche) ou toute une catégorie (onglet Catégories).</p>
        <dl className="grid grid-cols-2 gap-3 text-sm">
          <div>
            <dt className="text-xs text-faint">Fichiers marqués</dt>
            <dd className="font-semibold">{plural(ai.confidentialFiles, "fichier", "fichiers")}</dd>
          </div>
          <div>
            <dt className="text-xs text-faint">Catégories marquées</dt>
            <dd className="font-semibold">{plural(ai.confidentialCategories, "catégorie", "catégories")}</dd>
          </div>
        </dl>
        <div className="rounded-2xl border border-border bg-surface2 px-4 py-3 text-[13px] leading-relaxed text-muted">
          <p className="font-semibold text-text">À savoir sur l'offre gratuite de Gemini</p>
          <p className="mt-1">Google peut utiliser les extraits envoyés pour améliorer ses produits et les faire relire par des personnes. N'envoie rien de privé : marque ces documents « confidentiels ». Si tu passes un jour à une offre payante, relis les conditions de Google.</p>
        </div>
      </section>
    </div>
  );
}
