import workerUrl from "pdfjs-dist/build/pdf.worker.min.mjs?url";

// pdf.js (lecture des PDF dans le navigateur) est chargé à la demande : il n'alourdit pas les pages qui n'en ont pas besoin.
export async function loadPdfjs() {
  const pdfjs = await import("pdfjs-dist");
  pdfjs.GlobalWorkerOptions.workerSrc = workerUrl;
  return pdfjs;
}
