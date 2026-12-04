import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { MoreHorizontal, type LucideIcon } from "lucide-react";

export type MenuItem = { label: string; icon?: LucideIcon; onSelect: () => void; danger?: boolean };

const MENU_WIDTH = 232;

// Menu flottant posé à l'écran (sort des zones qui défilent) : ouvert par un bouton « ⋯ » ou par un clic droit.
// Se ferme avec Échap, un clic à côté, un défilement ou un redimensionnement. Ne dépasse jamais de l'écran.
export function FloatingMenu({ x, y, items, onClose }: { x: number; y: number; items: MenuItem[]; onClose: () => void }) {
  const ref = useRef<HTMLUListElement>(null);
  const [pos, setPos] = useState({ left: x, top: y });
  const closeRef = useRef(onClose);
  closeRef.current = onClose;

  useLayoutEffect(() => {
    const h = ref.current?.offsetHeight ?? 0;
    setPos({ left: Math.max(8, Math.min(x, window.innerWidth - MENU_WIDTH - 8)), top: y + h > window.innerHeight - 8 ? Math.max(8, y - h - 8) : y });
  }, [x, y, items.length]);

  useEffect(() => {
    const close = () => closeRef.current();
    const down = (e: MouseEvent) => !ref.current?.contains(e.target as Node) && close();
    const key = (e: KeyboardEvent) => e.key === "Escape" && close();
    document.addEventListener("mousedown", down);
    document.addEventListener("keydown", key);
    window.addEventListener("scroll", close, true);
    window.addEventListener("resize", close);
    ref.current?.querySelector<HTMLElement>("button")?.focus();
    return () => {
      document.removeEventListener("mousedown", down);
      document.removeEventListener("keydown", key);
      window.removeEventListener("scroll", close, true);
      window.removeEventListener("resize", close);
    };
  }, []);

  return createPortal(
    <ul ref={ref} role="menu" style={{ left: pos.left, top: pos.top, width: MENU_WIDTH }} className="fixed z-[60] flex flex-col gap-0.5 rounded-2xl border border-border bg-surface p-1.5 shadow-card">
      {items.map((item) => {
        const Icon = item.icon;
        return (
          <li key={item.label} role="none">
            <button
              type="button"
              role="menuitem"
              onClick={() => {
                onClose();
                item.onSelect();
              }}
              className={`flex w-full items-center gap-3 rounded-xl px-3 py-2 text-left text-sm transition-colors hover:bg-surface2 focus-visible:bg-surface2 ${item.danger ? "text-bad" : "text-text"}`}
            >
              {Icon && <Icon size={17} strokeWidth={1.75} className="shrink-0" aria-hidden="true" />}
              {item.label}
            </button>
          </li>
        );
      })}
    </ul>,
    document.body,
  );
}

// Bouton « ⋯ » qui ouvre le menu juste dessous.
export function MoreButton({ items, label, className = "" }: { items: MenuItem[]; label: string; className?: string }) {
  const [anchor, setAnchor] = useState<{ x: number; y: number } | null>(null);
  return (
    <>
      <button
        type="button"
        aria-label={label}
        aria-haspopup="menu"
        aria-expanded={anchor !== null}
        onClick={(e) => {
          const r = e.currentTarget.getBoundingClientRect();
          setAnchor(anchor ? null : { x: r.right - MENU_WIDTH, y: r.bottom + 6 });
        }}
        className={`flex items-center justify-center rounded-full text-muted transition-colors hover:text-text ${className}`}
      >
        <MoreHorizontal size={18} strokeWidth={1.75} aria-hidden="true" />
      </button>
      {anchor && <FloatingMenu x={anchor.x} y={anchor.y} items={items} onClose={() => setAnchor(null)} />}
    </>
  );
}

// Clic droit : ouvre le même menu à l'endroit du pointeur. S'utilise avec <FloatingMenu> : `const ctx = useContextMenu()`.
export function useContextMenu() {
  const [at, setAt] = useState<{ x: number; y: number } | null>(null);
  return {
    at,
    close: () => setAt(null),
    onContextMenu: (e: React.MouseEvent) => {
      e.preventDefault();
      setAt({ x: e.clientX, y: e.clientY });
    },
  };
}
