import { expect, test } from "bun:test";
import { contentMatches, detectKind, isViewableInBrowser } from "../src/modules/files/files.rules";

// Ces tests n'ont besoin ni de base ni de stockage.
const bytes = (...parts: (number | string)[]) => new Uint8Array(parts.flatMap((p) => (typeof p === "number" ? [p] : [...new TextEncoder().encode(p)])));
const zip = (marker: string) => bytes(0x50, 0x4b, 0x03, 0x04, "x", 0, marker);

test("le type d'un document vient de son extension", () => {
  expect(detectKind("budget.xlsx", "")?.mime).toBe("application/vnd.openxmlformats-officedocument.spreadsheetml.sheet");
  expect(detectKind("liste.CSV", "application/vnd.ms-excel")).toEqual({ kind: "document", mime: "text/csv" });
  expect(detectKind("ancien.doc", "")?.mime).toBe("application/msword");
  expect(detectKind("photo.png", "image/png")?.kind).toBe("image");
  expect(detectKind("chant.mp3", "audio/mpeg")?.kind).toBe("audio");
  expect(detectKind("programme.exe", "application/octet-stream")).toBeNull();
  expect(detectKind("macro.xlsm", "")).toBeNull();
  expect(detectKind("dessin.svg", "image/svg+xml")).toBeNull();
});

test("le contenu doit correspondre au format", () => {
  const xlsx = "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet";
  expect(contentMatches("document", xlsx, zip("xl/workbook.xml"))).toBe(true);
  expect(contentMatches("document", xlsx, zip("word/document.xml"))).toBe(false);
  expect(contentMatches("document", xlsx, zip("xl/workbook.xml\0xl/vbaProject.bin"))).toBe(false);
  expect(contentMatches("document", "application/vnd.oasis.opendocument.text", zip("application/vnd.oasis.opendocument.text"))).toBe(true);
  expect(contentMatches("document", "application/vnd.ms-excel", bytes(0xd0, 0xcf, 0x11, 0xe0, 0xa1, 0xb1, 0x1a, 0xe1, 0))).toBe(true);
  expect(contentMatches("document", "application/msword", bytes("texte"))).toBe(false);
  expect(contentMatches("document", "application/rtf", bytes("{\\rtf1 bonjour}"))).toBe(true);
  expect(contentMatches("document", "text/plain", bytes("Bonjour é"))).toBe(true);
  expect(contentMatches("document", "text/csv", bytes("a;b\n1;2"))).toBe(true);
  expect(contentMatches("document", "text/plain", bytes(0x4d, 0x5a, 0, 0))).toBe(false);
  expect(contentMatches("document", "application/pdf", bytes("%PDF-1.4"))).toBe(true);
  expect(contentMatches("document", "application/pdf", bytes("texte"))).toBe(false);
});

test("seuls PDF, images et audios s'affichent dans le navigateur", () => {
  expect(isViewableInBrowser("application/pdf")).toBe(true);
  expect(isViewableInBrowser("image/png")).toBe(true);
  expect(isViewableInBrowser("text/plain")).toBe(false);
  expect(isViewableInBrowser("application/vnd.ms-excel")).toBe(false);
});
