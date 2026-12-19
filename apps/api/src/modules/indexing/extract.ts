// Extraction du texte des documents, selon le format. Aucune dépendance lourde : PDF via unpdf, formats Office et OpenDocument via fflate (archives zip + XML).
import { strFromU8, unzipSync } from "fflate";
import { extractText, getDocumentProxy } from "unpdf";

export type PageText = { page: number; text: string };

// Garde-fous : un fichier ne donne pas plus de texte que cela, et une archive ne dépasse pas cette taille décompressée.
export const MAX_TEXT_CHARS = 2_000_000;
const MAX_ENTRY_BYTES = 60 * 1024 * 1024;

// Formats dont on sait lire le texte. Les anciens doc, xls et ppt (binaires) ne sont pas lus.
export const READABLE_EXTENSIONS = new Set(["pdf", "docx", "odt", "rtf", "txt", "md", "csv", "xlsx", "ods", "pptx", "odp"]);

export function extensionOf(fileName: string): string {
  return fileName.split(".").pop()?.toLowerCase() ?? "";
}

const NAMED_ENTITIES: Record<string, string> = { amp: "&", lt: "<", gt: ">", quot: '"', apos: "'", nbsp: " " };
export function decodeEntities(s: string): string {
  return s.replace(/&(#x[0-9a-f]+|#\d+|[a-z]+);/gi, (match, entity: string) => {
    if (entity[0] === "#") {
      const code = entity[1] === "x" || entity[1] === "X" ? parseInt(entity.slice(2), 16) : parseInt(entity.slice(1), 10);
      return Number.isFinite(code) && code > 0 && code <= 0x10ffff ? String.fromCodePoint(code) : "";
    }
    return NAMED_ENTITIES[entity.toLowerCase()] ?? match;
  });
}

function stripTags(xml: string): string {
  return decodeEntities(xml.replace(/<[^>]*>/g, ""));
}

// Ouvre l'archive en ne décompressant que les entrées demandées.
function unzipEntries(bytes: Uint8Array, wanted: (name: string) => boolean): Record<string, string> {
  const files = unzipSync(bytes, { filter: (f) => wanted(f.name) && f.originalSize <= MAX_ENTRY_BYTES });
  const out: Record<string, string> = {};
  for (const [name, data] of Object.entries(files)) out[name] = strFromU8(data);
  return out;
}

function docxText(bytes: Uint8Array): PageText[] {
  const xml = unzipEntries(bytes, (n) => n === "word/document.xml")["word/document.xml"] ?? "";
  let text = "";
  for (const m of xml.matchAll(/<w:t(?:\s[^>]*)?>([^<]*)<\/w:t>|<\/w:p>|<w:br\s*\/>|<w:tab\s*\/>/g)) {
    if (m[1] !== undefined) text += decodeEntities(m[1]);
    else if (m[0] === "</w:p>" || m[0].startsWith("<w:br")) text += "\n";
    else text += "\t";
  }
  return [{ page: 1, text }];
}

function pptxText(bytes: Uint8Array): PageText[] {
  const entries = unzipEntries(bytes, (n) => /^ppt\/slides\/slide\d+\.xml$/.test(n));
  const slides = Object.keys(entries)
    .map((name) => ({ name, n: Number(/slide(\d+)\.xml$/.exec(name)![1]) }))
    .sort((a, b) => a.n - b.n);
  return slides.map((s, i) => {
    let text = "";
    for (const m of entries[s.name].matchAll(/<a:t(?:\s[^>]*)?>([^<]*)<\/a:t>|<\/a:p>/g)) text += m[1] !== undefined ? decodeEntities(m[1]) : "\n";
    return { page: i + 1, text };
  });
}

function odfParagraphs(xml: string): string {
  return stripTags(
    xml
      .replace(/<text:(?:tab|line-break)\s*\/>/g, " ")
      .replace(/<text:s(?:\s[^>]*)?\/>/g, " ")
      .replace(/<\/text:(?:p|h)>/g, "\n")
      .replace(/<\/table:table-cell>/g, " ")
      .replace(/<\/table:table-row>/g, "\n"),
  );
}

function odtText(bytes: Uint8Array): PageText[] {
  const xml = unzipEntries(bytes, (n) => n === "content.xml")["content.xml"] ?? "";
  return [{ page: 1, text: odfParagraphs(xml) }];
}

function odpText(bytes: Uint8Array): PageText[] {
  const xml = unzipEntries(bytes, (n) => n === "content.xml")["content.xml"] ?? "";
  const pages = xml.split(/<draw:page\s/).slice(1);
  return pages.map((p, i) => ({ page: i + 1, text: odfParagraphs(p) }));
}

function odsText(bytes: Uint8Array): PageText[] {
  const xml = unzipEntries(bytes, (n) => n === "content.xml")["content.xml"] ?? "";
  const sheets = xml.split(/<table:table\s/).slice(1);
  return sheets.map((s, i) => {
    const name = /table:name="([^"]*)"/.exec(s)?.[1];
    return { page: i + 1, text: `${name ? decodeEntities(name) + "\n" : ""}${odfParagraphs(s)}` };
  });
}

// Tableur Excel : on lit les textes (libellés, noms, commentaires), pas les nombres.
function xlsxText(bytes: Uint8Array): PageText[] {
  const entries = unzipEntries(bytes, (n) => n === "xl/sharedStrings.xml" || n === "xl/workbook.xml" || /^xl\/worksheets\/sheet\d+\.xml$/.test(n));
  const lines: string[] = [];
  for (const m of (entries["xl/workbook.xml"] ?? "").matchAll(/<sheet\s[^>]*name="([^"]*)"/g)) lines.push(decodeEntities(m[1]));
  for (const si of (entries["xl/sharedStrings.xml"] ?? "").matchAll(/<si>([\s\S]*?)<\/si>/g)) {
    const s = stripTags(si[1].replace(/<rPh[\s\S]*?<\/rPh>/g, "")).trim();
    if (s) lines.push(s);
  }
  for (const [name, xml] of Object.entries(entries)) {
    if (!name.startsWith("xl/worksheets/")) continue;
    for (const is of xml.matchAll(/<is>([\s\S]*?)<\/is>/g)) {
      const s = stripTags(is[1]).trim();
      if (s) lines.push(s);
    }
  }
  return [{ page: 1, text: lines.join("\n") }];
}

function decodeText(bytes: Uint8Array): string {
  try {
    return new TextDecoder("utf-8", { fatal: true }).decode(bytes).replace(/^﻿/, "");
  } catch {
    return new TextDecoder("windows-1252").decode(bytes);
  }
}

// RTF : on garde le texte, on ignore les groupes de mise en forme (polices, couleurs, images...).
const RTF_SKIP = new Set(["fonttbl", "colortbl", "stylesheet", "info", "pict", "object", "header", "footer", "headerl", "headerr", "footerl", "footerr", "themedata", "datastore", "latentstyles", "listtable", "listoverridetable", "rsidtbl", "generator"]);
export function rtfToText(src: string): string {
  const out: string[] = [];
  const stack: boolean[] = [];
  let skip = false;
  let i = 0;
  const control = /\\([a-zA-Z]+)(-?\d+)? ?/y;
  while (i < src.length) {
    const c = src[i];
    if (c === "{") {
      stack.push(skip);
      i++;
      if (src[i] === "\\" && src[i + 1] === "*") skip = true;
      else {
        control.lastIndex = i;
        const m = control.exec(src);
        if (m && RTF_SKIP.has(m[1])) skip = true;
      }
      continue;
    }
    if (c === "}") {
      skip = stack.pop() ?? false;
      i++;
      continue;
    }
    if (c === "\\") {
      const next = src[i + 1];
      if (next === "'") {
        const byte = parseInt(src.slice(i + 2, i + 4), 16);
        if (!skip && Number.isFinite(byte)) out.push(new TextDecoder("windows-1252").decode(Uint8Array.of(byte)));
        i += 4;
        continue;
      }
      if (next === "\\" || next === "{" || next === "}") {
        if (!skip) out.push(next);
        i += 2;
        continue;
      }
      if (next === "~") {
        if (!skip) out.push(" ");
        i += 2;
        continue;
      }
      control.lastIndex = i;
      const m = control.exec(src);
      if (m) {
        const word = m[1];
        i += m[0].length;
        if (!skip) {
          if (word === "par" || word === "line" || word === "sect" || word === "page") out.push("\n");
          else if (word === "tab") out.push("\t");
          else if (word === "u" && m[2] !== undefined) {
            let code = Number(m[2]);
            if (code < 0) code += 65536;
            out.push(String.fromCharCode(code));
          }
        }
        // Après \uN, un caractère de remplacement suit : on l'ignore.
        if (word === "u" && src[i] !== undefined && src[i] !== "\\" && src[i] !== "{" && src[i] !== "}") i++;
        continue;
      }
      i += 2;
      continue;
    }
    if (c !== "\r" && c !== "\n" && !skip) out.push(c);
    i++;
  }
  return out.join("");
}

async function pdfText(bytes: Uint8Array): Promise<PageText[]> {
  const pdf = await getDocumentProxy(new Uint8Array(bytes), { verbosity: 0 });
  try {
    const { text } = await extractText(pdf, { mergePages: false });
    const pages = Array.isArray(text) ? text : [text];
    return pages.map((t, i) => ({ page: i + 1, text: t }));
  } finally {
    await (pdf as unknown as { destroy?: () => Promise<void> }).destroy?.();
  }
}

// Texte du document, page par page (les formats sans pages donnent une page 1; pptx, odp, ods : une page par diapositive ou feuille).
// Renvoie null si le format n'est pas lisible. Lève une erreur si le fichier est abîmé.
export async function extractPages(bytes: Uint8Array, fileName: string): Promise<PageText[] | null> {
  const ext = extensionOf(fileName);
  let pages: PageText[];
  switch (ext) {
    case "pdf": pages = await pdfText(bytes); break;
    case "docx": pages = docxText(bytes); break;
    case "pptx": pages = pptxText(bytes); break;
    case "odt": pages = odtText(bytes); break;
    case "odp": pages = odpText(bytes); break;
    case "ods": pages = odsText(bytes); break;
    case "xlsx": pages = xlsxText(bytes); break;
    case "rtf": pages = [{ page: 1, text: rtfToText(decodeText(bytes)) }]; break;
    case "txt": case "md": case "csv": pages = [{ page: 1, text: decodeText(bytes) }]; break;
    default: return null;
  }
  // Plafond global du texte conservé.
  let left = MAX_TEXT_CHARS;
  const capped: PageText[] = [];
  for (const p of pages) {
    if (left <= 0) break;
    capped.push({ page: p.page, text: p.text.length > left ? p.text.slice(0, left) : p.text });
    left -= p.text.length;
  }
  return capped;
}
