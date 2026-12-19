import { useEffect, useRef, useState } from "react";
import { ChevronLeft, ChevronRight, Loader2, Maximize2, Minimize2 } from "lucide-react";
import type { PDFDocumentLoadingTask, PDFDocumentProxy } from "pdfjs-dist";
import { ApiError } from "../../core/api";
import { loadPdfjs } from "../../core/pdf";
import { getFileBytes } from "../files";

const MAX_PAGE_WIDTH = 900;

// Lecteur PDF : pdf.js dessine une page à la fois dans un canvas. Les octets viennent de l'API (route authentifiée),
// donc rien à configurer côté stockage. Barre du haut : page précédente / suivante et plein écran (flèches du clavier aussi).
// `loadBytes` : autre façon de récupérer le fichier (page de partage publique, sans compte) ; par défaut, la route authentifiée.
export function PdfViewer({ fileId, title, onPages, onFirstPage, loadBytes, initialPage }: { fileId: string; title: string; onPages: (count: number) => void; onFirstPage?: (canvas: HTMLCanvasElement) => void; loadBytes?: () => Promise<ArrayBuffer>; initialPage?: number }) {
  const [doc, setDoc] = useState<PDFDocumentProxy | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [page, setPage] = useState(1);
  const [width, setWidth] = useState(0);
  const [rendering, setRendering] = useState(true);
  const [fullscreen, setFullscreen] = useState(false);
  const box = useRef<HTMLDivElement>(null);
  const stage = useRef<HTMLDivElement>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  const onPagesRef = useRef(onPages);
  onPagesRef.current = onPages;
  const onFirstPageRef = useRef(onFirstPage);
  onFirstPageRef.current = onFirstPage;
  const initialPageRef = useRef(initialPage);
  initialPageRef.current = initialPage;
  const loadBytesRef = useRef(loadBytes);
  loadBytesRef.current = loadBytes;
  const pages = doc?.numPages ?? 0;

  // Chargement du document.
  useEffect(() => {
    let cancelled = false;
    let task: PDFDocumentLoadingTask | null = null;
    setDoc(null);
    setError(null);
    setPage(1);
    (async () => {
      try {
        const [pdfjs, bytes] = await Promise.all([loadPdfjs(), (loadBytesRef.current ? loadBytesRef.current() : getFileBytes(fileId))]);
        task = pdfjs.getDocument({ data: new Uint8Array(bytes) });
        const loaded = await task.promise;
        if (cancelled) return void task.destroy();
        // Ouverture à une page précise (résultat de recherche) ; hors du document, on reste sur la première.
        const wanted = Math.floor(initialPageRef.current ?? 1);
        setPage(wanted >= 1 && wanted <= loaded.numPages ? wanted : 1);
        setDoc(loaded);
        onPagesRef.current(loaded.numPages);
      } catch (err) {
        if (!cancelled) setError(err instanceof ApiError ? err.message : "Ce PDF ne peut pas être affiché. Télécharge-le pour l'ouvrir.");
      }
    })();
    return () => {
      cancelled = true;
      void task?.destroy();
    };
  }, [fileId]);

  // Largeur disponible : la page s'adapte à la fenêtre (et au plein écran).
  useEffect(() => {
    const el = stage.current;
    if (!el) return;
    const measure = () => setWidth(Math.floor(el.clientWidth));
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(el);
    return () => observer.disconnect();
  }, []);

  useEffect(() => {
    const onChange = () => setFullscreen(document.fullscreenElement === box.current);
    document.addEventListener("fullscreenchange", onChange);
    return () => document.removeEventListener("fullscreenchange", onChange);
  }, []);

  // Dessin de la page courante.
  useEffect(() => {
    if (!doc || !canvas.current || width < 50) return;
    let cancelled = false;
    let task: { cancel: () => void; promise: Promise<unknown> } | null = null;
    setRendering(true);
    (async () => {
      try {
        const p = await doc.getPage(page);
        const target = Math.min(width, MAX_PAGE_WIDTH);
        const ratio = window.devicePixelRatio || 1;
        const css = p.getViewport({ scale: target / p.getViewport({ scale: 1 }).width });
        const view = p.getViewport({ scale: css.scale * ratio });
        const el = canvas.current;
        if (!el || cancelled) return;
        el.width = Math.floor(view.width);
        el.height = Math.floor(view.height);
        el.style.width = `${Math.floor(css.width)}px`;
        el.style.height = `${Math.floor(css.height)}px`;
        task = p.render({ canvas: el, viewport: view });
        await task.promise;
        if (!cancelled) {
          setRendering(false);
          if (page === 1) onFirstPageRef.current?.(el);
        }
      } catch {
        // dessin interrompu par un changement de page ou de taille : le suivant prend le relais
      }
    })();
    return () => {
      cancelled = true;
      task?.cancel();
    };
  }, [doc, page, width]);

  const go = (n: number) => setPage((p) => Math.min(Math.max(p + n, 1), Math.max(pages, 1)));
  const toggleFullscreen = () => (document.fullscreenElement ? void document.exitFullscreen() : void box.current?.requestFullscreen?.());
  const arrow = "flex h-8 w-8 items-center justify-center rounded-lg border border-border bg-surface text-text transition-colors hover:border-muted disabled:opacity-40";

  return (
    <div
      ref={box}
      tabIndex={0}
      onKeyDown={(e) => {
        if (e.key === "ArrowLeft" || e.key === "PageUp") (e.preventDefault(), go(-1));
        if (e.key === "ArrowRight" || e.key === "PageDown") (e.preventDefault(), go(1));
      }}
      aria-label={`Lecteur PDF : ${title}`}
      className={`flex flex-col overflow-hidden border border-border bg-surface shadow-card outline-none focus-visible:border-accent ${fullscreen ? "h-dvh rounded-none" : "rounded-[22px]"}`}
    >
      <div className="flex flex-wrap items-center justify-between gap-2.5 border-b border-border bg-surface2 px-4 py-3">
        <div className="flex items-center gap-2.5 text-sm text-muted">
          <button type="button" onClick={() => go(-1)} disabled={!doc || page <= 1} aria-label="Page précédente" className={arrow}>
            <ChevronLeft size={14} strokeWidth={2} aria-hidden="true" />
          </button>
          <span aria-live="polite">
            Page <b className="text-text">{page}</b> / {pages || "…"}
          </span>
          <button type="button" onClick={() => go(1)} disabled={!doc || page >= pages} aria-label="Page suivante" className={arrow}>
            <ChevronRight size={14} strokeWidth={2} aria-hidden="true" />
          </button>
        </div>
        <button type="button" onClick={toggleFullscreen} className="flex items-center gap-2 rounded-[10px] border border-border px-3.5 py-[7px] text-[13px] font-semibold text-text transition-colors hover:bg-surface">
          {fullscreen ? <Minimize2 size={14} strokeWidth={2} aria-hidden="true" /> : <Maximize2 size={14} strokeWidth={2} aria-hidden="true" />}
          {fullscreen ? "Quitter le plein écran" : "Plein écran"}
        </button>
      </div>
      <div ref={stage} className={`relative flex justify-center overflow-auto bg-surface2 px-4 py-7 ${fullscreen ? "min-h-0 flex-1" : "min-h-[320px]"}`}>
        {error ? (
          <p role="alert" className="self-center text-center text-sm text-bad">
            {error}
          </p>
        ) : (
          <>
            <canvas ref={canvas} className={`h-fit max-w-full rounded-md bg-white shadow-[0_12px_40px_rgba(0,0,0,0.25)] transition-opacity ${rendering ? "opacity-60" : ""}`} aria-label={`Page ${page} de ${title}`} role="img" />
            {(!doc || rendering) && (
              <span className="pointer-events-none absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 text-muted" role="status" aria-label="Chargement">
                <Loader2 size={26} className="animate-spin" aria-hidden="true" />
              </span>
            )}
          </>
        )}
      </div>
    </div>
  );
}
