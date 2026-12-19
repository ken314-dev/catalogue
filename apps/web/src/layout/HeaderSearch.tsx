import { useEffect, useRef, useState, type FormEvent } from "react";
import { useLocation, useNavigate, useSearchParams } from "react-router-dom";
import { Search } from "lucide-react";

const shortcut = typeof navigator !== "undefined" && /Mac|iPhone|iPad/.test(navigator.userAgent) ? "⌘ K" : "Ctrl K";

// Recherche de l'en-tête : « Rechercher un document, un thème… ». Dans la bibliothèque, elle filtre la liste au fil de la saisie ;
// ailleurs, Entrée ouvre la page Recherche avec ce texte. Ctrl K place le curseur dedans.
export function HeaderSearch({ variant = "pill", placeholder = "Rechercher un fichier…", collapsible = false }: { variant?: "pill" | "box"; placeholder?: string; collapsible?: boolean }) {
  const navigate = useNavigate();
  const { pathname } = useLocation();
  const [params, setParams] = useSearchParams();
  const onLibrary = pathname === "/bibliotheque";
  const urlQ = onLibrary ? (params.get("q") ?? "") : "";
  const [value, setValue] = useState(urlQ);
  const inputRef = useRef<HTMLInputElement>(null);
  // Version rétractable (en-tête sur ordinateur) : réduite à une loupe, elle s'ouvre au clic ou avec Ctrl K,
  // et reste ouverte tant qu'elle a le focus ou qu'elle contient du texte.
  const [open, setOpen] = useState(false);
  const expanded = !collapsible || open || value.length > 0;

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
        setOpen(true);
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
    else if (value.trim()) navigate(`/recherche?q=${encodeURIComponent(value.trim())}`);
  }

  const base = "flex items-center border border-border bg-surface text-muted transition-[width,box-shadow,border-color] duration-200 motion-reduce:transition-none focus-within:border-accent focus-within:shadow-[0_0_0_4px_color-mix(in_srgb,var(--accent)_20%,transparent)]";
  const size =
    variant === "box"
      ? "w-full gap-2.5 rounded-2xl px-4 py-3.5 text-[15px]"
      : collapsible
        ? `h-10 gap-2 overflow-hidden rounded-full px-[10px] text-sm ${expanded ? "w-[320px]" : "w-10"}`
        : "w-full gap-2.5 rounded-full px-4 py-[11px] text-sm lg:w-auto lg:min-w-[300px]";

  return (
    <form role="search" onSubmit={submit} className={`${base} ${size}`}>
      {collapsible && !expanded ? (
        <button
          type="button"
          aria-label="Ouvrir la recherche (Ctrl K)"
          title="Rechercher (Ctrl K)"
          onClick={() => {
            setOpen(true);
            inputRef.current?.focus();
          }}
          className="-m-[10px] flex h-10 w-10 shrink-0 items-center justify-center rounded-full text-muted transition-colors hover:text-text"
        >
          <Search size={18} strokeWidth={1.75} aria-hidden="true" />
        </button>
      ) : (
        <Search size={variant === "box" ? 20 : 18} strokeWidth={1.75} className="shrink-0" aria-hidden="true" />
      )}
      <input
        ref={inputRef}
        type="search"
        aria-label="Rechercher un document, un thème"
        placeholder={placeholder}
        value={value}
        tabIndex={expanded ? 0 : -1}
        onFocus={() => setOpen(true)}
        onBlur={() => setOpen(false)}
        onChange={(e) => setValue(e.target.value)}
        onKeyDown={(e) => {
          if (e.key === "Escape") {
            setValue("");
            if (onLibrary) apply("");
            e.currentTarget.blur();
          }
        }}
        className={`min-w-0 bg-transparent text-text outline-none placeholder:text-muted [&::-webkit-search-cancel-button]:hidden ${expanded ? "flex-1" : "w-0 opacity-0"}`}
      />
      {variant === "pill" && expanded && <kbd className="hidden rounded-lg border border-border px-2 py-0.5 font-sans text-xs text-faint lg:inline">{shortcut}</kbd>}
    </form>
  );
}
