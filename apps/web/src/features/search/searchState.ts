import { emptyState, type KindParam, type LibraryState } from "../library";
import type { SearchMode, SearchParams } from "./searchApi";

// L'état de la recherche vit dans l'adresse de la page : on peut la mettre en favori, l'envoyer, et « retour » fonctionne.
// Adresse : /recherche?q=…&mode=metadonnees|contenu|intelligente&type=pdf|audio|photo&categorie=…&evenement=…&theme=…&du=…&au=…
export type SearchState = { q: string; mode: SearchMode; kind: KindParam | null; categoryId: string | null; eventId: string | null; themeId: string | null; from: string; to: string };

export const DEFAULT_MODE: SearchMode = "metadata";
export const emptySearch: SearchState = { q: "", mode: DEFAULT_MODE, kind: null, categoryId: null, eventId: null, themeId: null, from: "", to: "" };

const MODE_TO_URL: Record<SearchMode, string> = { metadata: "metadonnees", content: "contenu", smart: "intelligente" };
const URL_TO_MODE: Record<string, SearchMode> = { metadonnees: "metadata", contenu: "content", intelligente: "smart" };
const KIND_TO_API = { pdf: "document", audio: "audio", photo: "image" } as const;
const API_TO_KIND = { document: "pdf", audio: "audio", image: "photo" } as const;

export function readSearch(p: URLSearchParams): SearchState {
  const kind = p.get("type");
  return {
    q: p.get("q") ?? "",
    mode: URL_TO_MODE[p.get("mode") ?? ""] ?? DEFAULT_MODE,
    kind: kind === "pdf" || kind === "audio" || kind === "photo" ? kind : null,
    categoryId: p.get("categorie") || null,
    eventId: p.get("evenement") || null,
    themeId: p.get("theme") || null,
    from: p.get("du") ?? "",
    to: p.get("au") ?? "",
  };
}

export function toUrl(s: SearchState): URLSearchParams {
  const p = new URLSearchParams();
  if (s.q.trim()) p.set("q", s.q.trim());
  if (s.mode !== DEFAULT_MODE) p.set("mode", MODE_TO_URL[s.mode]);
  if (s.kind) p.set("type", s.kind);
  if (s.categoryId) p.set("categorie", s.categoryId);
  if (s.eventId) p.set("evenement", s.eventId);
  if (s.themeId) p.set("theme", s.themeId);
  if (s.from) p.set("du", s.from);
  if (s.to) p.set("au", s.to);
  return p;
}

// Adresse de la page Recherche pour des critères enregistrés.
export const urlForParams = (p: SearchParams): string => {
  const s: SearchState = { q: p.q, mode: p.mode, kind: p.kind ? API_TO_KIND[p.kind] : null, categoryId: p.categoryId ?? null, eventId: p.eventId ?? null, themeId: p.themeId ?? null, from: p.from ?? "", to: p.to ?? "" };
  const query = toUrl(s).toString();
  return `/recherche${query ? `?${query}` : ""}`;
};

export function toParams(s: SearchState): SearchParams {
  return {
    q: s.q.trim(),
    mode: s.mode,
    kind: s.mode === "metadata" && s.kind ? KIND_TO_API[s.kind] : undefined,
    categoryId: s.categoryId ?? undefined,
    eventId: s.eventId ?? undefined,
    themeId: s.themeId ?? undefined,
    from: s.from || undefined,
    to: s.to || undefined,
  };
}

// Les pastilles de filtres de la bibliothèque se réutilisent telles quelles : elles reçoivent un état de bibliothèque.
export const asLibraryState = (s: SearchState): LibraryState => ({ ...emptyState, q: s.q, kind: s.kind, categoryId: s.categoryId, eventId: s.eventId, themeId: s.themeId, from: s.from, to: s.to });

export const filterCount = (s: SearchState) => [s.categoryId, s.eventId, s.themeId, s.from || s.to].filter(Boolean).length;

export const MODES: { value: SearchMode; label: string; short: string; help: string }[] = [
  { value: "metadata", label: "Métadonnées", short: "Métadonnées", help: "Cherche dans les titres, descriptions, dates, événements, thèmes et catégories. C'est le seul mode qui retrouve les audios et les photos." },
  { value: "content", label: "Contenu des documents", short: "Contenu", help: "Cherche les mots exacts à l'intérieur des documents (PDF, Word, Excel…), sans tenir compte des accents. Les audios et les photos ne sont pas inclus dans ce mode." },
  { value: "smart", label: "Intelligente", short: "Intelligente", help: "Écris une phrase simple : la plateforme retrouve le bon document même si les mots ne sont pas les mêmes (recherche par le sens, combinée aux mots exacts)." },
];

export const modeLabel = (m: SearchMode) => MODES.find((x) => x.value === m)!.label;

// Phrase qui décrit une recherche enregistrée : « trésorerie » dans le contenu des documents, 2 filtres.
export function describeParams(p: SearchParams): string {
  const where = p.mode === "metadata" ? "dans les métadonnées" : p.mode === "content" ? "dans le contenu des documents" : "en recherche intelligente";
  const n = [p.categoryId, p.eventId, p.themeId, p.from || p.to].filter(Boolean).length;
  return `« ${p.q} » ${where}${n > 0 ? `, ${n} filtre${n > 1 ? "s" : ""}` : ""}`;
}
