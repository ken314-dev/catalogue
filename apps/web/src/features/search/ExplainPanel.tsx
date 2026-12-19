import { useEffect, useState } from "react";
import { Check, Loader2, ShieldAlert, Sparkles, TriangleAlert, X } from "lucide-react";
import { ApiError } from "../../core/api";
import { formatDate } from "../catalog";
import { explainGemini, explainLocal, type GeminiExplanation, type GeminiStatus, type LocalExplanation } from "./explainApi";
import { Highlighted } from "./Highlighted";

const LEVEL: Record<string, string> = { very: "Très pertinent", good: "Pertinent", low: "Peu pertinent", words: "Mots trouvés" };
const VIA: Record<string, string> = { keywords: "mots trouvés", meaning: "proche par le sens", both: "mots trouvés et proche par le sens" };
const box = "min-w-0 break-words rounded-2xl border border-border bg-surface2 p-4 text-sm";
const message = (err: unknown) => (err instanceof ApiError ? err.message : "Échec de la connexion à l'API.");

// Explication locale : calculée sur ce serveur, gratuite, rien ne part vers un service externe.
export function LocalPanel({ fileId, query, onClose }: { fileId: string; query: string; onClose: () => void }) {
  const [data, setData] = useState<LocalExplanation | null>(null);
  const [error, setError] = useState<string | null>(null);
  useEffect(() => {
    let cancelled = false;
    explainLocal(fileId, query).then(
      (d) => !cancelled && setData(d),
      (err) => !cancelled && setError(message(err)),
    );
    return () => {
      cancelled = true;
    };
  }, [fileId, query]);

  return (
    <div className={`${box} flex flex-col gap-3`} role="region" aria-label="Comprendre ce résultat">
      <div className="flex items-start justify-between gap-3">
        <p className="font-bold">Comprendre ce résultat</p>
        <button type="button" onClick={onClose} aria-label="Fermer l'explication" className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full text-muted hover:bg-surface hover:text-text">
          <X size={15} strokeWidth={2} aria-hidden="true" />
        </button>
      </div>
      {error ? (
        <p role="alert" className="text-bad">{error}</p>
      ) : !data ? (
        <p className="flex items-center gap-2 text-muted" role="status">
          <Loader2 size={16} className="animate-spin" aria-hidden="true" />
          Analyse en cours…
        </p>
      ) : (
        <>
          <ul className="flex list-disc flex-col gap-1 pl-5 leading-relaxed">
            {data.reasons.map((r) => (
              <li key={r}>{r}</li>
            ))}
          </ul>
          {data.passages.length > 0 && (
            <div className="flex flex-col gap-2">
              <p className="text-xs font-semibold text-faint">Passages à lire</p>
              {data.passages.map((p, i) => (
                <blockquote key={i} className="rounded-xl border-l-[3px] border-accent bg-surface px-3 py-2 leading-relaxed text-muted">
                  <Highlighted text={p.text} />
                  <footer className="mt-1 text-xs text-faint">
                    {p.page ? `Page ${p.page} · ` : ""}
                    {VIA[p.via]}
                    {p.score !== null ? ` · similarité ${p.score.toFixed(2)}` : ""}
                  </footer>
                </blockquote>
              ))}
            </div>
          )}
          {(data.words.found.length > 0 || data.words.missing.length > 0) && (
            <div className="flex flex-wrap items-center gap-1.5">
              {data.words.found.map((w) => (
                <span key={w} className="inline-flex items-center gap-1 rounded-full bg-ok/15 px-2.5 py-0.5 text-xs font-semibold text-ok">
                  <Check size={12} strokeWidth={2.5} aria-hidden="true" />
                  {w}
                </span>
              ))}
              {data.words.missing.map((w) => (
                <span key={w} className="inline-flex items-center gap-1 rounded-full bg-surface px-2.5 py-0.5 text-xs font-semibold text-muted line-through">
                  {w}
                </span>
              ))}
            </div>
          )}
          <p className="text-[13px] text-muted">
            {[data.level ? LEVEL[data.level] : null, data.info.pages ? `${data.info.pages} page${data.info.pages > 1 ? "s" : ""}` : null, data.info.passageCount > 0 ? `${data.info.passageCount} passage${data.info.passageCount > 1 ? "s lus" : " lu"}` : "texte non lu", data.info.category, data.info.event, data.info.docDate ? formatDate(data.info.docDate) : null, data.info.themes.length > 0 ? data.info.themes.join(", ") : null].filter(Boolean).join(" · ")}
          </p>
          {data.notice && <p className="text-[13px] text-muted">{data.notice}</p>}
          <p className="text-xs text-faint">Calculé sur ce serveur : gratuit, rien n'est envoyé à un service externe.</p>
        </>
      )}
    </div>
  );
}

// Explication par Gemini : toujours précédée de l'encadré qui dit ce qui part et à qui. Rien ne part avant « Envoyer à Gemini ».
export function GeminiPanel({ fileId, query, status, onClose }: { fileId: string; query: string; status: GeminiStatus; onClose: () => void }) {
  const [step, setStep] = useState<"warning" | "sending" | "done" | "error">("warning");
  const [result, setResult] = useState<GeminiExplanation | null>(null);
  const [error, setError] = useState<string | null>(null);

  async function send() {
    setStep("sending");
    setError(null);
    try {
      setResult(await explainGemini(fileId, query));
      setStep("done");
    } catch (err) {
      setError(message(err));
      setStep("error");
    }
  }

  return (
    <div className={`${box} flex flex-col gap-3`} role="region" aria-label="Explication par Gemini">
      <div className="flex items-start justify-between gap-3">
        <p className="flex items-center gap-2 font-bold">
          <Sparkles size={16} strokeWidth={1.75} aria-hidden="true" />
          Explication par Gemini
        </p>
        <button type="button" onClick={onClose} aria-label="Fermer l'explication" className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full text-muted hover:bg-surface hover:text-text">
          <X size={15} strokeWidth={2} aria-hidden="true" />
        </button>
      </div>

      {(step === "warning" || step === "sending") && (
        <>
          <div className="flex items-start gap-2 rounded-xl border border-bad/40 bg-bad/10 px-3 py-2.5 leading-relaxed">
            <TriangleAlert size={17} strokeWidth={1.75} className="mt-0.5 shrink-0 text-bad" aria-hidden="true" />
            <p>
              <strong>Des extraits de ce document vont être envoyés à Google.</strong> Seuls 3 passages au plus, le titre, la catégorie, l'événement et ta recherche partent, jamais le fichier entier.
            </p>
          </div>
          <div className="grid gap-3 sm:grid-cols-2">
            <div>
              <p className="mb-1 text-xs font-semibold text-ok">Avantages</p>
              <ul className="flex list-disc flex-col gap-1 pl-5 leading-relaxed">
                <li>Une explication rédigée, en quelques phrases claires</li>
                <li>Rapide</li>
                <li>Gratuit dans la limite du quota de Google</li>
              </ul>
            </div>
            <div>
              <p className="mb-1 text-xs font-semibold text-bad">Risques</p>
              <ul className="flex list-disc flex-col gap-1 pl-5 leading-relaxed">
                <li>Les extraits quittent ce site et sont traités par Google</li>
                <li>Avec l'offre gratuite, Google peut les utiliser pour améliorer ses produits</li>
                <li>L'IA peut se tromper : vérifie dans le document</li>
                <li>Il faut Internet, et le quota gratuit peut être atteint</li>
              </ul>
            </div>
          </div>
          <p className="text-xs text-faint">Cet envoi sera inscrit dans le journal (ton nom, le document). Modèle : {status.model}.</p>
          <div className="flex flex-wrap gap-2">
            <button type="button" onClick={() => void send()} disabled={step === "sending"} className="inline-flex items-center gap-2 rounded-full bg-text px-4 py-1.5 text-sm font-semibold text-bg disabled:opacity-60">
              {step === "sending" && <Loader2 size={15} className="animate-spin" aria-hidden="true" />}
              {step === "sending" ? "Envoi en cours…" : "Envoyer à Gemini"}
            </button>
            <button type="button" onClick={onClose} disabled={step === "sending"} className="rounded-full border border-border px-4 py-1.5 text-sm font-semibold hover:bg-surface disabled:opacity-60">
              Annuler
            </button>
          </div>
        </>
      )}

      {step === "error" && (
        <>
          <p role="alert" className="text-bad">{error}</p>
          <div className="flex flex-wrap gap-2">
            <button type="button" onClick={() => setStep("warning")} className="rounded-full border border-border px-4 py-1.5 text-sm font-semibold hover:bg-surface">
              Revenir
            </button>
          </div>
        </>
      )}

      {step === "done" && result && (
        <>
          <p className="whitespace-pre-line leading-relaxed">{result.text}</p>
          <p className="flex items-start gap-1.5 text-xs text-faint">
            <ShieldAlert size={14} strokeWidth={1.75} className="mt-px shrink-0" aria-hidden="true" />
            <span>
              Rédigé par l'IA de Google ({result.model}) : elle peut se tromper, vérifie dans le document.
              {result.cached ? " Explication déjà demandée plus tôt : rien n'a été renvoyé à Google." : ""}
            </span>
          </p>
        </>
      )}
    </div>
  );
}
