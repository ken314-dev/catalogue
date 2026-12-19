import { apiDelete, apiGet, apiPost } from "../../core/api";
import type { FileRecord, KindCounts } from "../files";

export type SearchMode = "metadata" | "content" | "smart";
export type Relevance = "very" | "good" | "low" | "words";

export type SearchItem = {
  file: FileRecord;
  page: number | null;
  snippet: string | null; // mots trouvés entre deux repères privés (voir Highlighted)
  relevance: Relevance | null;
  score: number | null;
  matches: number;
  via: "metadata" | "keywords" | "meaning" | "both";
  foundIn: string[];
};

export type SearchResponse = { mode: SearchMode; query: string; total: number; items: SearchItem[]; counts: KindCounts; notice: string | null };

// Critères d'une recherche (les mêmes que dans l'API et dans les recherches enregistrées).
export type SearchParams = { q: string; mode: SearchMode; kind?: "document" | "audio" | "image"; categoryId?: string; eventId?: string; themeId?: string; from?: string; to?: string };

export function runSearch(p: SearchParams, limit: number, offset: number): Promise<SearchResponse> {
  const query = new URLSearchParams({ q: p.q, mode: p.mode, limit: String(limit), offset: String(offset) });
  for (const key of ["kind", "categoryId", "eventId", "themeId", "from", "to"] as const) if (p[key]) query.set(key, p[key]!);
  return apiGet<SearchResponse>(`/search?${query}`);
}

export type SavedSearch = { id: string; name: string; params: SearchParams; createdAt: string };
export const listSavedSearches = async () => (await apiGet<{ searches: SavedSearch[] }>("/saved-searches")).searches;
export const createSavedSearch = async (name: string, params: SearchParams) => (await apiPost<{ search: SavedSearch }>("/saved-searches", { name, params })).search;
export const deleteSavedSearch = (id: string) => apiDelete<{ ok: true }>(`/saved-searches/${id}`);
