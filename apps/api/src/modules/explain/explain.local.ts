import { getDb } from "../../core/db";
import { getFilesByIds, type FileRecord } from "../files";
import { metadataFoundIn, plain, queryWords, type Relevance } from "../indexing";
import { bestPassages, showable } from "./explain.passages";
import { ExplainError } from "./explain.shared";

export type LocalExplanation = {
  fileId: string;
  query: string;
  level: Relevance | null;
  score: number | null;
  passages: { page: number | null; via: "keywords" | "meaning" | "both"; score: number | null; text: string }[];
  words: { found: string[]; missing: string[] };
  foundIn: string[]; // où la recherche retrouve des mots dans la fiche (titre, événement, catégorie…)
  reasons: string[];
  info: { pages: number | null; passageCount: number; category: string | null; event: string | null; themes: string[]; docDate: string | null };
  notice: string | null;
};

export async function readFileFor(fileId: string, userId: string): Promise<FileRecord> {
  const [file] = await getFilesByIds([fileId], userId);
  if (!file) throw new ExplainError(404, "Ce fichier n'existe plus.");
  return file;
}

const pct = (n: number) => `${Math.round(n * 100)} %`;
const LEVEL_TEXT: Record<string, string> = { very: "très pertinent", good: "pertinent", low: "peu pertinent" };

// « Comprendre ce résultat » : tout est calculé ici, sur ce serveur. Rien n'est envoyé à un service externe.
export async function explainLocal(fileId: string, q: string, userId: string): Promise<LocalExplanation> {
  const file = await readFileFor(fileId, userId);
  const found = await bestPassages(file.id, q);
  const [stats] = await getDb()`select count(*)::int as n, max(page)::int as pages from chunks where file_id = ${file.id}::uuid`;
  const isPdf = file.mimeType === "application/pdf";
  const foundIn = metadataFoundIn(file, q);

  // Mots de la recherche retrouvés (dans les passages ou dans la fiche) ou absents.
  const haystack = plain([file.title, file.description ?? "", file.category?.name ?? "", file.event?.name ?? "", file.themes.map((t) => t.name).join(" "), ...found.passages.map((p) => p.content)].join(" "));
  const qw = queryWords(q);
  const words = { found: qw.filter((w) => haystack.includes(w)), missing: qw.filter((w) => !haystack.includes(w)) };

  const reasons: string[] = [];
  const top = found.passages[0];
  if (top && found.bestScore !== null && found.level && found.level !== "words") {
    reasons.push(`Le passage le plus proche${isPdf ? ` (page ${top.page})` : ""} ressemble à ta phrase à ${pct(found.bestScore)} : le résultat est ${LEVEL_TEXT[found.level]}.`);
  }
  if (found.passages.some((p) => p.via !== "meaning")) {
    const n = found.passages.filter((p) => p.via !== "meaning").length;
    reasons.push(`Des mots de ta recherche sont écrits dans ${n > 1 ? `${n} passages` : "un passage"} du texte${isPdf && top ? ` (par exemple page ${found.passages.find((p) => p.via !== "meaning")!.page})` : ""}.`);
  }
  if (found.passages.length > 0 && !found.passages.some((p) => p.via !== "meaning")) reasons.push("Aucun mot de ta recherche n'est écrit tel quel : le document est proposé parce que le sens de ses passages est proche de ta phrase.");
  if (foundIn.length > 0) reasons.push(`La fiche du fichier contient aussi des mots de ta recherche : ${foundIn.join(", ")}.`);
  if (words.missing.length > 0 && words.found.length > 0) reasons.push(`Mots de ta recherche absents du document : ${words.missing.join(", ")}.`);
  if (found.passages.length === 0 && foundIn.length === 0) reasons.push("Aucun passage ni élément de la fiche ne ressort clairement pour cette recherche.");
  if (found.passages.length === 0 && foundIn.length > 0 && (stats.n as number) === 0) reasons.push("Ce fichier n'a pas de texte lu : il n'est retrouvé que par sa fiche (titre, événement, catégorie…).");

  return {
    fileId: file.id,
    query: q,
    level: found.level,
    score: found.bestScore,
    passages: found.passages.map((p) => ({ page: isPdf ? p.page : null, via: p.via, score: p.score, text: showable(p.content, q) })),
    words,
    foundIn,
    reasons,
    info: { pages: isPdf ? ((stats.pages as number | null) ?? null) : null, passageCount: stats.n as number, category: file.category?.name ?? null, event: file.event?.name ?? null, themes: file.themes.map((t) => t.name), docDate: file.docDate },
    notice: found.semantic.notice,
  };
}
