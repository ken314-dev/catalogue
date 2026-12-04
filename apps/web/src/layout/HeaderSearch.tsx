import { useEffect, useRef, useState, type FormEvent } from "react";
import { useLocation, useNavigate, useSearchParams } from "react-router-dom";
import { Search } from "lucide-react";

const shortcut = typeof navigator !== "undefined" && /Mac|iPhone|iPad/.test(navigator.userAgent) ? "⌘ K" : "Ctrl K";

// Recherche de l'en-tête : « Rechercher un document, un thème… ». Dans la bibliothèque, elle filtre la liste au fil de la saisie ;
// ailleurs, Entrée ouvre la bibliothèque avec cette recherche. Ctrl K place le curseur dedans.
export function HeaderSearch({ variant = "pill", placeholder = "Rechercher un fichier…" }: { variant?: "pill" | "box"; placeholder?: string }) {
  const navigate = useNavigate();
  const { pathname } = useLocation();
  const [params, setParams] = useSearchParams();
  const onLibrary = pathname === "/bibliotheque";
  const urlQ = onLibrary ? (params.get("q") ?? "") : "";
  const [value, setValue] = useState(urlQ);
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => setValue(urlQ), [urlQ]);

  const apply = (q: string) => {
    const next = new URLSearchParams(params);
    if (q.trim()) next.set("q", q);
    else next.delete("q");
    setParams(next, { replace: true });
  };

  // Saisie dans la bibliothèque : appliquée après une courte pause.
  useEffect(() => {
    if (!onLibrary || value === urlQ) return;
    const timer = setTimeout(() => apply(value), 300);
    return () => clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [value, urlQ, onLibrary]);

  // Ctrl K (ou Cmd K) : seule la recherche visible réagit (il y en a une pour l'ordinateur et une pour le téléphone).
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "k" && inputRef.current && inputRef.current.offsetParent !== null) {
        e.preventDefault();
        inputRef.current.focus();
        inputRef.current.select();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  function submit(e: FormEvent) {
    e.preventDefault();
    if (onLibrary) apply(value);
    else if (value.trim()) navigate(`/bibliotheque?q=${encodeURIComponent(value.trim())}`);
  }

  return (
    <form role="search" onSubmit={submit} className={`flex w-full items-center border border-border bg-surface text-muted transition-shadow ${variant === "box" ? "gap-2.5 rounded-2xl px-4 py-3.5 text-[15px]" : "gap-2.5 rounded-full px-4 py-[11px] text-sm lg:w-auto lg:min-w-[300px]"}  focus-within:border-accent focus-within:shadow-[0_0_0_4px_color-mix(in_srgb,var(--accent)_20%,transparent)]`}>
      <Search size={variant === "box" ? 20 : 18} strokeWidth={1.75} className="shrink-0" aria-hidden="true" />
      <input
        ref={inputRef}
        type="search"
        aria-label="Rechercher un document, un thème"
        placeholder={placeholder}
        value={value}
        onChange={(e) => setValue(e.target.value)}
        onKeyDown={(e) => {
          if (e.key === "Escape") {
            setValue("");
            if (onLibrary) apply("");
            e.currentTarget.blur();
          }
        }}
        className="min-w-0 flex-1 bg-transparent text-text outline-none placeholder:text-muted [&::-webkit-search-cancel-button]:hidden"
      />
      {variant === "pill" && <kbd className="hidden rounded-lg border border-border px-2 py-0.5 font-sans text-xs text-faint lg:inline">{shortcut}</kbd>}
    </form>
  );
}
