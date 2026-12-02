import { apiGet, apiPost } from "../../core/api";
import type { CatalogEvent, Category, Theme, ThemeSuggestion } from "./types";

const q = encodeURIComponent;

export const listCategories = async () => (await apiGet<{ categories: Category[] }>("/catalog/categories")).categories;

export const searchThemes = async (query: string) => (await apiGet<{ themes: Theme[] }>(`/catalog/themes?q=${q(query)}&limit=8`)).themes;
export const suggestThemes = async (text: string) => (await apiGet<{ suggestions: ThemeSuggestion[] }>(`/catalog/themes/suggest?text=${q(text)}&limit=5`)).suggestions;
export const createTheme = async (name: string) => (await apiPost<{ theme: Theme }>("/catalog/themes", { name })).theme;

export const searchEvents = async (query: string) => (await apiGet<{ events: CatalogEvent[] }>(`/catalog/events?q=${q(query)}&limit=8`)).events;
export const createEvent = async (name: string, eventDate: string | null) => (await apiPost<{ event: CatalogEvent }>("/catalog/events", { name, eventDate })).event;

export const getTheme = async (id: string) => (await apiGet<{ theme: Theme }>(`/catalog/themes/${id}`)).theme;
export const getEvent = async (id: string) => (await apiGet<{ event: CatalogEvent }>(`/catalog/events/${id}`)).event;
