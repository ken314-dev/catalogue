import { apiDelete, apiGet, apiPatch, apiPost } from "../../core/api";
import type { Role } from "../auth";

export type AdminUser = { id: string; email: string; name: string; role: Role; createdAt: string; disabled: boolean; filesCount: number };
export type AdminCategory = { id: string; name: string; color: string; filesCount: number };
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
export const updateCategory = (id: string, patch: { name?: string; color?: string }) => apiPatch<{ category: AdminCategory }>(`/admin/categories/${id}`, patch);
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
