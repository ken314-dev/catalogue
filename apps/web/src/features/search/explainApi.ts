import { apiGet, apiPost } from "../../core/api";
import type { Relevance } from "./searchApi";

export type GeminiStatus = { allowed: boolean; enabled: boolean; keyPresent: boolean; model: string };
export const getExplainStatus = async () => (await apiGet<{ gemini: GeminiStatus }>("/explain/status")).gemini;

export type LocalExplanation = {
  fileId: string;
  query: string;
  level: Relevance | null;
  score: number | null;
  passages: { page: number | null; via: "keywords" | "meaning" | "both"; score: number | null; text: string }[];
  words: { found: string[]; missing: string[] };
  foundIn: string[];
  reasons: string[];
  info: { pages: number | null; passageCount: number; category: string | null; event: string | null; themes: string[]; docDate: string | null };
  notice: string | null;
};
export const explainLocal = async (fileId: string, q: string) => (await apiPost<{ explanation: LocalExplanation }>("/explain/local", { fileId, q })).explanation;

export type GeminiExplanation = { fileId: string; query: string; text: string; model: string; cached: boolean; createdAt: string };
export const explainGemini = async (fileId: string, q: string) => (await apiPost<{ explanation: GeminiExplanation }>("/explain/gemini", { fileId, q })).explanation;
