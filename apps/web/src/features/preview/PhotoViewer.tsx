import { useEffect, useRef, useState } from "react";
import { ChevronLeft, ChevronRight, ImageOff, Loader2, Maximize2, Minimize2 } from "lucide-react";
import { ApiError } from "../../core/api";
import { getFileUrl } from "../files";

export type PhotoNeighbours = { index: number; total: number; onPrev: (() => void) | null; onNext: (() => void) | null };

// Visionneuse de photo : précédente / suivante parmi les photos du même dossier, double clic pour zoomer, balayage tactile, plein écran.
// `source` : adresse directe de l'image (page de partage publique) ; par défaut, un lien signé demandé à l'API.
export function PhotoViewer({ fileId, title, nav, source }: { fileId: string; title: string; nav: PhotoNeighbours; source?: string }) {
  const box = useRef<HTMLDivElement>(null);
  const swipe = useRef<{ x: number; y: number } | null>(null);
  const [src, setSrc] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [zoom, setZoom] = useState<{ x: number; y: number } | null>(null);
  const [fullscreen, setFullscreen] = useState(false);
  const [loaded, setLoaded] = useState(false);

  useEffect(() => {
    let cancelled = false;
    setSrc(null);
    setError(null);
    setLoaded(false);
    setZoom(null);
    if (source) {
      setSrc(source);
      return;
    }
    getFileUrl(fileId).then(
      (r) => !cancelled && setSrc(r.url),
      (err) => !cancelled && setError(err instanceof ApiError ? err.message : "Impossible de charger la photo."),
    );
    return () => {
      cancelled = true;
    };
  }, [fileId, source]);

  useEffect(() => {
    const onChange = () => setFullscreen(document.fullscreenElement === box.current);
    document.addEventListener("fullscreenchange", onChange);
    return () => document.removeEventListener("fullscreenchange", onChange);
  }, []);

  const toggleFullscreen = () => (document.fullscreenElement ? void document.exitFullscreen() : void box.current?.requestFullscreen?.());
  const arrow = "absolute top-1/2 flex h-11 w-11 -translate-y-1/2 items-center justify-center rounded-full border border-white/40 bg-black/45 text-white transition-colors hover:bg-black/65";

  return (
    <div
      ref={box}
      tabIndex={0}
      aria-label={`Visionneuse : ${title}`}
      onKeyDown={(e) => {
        if (e.key === "ArrowLeft" && nav.onPrev) nav.onPrev();
        if (e.key === "ArrowRight" && nav.onNext) nav.onNext();
        if (e.key === "Escape") setZoom(null);
      }}
      className={`flex flex-col overflow-hidden border border-border bg-surface shadow-card outline-none focus-visible:border-accent ${fullscreen ? "h-dvh rounded-none" : "rounded-[22px]"}`}
    >
      <div
        className={`relative flex items-center justify-center overflow-hidden bg-surface2 ${fullscreen ? "min-h-0 flex-1" : "h-[320px] sm:h-[420px]"}`}
        style={{ touchAction: "pan-y" }}
        onPointerDown={(e) => (swipe.current = { x: e.clientX, y: e.clientY })}
        onPointerUp={(e) => {
          const start = swipe.current;
          swipe.current = null;
          if (!start || zoom) return;
          const dx = e.clientX - start.x;
          if (Math.abs(dx) > 60 && Math.abs(dx) > Math.abs(e.clientY - start.y) * 1.5) (dx > 0 ? nav.onPrev : nav.onNext)?.();
        }}
      >
        {error ? (
          <div role="alert" className="flex flex-col items-center gap-2 px-6 text-center text-sm text-bad">
            <ImageOff size={32} strokeWidth={1.5} aria-hidden="true" />
            {error}
          </div>
        ) : (
          <>
            {src && (
              <img
                src={src}
                alt={title}
                draggable={false}
                onLoad={() => setLoaded(true)}
                onError={() => setError("Cette image ne peut pas être affichée. Télécharge-la pour l'ouvrir.")}
                onDoubleClick={(e) => {
                  if (zoom) return setZoom(null);
                  const r = e.currentTarget.getBoundingClientRect();
                  setZoom({ x: ((e.clientX - r.left) / r.width) * 100, y: ((e.clientY - r.top) / r.height) * 100 });
                }}
                className={`h-full w-full select-none object-contain transition-transform duration-200 motion-reduce:transition-none ${zoom ? "cursor-zoom-out" : "cursor-zoom-in"}`}
                style={zoom ? { transform: "scale(2.4)", transformOrigin: `${zoom.x}% ${zoom.y}%` } : undefined}
              />
            )}
            {!loaded && (
              <span className="pointer-events-none absolute text-muted" role="status" aria-label="Chargement">
                <Loader2 size={26} className="animate-spin" aria-hidden="true" />
              </span>
            )}
          </>
        )}
        {nav.onPrev && (
          <button type="button" onClick={nav.onPrev} aria-label="Photo précédente" className={`${arrow} left-4`}>
            <ChevronLeft size={18} strokeWidth={2} aria-hidden="true" />
          </button>
        )}
        {nav.onNext && (
          <button type="button" onClick={nav.onNext} aria-label="Photo suivante" className={`${arrow} right-4`}>
            <ChevronRight size={18} strokeWidth={2} aria-hidden="true" />
          </button>
        )}
        {nav.total > 1 && (
          <span className="absolute bottom-3.5 left-1/2 -translate-x-1/2 rounded-full bg-black/55 px-3 py-[5px] text-[13px] font-semibold text-white">
            {nav.index + 1} / {nav.total}
          </span>
        )}
      </div>
      <div className="flex flex-wrap items-center justify-between gap-2.5 px-[18px] py-3.5 text-[13px] text-muted">
        <span>Double clic pour zoomer, balayage tactile sur téléphone</span>
        <button type="button" onClick={toggleFullscreen} className="flex items-center gap-2 rounded-[10px] border border-border px-3.5 py-[7px] text-[13px] font-semibold text-text transition-colors hover:bg-surface2">
          {fullscreen ? <Minimize2 size={14} strokeWidth={2} aria-hidden="true" /> : <Maximize2 size={14} strokeWidth={2} aria-hidden="true" />}
          {fullscreen ? "Quitter le plein écran" : "Plein écran"}
        </button>
      </div>
    </div>
  );
}
