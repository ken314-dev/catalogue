import { apiDelete, apiGet, apiPatch, apiPost, apiPut } from "../../core/api";
import type { Role } from "../auth";

export type AdminUser = { id: string; email: string; name: string; role: Role; createdAt: string; disabled: boolean; filesCount: number };
export type AdminCategory = { id: string; name: string; color: string; confidential: boolean; filesCount: number };
export type AdminTheme = { id: string; name: string; uses: number };
export type AdminEvent = { id: string; name: string; eventDate: string | null; uses: number };
export type ActivityEntry = { id: number; createdAt: string; action: string; userName: string | null; fileId: string | null; fileTitle: string | null; detail: Record<string, unknown> | null };
export type MissingThumb = { id: string; title: string; mimeType: string; kind: "document" | "image" };

// Utilisateurs
export const listUsers = async () => (await apiGet<{ users: AdminUser[] }>("/admin/users")).users;
export const createUser = (input: { email: string; name: string; role: Role; password: string }) => apiPost<{ user: AdminUser }>("/admin/users", input);
export const updateUser = (id: string, patch: { name?: string; role?: Role; disabled?: boolean; password?: string }) => apiPatch<{ user: AdminUser }>(`/admin/users/${id}`, patch);

// Catégories
export const listCategories = async () => (await apiGet<{ categories: AdminCategory[] }>("/admin/categories")).categories;
export const createCategory = (input: { name: string; color: string }) => apiPost<{ category: AdminCategory }>("/admin/categories", input);
export const updateCategory = (id: string, patch: { name?: string; color?: string; confidential?: boolean }) => apiPatch<{ category: AdminCategory }>(`/admin/categories/${id}`, patch);
export const deleteCategory = (id: string) => apiDelete<{ ok: true }>(`/admin/categories/${id}`);

// Thèmes
export const listThemes = async () => (await apiGet<{ themes: AdminTheme[] }>("/admin/themes")).themes;
export const renameTheme = (id: string, name: string) => apiPatch<{ theme: AdminTheme }>(`/admin/themes/${id}`, { name });
export const mergeTheme = (id: string, intoId: string) => apiPost<{ theme: AdminTheme }>(`/admin/themes/${id}/merge`, { intoId });
export const deleteTheme = (id: string) => apiDelete<{ ok: true }>(`/admin/themes/${id}`);

// Événements
export const listEvents = async () => (await apiGet<{ events: AdminEvent[] }>("/admin/events")).events;
export const updateEvent = (id: string, patch: { name?: string; eventDate?: string | null }) => apiPatch<{ event: AdminEvent }>(`/admin/events/${id}`, patch);
export const mergeEvent = (id: string, intoId: string) => apiPost<{ event: AdminEvent }>(`/admin/events/${id}/merge`, { intoId });
export const deleteEvent = (id: string) => apiDelete<{ ok: true }>(`/admin/events/${id}`);

// Journal et miniatures
export const getActivity = (before: number | null, onlyActions: boolean) =>
  apiGet<{ entries: ActivityEntry[]; next: number | null }>(`/admin/activity?limit=50${before ? `&before=${before}` : ""}${onlyActions ? "&scope=actions" : ""}`);
export const getMissingThumbnails = () => apiGet<{ total: number; files: MissingThumb[] }>("/admin/thumbnails?limit=1000");

// Indexation du contenu et recherche dans les documents
export type SemanticState = { enabled: boolean; provider: string | null; model: string | null; dimension: number | null; columnDimension: number | null; ready: boolean; problem: string | null; tag: string | null };
export type IndexingStatus = {
  semantic: SemanticState;
  documents: { total: number; done: number; empty: number; unsupported: number; failed: number; pending: number };
  chunks: number;
  embeddedFiles: number;
  toDo: number;
};
export type IndexResult = { fileId: string; status: "done" | "empty" | "unsupported" | "failed" | "ignored" | "missing"; chunks: number; note: string | null; semantic: "done" | "skipped" | "failed"; semanticNote: string | null };
export type ModelCheck = { provider: string; model: string; dimension: number; ms: number; similar: number; different: number; columnOk: boolean; problem: string | null };
export type ContentHit = { fileId: string; title: string; originalName: string; kind: string; mimeType: string; categoryName: string | null; docDate: string | null; createdAt: string; page: number; snippet: string; score: number; matches: number };
export type ContentSearch = { mode: "keywords" | "meaning"; query: string; total: number; hits: ContentHit[] };

export const getIndexing = () => apiGet<IndexingStatus>("/indexing");
export const getIndexingTodo = async (force: boolean) => (await apiGet<{ ids: string[] }>(`/indexing/todo?limit=5000${force ? "&force=1" : ""}`)).ids;
export const indexOne = async (id: string, force: boolean) => (await apiPost<{ result: IndexResult }>(`/indexing/files/${id}${force ? "?force=1" : ""}`, {})).result;
export const checkModel = () => apiPost<ModelCheck>("/indexing/check", {});
export const searchContent = (q: string, mode: "keywords" | "meaning") => apiGet<ContentSearch>(`/search?q=${encodeURIComponent(q)}&mode=${mode}&limit=20`);

// Assistant IA : interrupteur de l'explication par Gemini et chiffres d'usage.
export type AiState = { enabled: boolean; keyPresent: boolean; model: string; sentLast30Days: number; savedExplanations: number; confidentialFiles: number; confidentialCategories: number };
export const getAi = async () => (await apiGet<{ ai: AiState }>("/admin/ai")).ai;
export const setAi = async (enabled: boolean) => (await apiPut<{ ai: AiState }>("/admin/ai", { enabled })).ai;
