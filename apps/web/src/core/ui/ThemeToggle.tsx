import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { Check, Palette } from "lucide-react";
import { motion } from "motion/react";
import { useTheme } from "../theme/ThemeProvider";
import { THEMES } from "../theme/themes";

const WIDTH = 288;

// Bouton rond de l'en-tête et de la page de connexion : ouvre le choix du thème de couleur et le réglage des animations.
export function ThemeToggle() {
  const { theme, setTheme, motion: motionPref, setMotion } = useTheme();
  const [open, setOpen] = useState(false);
  const button = useRef<HTMLButtonElement>(null);
  const panel = useRef<HTMLDivElement>(null);
  const [pos, setPos] = useState({ left: 8, top: 56 });

  useLayoutEffect(() => {
    if (!open || !button.current) return;
    const r = button.current.getBoundingClientRect();
    setPos({ left: Math.max(8, Math.min(r.right - WIDTH, window.innerWidth - WIDTH - 8)), top: r.bottom + 8 });
  }, [open]);

  useEffect(() => {
    if (!open) return;
    const close = () => setOpen(false);
    const down = (e: MouseEvent) => {
      const t = e.target as Node;
      if (!panel.current?.contains(t) && !button.current?.contains(t)) close();
    };
    const key = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        close();
        button.current?.focus();
      }
    };
    document.addEventListener("mousedown", down);
    document.addEventListener("keydown", key);
    window.addEventListener("resize", close);
    panel.current?.querySelector<HTMLElement>('[aria-checked="true"]')?.focus();
    return () => {
      document.removeEventListener("mousedown", down);
      document.removeEventListener("keydown", key);
      window.removeEventListener("resize", close);
    };
  }, [open]);

  const reduced = motionPref === "reduced";

  return (
    <>
      <motion.button
        ref={button}
        type="button"
        whileTap={{ scale: 0.9 }}
        onClick={() => setOpen((o) => !o)}
        className="relative flex h-11 w-11 lg:h-10 lg:w-10 shrink-0 items-center justify-center overflow-hidden rounded-full border border-border bg-surface text-text transition-colors hover:border-muted hover:bg-surface2"
        aria-label="Choisir le thème de couleur"
        aria-haspopup="dialog"
        aria-expanded={open}
      >
        <Palette size={20} strokeWidth={1.75} aria-hidden="true" />
      </motion.button>

      {open &&
        createPortal(
          <motion.div
            ref={panel}
            role="dialog"
            aria-label="Thème de couleur"
            initial={{ opacity: 0, y: -6, scale: 0.98 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            transition={{ duration: 0.16, ease: "easeOut" }}
            style={{ left: pos.left, top: pos.top, width: WIDTH }}
            className="fixed z-[70] flex flex-col gap-1 rounded-2xl border border-border bg-surface p-2 shadow-card"
          >
            <p className="px-3 pb-1 pt-1.5 text-xs font-semibold text-faint">Thème de couleur</p>
            <div role="radiogroup" aria-label="Thème de couleur" className="flex flex-col gap-0.5">
              {THEMES.map((t) => {
                const active = t.id === theme;
                return (
                  <button
                    key={t.id}
                    type="button"
                    role="radio"
                    aria-checked={active}
                    onClick={() => setTheme(t.id)}
                    className={`flex items-center gap-3 rounded-xl px-3 py-2 text-left transition-colors hover:bg-surface2 focus-visible:bg-surface2 ${active ? "bg-surface2" : ""}`}
                  >
                    <span className="flex shrink-0 -space-x-1.5" aria-hidden="true">
                      {t.swatch.map((c, i) => (
                        <span key={i} className="h-5 w-5 rounded-full border border-border" style={{ background: c }} />
                      ))}
                    </span>
                    <span className="flex min-w-0 flex-1 flex-col">
                      <span className="text-sm font-semibold">{t.label}</span>
                      <span className="truncate text-xs text-muted">{t.hint}</span>
                    </span>
                    {active && <Check size={17} strokeWidth={2.25} className="shrink-0 text-accent-text" aria-hidden="true" />}
                  </button>
                );
              })}
            </div>
            <div className="mx-2 my-1 h-px bg-border" />
            <button type="button" role="switch" aria-checked={reduced} onClick={() => setMotion(reduced ? "auto" : "reduced")} className="flex items-center justify-between gap-3 rounded-xl px-3 py-2 text-left transition-colors hover:bg-surface2 focus-visible:bg-surface2">
              <span className="flex flex-col">
                <span className="text-sm font-semibold">Réduire les animations</span>
                <span className="text-xs text-muted">Fond fixe, moins de mouvement</span>
              </span>
              <span className={`relative h-6 w-10 shrink-0 rounded-full border transition-colors ${reduced ? "border-accent bg-accent" : "border-border bg-surface2"}`} aria-hidden="true">
                <span className={`absolute top-0.5 h-[18px] w-[18px] rounded-full bg-white shadow transition-all ${reduced ? "left-[18px]" : "left-0.5"}`} />
              </span>
            </button>
          </motion.div>,
          document.body,
        )}
    </>
  );
}
