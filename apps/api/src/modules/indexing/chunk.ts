// Découpage du texte en passages d'environ 900 caractères (avec un léger recouvrement), en gardant le numéro de page.
import type { PageText } from "./extract";

export type Chunk = { page: number; position: number; content: string };

export const CHUNK_SIZE = 900;
export const CHUNK_OVERLAP = 120;
export const MAX_CHUNKS_PER_FILE = 4000;

export function normalizeText(text: string): string {
  return text
    .replace(/\u0000/g, "")
    .replace(/[ \t \f\v]+/g, " ")
    .replace(/ ?\r?\n ?/g, "\n")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}

// Cherche une bonne coupure (fin de paragraphe, de phrase, sinon espace) dans la fin de la fenêtre.
function cutPoint(text: string, start: number, end: number): number {
  if (end >= text.length) return text.length;
  const floor = start + Math.floor(CHUNK_SIZE * 0.6);
  for (const sep of ["\n\n", "\n", ". ", "; ", ", ", " "]) {
    const at = text.lastIndexOf(sep, end);
    if (at >= floor) return at + sep.length;
  }
  return end;
}

export function chunkPages(pages: PageText[]): Chunk[] {
  const chunks: Chunk[] = [];
  let position = 0;
  for (const p of pages) {
    const text = normalizeText(p.text);
    if (text.length === 0) continue;
    let start = 0;
    while (start < text.length) {
      const end = cutPoint(text, start, start + CHUNK_SIZE);
      const content = text.slice(start, end).trim();
      if (content.length >= 3) {
        chunks.push({ page: p.page, position: position++, content });
        if (chunks.length >= MAX_CHUNKS_PER_FILE) return chunks;
      }
      if (end >= text.length) break;
      // Recouvrement : on recule un peu, sans jamais faire du surplace.
      let next = Math.max(end - CHUNK_OVERLAP, start + 1);
      const space = text.indexOf(" ", next);
      if (space !== -1 && space < end) next = space + 1;
      start = next;
    }
  }
  return chunks;
}
