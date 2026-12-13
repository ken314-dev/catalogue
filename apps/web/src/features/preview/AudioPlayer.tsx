import { useEffect, useMemo, useRef, useState } from "react";
import { Headphones, Pause, Play, Rewind, FastForward } from "lucide-react";
import { ApiError } from "../../core/api";
import { getFileUrl } from "../files";

const BARS = 48;
const SPEEDS = [1, 1.25, 1.5, 2, 0.75];

// Onde décorative : toujours la même pour un fichier donné (le navigateur ne lit pas la vraie forme d'onde).
function wave(seed: string): number[] {
  let h = [...seed].reduce((s, c) => (Math.imul(s, 31) + c.charCodeAt(0)) | 0, 7);
  const rand = () => ((h = (Math.imul(h ^ (h >>> 15), 1 | h) + 0x6d2b79f5) | 0), ((h ^ (h >>> 7)) >>> 0) / 4294967296);
  return Array.from({ length: BARS }, (_, i) => Math.round(16 + (Math.sin(i / 5) * 0.5 + 0.5) * 28 + rand() * 40));
}

function clock(s: number): string {
  if (!Number.isFinite(s) || s < 0) return "0:00";
  const m = Math.floor(s / 60);
  return `${m}:${String(Math.floor(s % 60)).padStart(2, "0")}`;
}

// Lecteur audio : lecture / pause, ±10 secondes, vitesse, et clic sur l'onde pour se placer dans l'enregistrement.
// `source` : adresse directe du son (page de partage publique) ; par défaut, un lien signé demandé à l'API.
export function AudioPlayer({ fileId, title, subtitle, source }: { fileId: string; title: string; subtitle: string; source?: string }) {
  const audio = useRef<HTMLAudioElement>(null);
  const [src, setSrc] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [playing, setPlaying] = useState(false);
  const [time, setTime] = useState(0);
  const [duration, setDuration] = useState(0);
  const [speed, setSpeed] = useState(1);
  const heights = useMemo(() => wave(fileId), [fileId]);

  useEffect(() => {
    if (source) return setSrc(source);
    let cancelled = false;
    getFileUrl(fileId).then(
      (r) => !cancelled && setSrc(r.url),
      (err) => !cancelled && setError(err instanceof ApiError ? err.message : "Impossible de charger l'enregistrement."),
    );
    return () => {
      cancelled = true;
    };
  }, [fileId, source]);

  const seek = (t: number) => {
    const el = audio.current;
    if (el && duration) el.currentTime = Math.min(Math.max(t, 0), duration);
  };
  const toggle = () => {
    const el = audio.current;
    if (!el) return;
    if (el.paused) el.play().catch(() => setError("La lecture a été bloquée par le navigateur."));
    else el.pause();
  };
  const cycleSpeed = () => {
    const next = SPEEDS[(SPEEDS.indexOf(speed) + 1) % SPEEDS.length];
    setSpeed(next);
    if (audio.current) audio.current.playbackRate = next;
  };
  const ratio = duration ? time / duration : 0;
  const round = "flex h-11 w-11 items-center justify-center rounded-full border border-border bg-surface2 text-text transition-colors hover:border-muted disabled:opacity-40";

  return (
    <div className="flex flex-col gap-6 rounded-[22px] border border-border bg-surface p-5 shadow-card sm:p-7">
      <div className="flex items-center gap-4">
        <span className="flex h-16 w-16 shrink-0 items-center justify-center rounded-full" style={{ background: "var(--c2-bg)", color: "var(--c2-fg)" }}>
          <Headphones size={28} strokeWidth={1.75} aria-hidden="true" />
        </span>
        <div className="min-w-0">
          <p className="text-lg font-bold tracking-tight">Lecture audio</p>
          <p className="mt-0.5 truncate text-sm text-muted">{subtitle || title}</p>
        </div>
      </div>

      {src && (
        <audio
          ref={audio}
          src={src}
          preload="metadata"
          onPlay={() => setPlaying(true)}
          onPause={() => setPlaying(false)}
          onEnded={() => setPlaying(false)}
          onTimeUpdate={(e) => setTime(e.currentTarget.currentTime)}
          onLoadedMetadata={(e) => setDuration(Number.isFinite(e.currentTarget.duration) ? e.currentTarget.duration : 0)}
          onDurationChange={(e) => setDuration(Number.isFinite(e.currentTarget.duration) ? e.currentTarget.duration : 0)}
          onError={() => setError("Ce fichier audio ne peut pas être lu par le navigateur. Télécharge-le pour l'écouter.")}
        />
      )}

      <div
        role="slider"
        tabIndex={0}
        aria-label="Position dans l'enregistrement"
        aria-valuemin={0}
        aria-valuemax={Math.round(duration)}
        aria-valuenow={Math.round(time)}
        aria-valuetext={`${clock(time)} sur ${clock(duration)}`}
        onClick={(e) => {
          const r = e.currentTarget.getBoundingClientRect();
          seek(((e.clientX - r.left) / r.width) * duration);
        }}
        onKeyDown={(e) => {
          if (e.key === "ArrowLeft") (e.preventDefault(), seek(time - 5));
          if (e.key === "ArrowRight") (e.preventDefault(), seek(time + 5));
        }}
        className="flex h-24 cursor-pointer items-center gap-[3px] rounded-lg outline-none focus-visible:ring-2 focus-visible:ring-accent/60"
      >
        {heights.map((h, i) => (
          <span key={i} className="min-w-[2px] flex-1 rounded-[3px] transition-colors" style={{ height: h, background: i / BARS < ratio ? "var(--c2)" : "var(--border)" }} />
        ))}
      </div>
      <div className="-mt-3 flex justify-between text-[13px] text-muted">
        <span>{clock(time)}</span>
        <span>{clock(duration)}</span>
      </div>

      {error && (
        <p role="alert" className="text-center text-sm text-bad">
          {error}
        </p>
      )}

      <div className="flex flex-wrap items-center justify-center gap-[18px]">
        <button type="button" onClick={() => seek(time - 10)} disabled={!src} aria-label="Reculer de 10 secondes" className={round}>
          <Rewind size={18} strokeWidth={2} aria-hidden="true" />
        </button>
        <button type="button" onClick={toggle} disabled={!src} aria-label={playing ? "Pause" : "Lecture"} className="flex h-16 w-16 items-center justify-center rounded-full border-2 border-text text-text transition-transform hover:scale-105 active:scale-95 disabled:opacity-40">
          {playing ? <Pause size={24} fill="currentColor" aria-hidden="true" /> : <Play size={24} fill="currentColor" aria-hidden="true" className="translate-x-0.5" />}
        </button>
        <button type="button" onClick={() => seek(time + 10)} disabled={!src} aria-label="Avancer de 10 secondes" className={round}>
          <FastForward size={18} strokeWidth={2} aria-hidden="true" />
        </button>
        <button type="button" onClick={cycleSpeed} className="rounded-full border border-border px-4 py-[9px] text-sm font-semibold text-text transition-colors hover:bg-surface2">
          Vitesse {String(speed).replace(".", ",")}×
        </button>
      </div>
    </div>
  );
}
