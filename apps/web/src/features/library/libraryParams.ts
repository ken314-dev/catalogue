import type { ApiFileKind, FileFilters, FileSort } from "../files";

// L'état de la bibliothèque (dossier, recherche, filtres, tri) vit dans l'adresse de la page :
// on peut l'enregistrer en favori, l'envoyer à quelqu'un, et le bouton "retour" du navigateur fonctionne.
export type KindParam = "pdf" | "audio" | "photo";
const KIND_TO_API: Record<KindParam, ApiFileKind> = { pdf: "document", audio: "audio", photo: "image" };

export type LibraryState = {
  folder: string | null; // identifiant d'un dossier (avec ses sous-dossiers), "root" : fichiers sans dossier, null : tous les fichiers
  q: string;
  kind: KindParam | null;
  categoryId: string | null;
  eventId: string | null;
  themeId: string | null;
  from: string;
  to: string;
  sort: FileSort;
};

export const DEFAULT_SORT: FileSort = "date";
export const emptyState: LibraryState = { folder: null, q: "", kind: null, categoryId: null, eventId: null, themeId: null, from: "", to: "", sort: DEFAULT_SORT };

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
    sort: sort && SORTS.includes(sort) ? sort : DEFAULT_SORT,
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
  if (s.sort !== DEFAULT_SORT) p.set("tri", s.sort);
  return p;
}

// Y a-t-il une recherche ou un filtre (le dossier choisi et le tri ne comptent pas) ?
export const hasCriteria = (s: LibraryState) => !!(s.q.trim() || s.kind || s.categoryId || s.eventId || s.themeId || s.from || s.to);

// Filtres des pastilles (catégorie, thème, événement, période) actuellement appliqués.
export const pillFilterCount = (s: LibraryState) => [s.categoryId, s.eventId, s.themeId, s.from || s.to].filter(Boolean).length;

export function toApiFilters(s: LibraryState): FileFilters {
  return {
    q: s.q.trim() || undefined,
    kind: s.kind ? KIND_TO_API[s.kind] : undefined,
    categoryId: s.categoryId ?? undefined,
    eventId: s.eventId ?? undefined,
    themeId: s.themeId ?? undefined,
    folder: s.folder ?? undefined,
    from: s.from || undefined,
    to: s.to || undefined,
  };
}
