import { useState } from "react";
import { Link } from "react-router-dom";
import { HelpCircle, Sparkles } from "lucide-react";
import { fileKinds } from "../../core/ui/fileKinds";
import { formatDate } from "../catalog";
import { fileIcon, fileTypeLabel, filePagePath, toUiKind } from "../files";
import type { GeminiStatus } from "./explainApi";
import { GeminiPanel, LocalPanel } from "./ExplainPanel";
import { Highlighted } from "./Highlighted";
import type { Relevance, SearchItem } from "./searchApi";

const RELEVANCE: Record<Exclude<Relevance, "words">, { label: string; cls: string }> = {
  very: { label: "Très pertinent", cls: "bg-ok/15 text-ok" },
  good: { label: "Pertinent", cls: "bg-accent/15 text-accent-text" },
  low: { label: "Peu pertinent", cls: "bg-surface2 text-muted" },
};

const VIA: Record<SearchItem["via"], string> = {
  metadata: "",
  keywords: "Trouvé dans le contenu du document",
  meaning: "Trouvé par le sens de la phrase",
  both: "Trouvé par les mots et par le sens",
};

const badge = "inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-semibold";

// Un résultat : icône, titre, informations du fichier, pastilles (type, page, pertinence), extrait surlignant les mots trouvés,
// puis d'où vient le résultat et le bouton pour l'ouvrir (à la bonne page pour un PDF).
export function ResultCard({ item, backTo, query, gemini }: { item: SearchItem; backTo: string; query: string; gemini: GeminiStatus | null }) {
  const { file } = item;
  const [panel, setPanel] = useState<"local" | "gemini" | null>(null);
  // Gemini : documents lus (pas les recherches par fiche), réservé aux rôles autorisés ; grisé avec la raison quand ce n'est pas possible.
  const geminiOffer = gemini?.allowed && item.via !== "metadata" && file.kind === "document";
  const geminiWhy = !gemini ? null : file.confidential ? "Document confidentiel : rien n'est envoyé à Google." : !gemini.enabled ? "Désactivé par l'administrateur (Administration > Assistant IA)." : !gemini.keyPresent ? "La clé Gemini n'est pas configurée sur le serveur." : null;
  const kind = toUiKind(file.kind);
  const k = fileKinds[kind];
  const Icon = fileIcon(file);
  const isPdf = file.mimeType === "application/pdf";
  const page = isPdf && item.page ? item.page : null;
  const to = `${filePagePath(file.id)}${page ? `?page=${page}` : ""}`;
  const info = [file.category?.name, file.event?.name, formatDate(file.docDate ?? file.createdAt.slice(0, 10))].filter(Boolean).join(" · ");
  const cta = page ? `Ouvrir à la page ${page}` : kind === "audio" ? "Écouter" : kind === "photo" ? "Voir la photo" : "Ouvrir";
  const from = item.via === "metadata" ? `Trouvé dans : ${item.foundIn.join(", ")}` : VIA[item.via];
  const rel = item.relevance && item.relevance !== "words" ? RELEVANCE[item.relevance] : null;

  return (
    <li className="lift flex gap-3.5 rounded-[20px] border border-border bg-surface p-4 shadow-card sm:gap-4 sm:p-5">
      <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl" style={{ background: k.bg, color: k.fg }}>
        <Icon size={22} strokeWidth={1.75} aria-hidden="true" />
      </span>
      <div className="flex min-w-0 flex-1 flex-col gap-2">
        <div>
          <Link to={to} state={{ back: { to: backTo, label: "Recherche" } }} className="break-words text-[17px] font-bold tracking-tight hover:text-accent-text">
            {file.title}
          </Link>
          <p className="mt-0.5 text-[13px] text-muted">{info}</p>
        </div>
        <div className="flex flex-wrap items-center gap-1.5">
          <span className={`${badge} bg-surface2 text-muted`}>{fileTypeLabel(file)}</span>
          {page && <span className={`${badge} bg-surface2 text-muted`}>Page {page}</span>}
          {rel && <span className={`${badge} ${rel.cls}`}>{rel.label}</span>}
          {item.via !== "metadata" && item.matches > 1 && <span className={`${badge} bg-surface2 text-muted`}>{item.matches} passages</span>}
          {item.score !== null && <span className="text-xs text-faint" title="Ressemblance avec ta phrase, de 0 à 1">similarité {item.score.toFixed(2)}</span>}
        </div>
        {item.snippet && (
          <p className="break-words text-sm leading-relaxed text-muted">
            <Highlighted text={item.snippet} />
          </p>
        )}
        <div className="flex flex-wrap items-center justify-between gap-2 pt-0.5">
          <span className="text-[13px] text-faint">{from}</span>
          <Link to={to} state={{ back: { to: backTo, label: "Recherche" } }} className="rounded-full border-2 border-text px-4 py-1.5 text-sm font-semibold hover:bg-surface2">
            {cta}
          </Link>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <button type="button" aria-expanded={panel === "local"} onClick={() => setPanel(panel === "local" ? null : "local")} className="inline-flex items-center gap-1.5 rounded-full border border-border px-3 py-1 text-[13px] font-semibold text-muted hover:border-muted hover:text-text">
            <HelpCircle size={14} strokeWidth={1.75} aria-hidden="true" />
            Comprendre ce résultat
          </button>
          {geminiOffer && (
            <button type="button" aria-expanded={panel === "gemini"} disabled={geminiWhy !== null} title={geminiWhy ?? undefined} onClick={() => setPanel(panel === "gemini" ? null : "gemini")} className="inline-flex items-center gap-1.5 rounded-full border border-border px-3 py-1 text-[13px] font-semibold text-muted hover:border-muted hover:text-text disabled:cursor-not-allowed disabled:opacity-50 disabled:hover:border-border disabled:hover:text-muted">
              <Sparkles size={14} strokeWidth={1.75} aria-hidden="true" />
              Explication par Gemini
            </button>
          )}
        </div>
        {geminiOffer && geminiWhy && <p className="text-xs text-faint">{geminiWhy}</p>}
        {panel === "local" && <LocalPanel fileId={file.id} query={query} onClose={() => setPanel(null)} />}
        {panel === "gemini" && gemini && <GeminiPanel fileId={file.id} query={query} status={gemini} onClose={() => setPanel(null)} />}
      </div>
    </li>
  );
}
