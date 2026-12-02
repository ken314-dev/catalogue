import type { ApiFileKind, FileFilters, FileSort } from "../files";

// L'état de la bibliothèque (dossier ouvert, filtres, tri) vit dans l'adresse de la page :
// on peut l'enregistrer en favori, l'envoyer à quelqu'un, et le bouton "retour" du navigateur fonctionne.
export type KindParam = "pdf" | "audio" | "photo";
const KIND_TO_API: Record<KindParam, ApiFileKind> = { pdf: "document", audio: "audio", photo: "image" };

export type LibraryState = {
  folder: string | null;
  q: string;
  kind: KindParam | null;
  categoryId: string | null;
  eventId: string | null;
  themeId: string | null;
  from: string;
  to: string;
  sort: FileSort;
};

export const emptyState: LibraryState = { folder: null, q: "", kind: null, categoryId: null, eventId: null, themeId: null, from: "", to: "", sort: "recent" };

const SORTS: FileSort[] = ["recent", "title", "date"];

export function readState(p: URLSearchParams): LibraryState {
  const kind = p.get("type");
  const sort = p.get("tri") as FileSort | null;
  return {
    folder: p.get("dossier") || null,
    q: p.get("q") ?? "",
    kind: kind === "pdf" || kind === "audio" || kind === "photo" ? kind : null,
    categoryId: p.get("categorie") || null,
    eventId: p.get("evenement") || null,
    themeId: p.get("theme") || null,
    from: p.get("du") ?? "",
    to: p.get("au") ?? "",
    sort: sort && SORTS.includes(sort) ? sort : "recent",
  };
}

export function toSearchParams(s: LibraryState): URLSearchParams {
  const p = new URLSearchParams();
  if (s.folder) p.set("dossier", s.folder);
  if (s.q.trim()) p.set("q", s.q);
  if (s.kind) p.set("type", s.kind);
  if (s.categoryId) p.set("categorie", s.categoryId);
  if (s.eventId) p.set("evenement", s.eventId);
  if (s.themeId) p.set("theme", s.themeId);
  if (s.from) p.set("du", s.from);
  if (s.to) p.set("au", s.to);
  if (s.sort !== "recent") p.set("tri", s.sort);
  return p;
}

// Filtres du panneau (hors recherche par nom et tri).
export const panelFilterCount = (s: LibraryState) => [s.kind, s.categoryId, s.eventId, s.themeId, s.from, s.to].filter(Boolean).length;

// "Filtrer" = chercher dans toute la bibliothèque. Sans filtre, on parcourt le dossier ouvert.
export const isFiltering = (s: LibraryState) => !!s.q.trim() || panelFilterCount(s) > 0;

export function toApiFilters(s: LibraryState): FileFilters {
  if (!isFiltering(s)) return { folder: s.folder ?? "root" };
  return {
    q: s.q.trim() || undefined,
    kind: s.kind ? KIND_TO_API[s.kind] : undefined,
    categoryId: s.categoryId ?? undefined,
    eventId: s.eventId ?? undefined,
    themeId: s.themeId ?? undefined,
    from: s.from || undefined,
    to: s.to || undefined,
  };
}
