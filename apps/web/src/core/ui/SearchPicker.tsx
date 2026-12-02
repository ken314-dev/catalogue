import { useEffect, useId, useRef, useState, type KeyboardEvent } from "react";
import { AnimatePresence, motion } from "motion/react";
import { Loader2, Plus, type LucideIcon } from "lucide-react";
import { ApiError } from "../api";

// Champ de recherche avec liste de choix (combobox). Sert à choisir un thème, un événement, etc.
// Si rien ne correspond exactement à la saisie, propose de créer un nouvel élément.
type Props<T extends { id: string }> = {
  id: string;
  label: string;
  icon: LucideIcon;
  placeholder?: string;
  search: (query: string) => Promise<T[]>;
  getLabel: (item: T) => string;
  getHint?: (item: T) => string | undefined;
  onPick: (item: T) => void;
  onCreate?: (name: string) => void | Promise<void>;
  createLabel?: (name: string) => string;
  exclude?: string[];
  disabled?: boolean;
  maxLength?: number;
  hint?: string;
};

type Option<T> = { kind: "item"; item: T } | { kind: "create"; name: string };

export function SearchPicker<T extends { id: string }>({ id, label, icon: Icon, placeholder, search, getLabel, getHint, onPick, onCreate, createLabel, exclude = [], disabled, maxLength = 120, hint }: Props<T>) {
  const [query, setQuery] = useState("");
  const [open, setOpen] = useState(false);
  const [items, setItems] = useState<T[]>([]);
  const [loading, setLoading] = useState(false);
  const [busy, setBusy] = useState(false);
  const [active, setActive] = useState(0);
  const [error, setError] = useState<string | null>(null);
  // false tant que la liste affichée correspond à une saisie plus ancienne : Entrée ne doit pas choisir dedans.
  const [fresh, setFresh] = useState(true);
  const wrapRef = useRef<HTMLDivElement>(null);
  const listRef = useRef<HTMLUListElement>(null);
  const requestRef = useRef(0);
  const pendingEnter = useRef(false);
  const listId = useId();

  // Recherche (après une courte pause de frappe). Seule la réponse la plus récente est gardée.
  useEffect(() => {
    if (!open) return;
    const n = ++requestRef.current;
    const timer = setTimeout(
      async () => {
        setLoading(true);
        try {
          const found = await search(query.trim());
          if (n === requestRef.current) {
            setItems(found);
            setError(null);
          }
        } catch {
          if (n === requestRef.current) setError("La recherche est indisponible pour le moment.");
        } finally {
          if (n === requestRef.current) {
            setLoading(false);
            setFresh(true);
          }
        }
      },
      query ? 200 : 0,
    );
    return () => clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [query, open]);

  const name = query.replace(/\s+/g, " ").trim();
  const visible = items.filter((i) => !exclude.includes(i.id));
  const exact = items.some((i) => getLabel(i).toLowerCase() === name.toLowerCase());
  const options: Option<T>[] = visible.map((item) => ({ kind: "item", item }));
  if (onCreate && fresh && name.length >= 2 && !exact) options.push({ kind: "create", name });

  useEffect(() => setActive(0), [query, items.length]);
  useEffect(() => {
    if (open) listRef.current?.querySelector('[aria-selected="true"]')?.scrollIntoView({ block: "nearest" });
  }, [active, open, options.length]);
  // La liste s'ouvre parfois sous le bord visible de la fenêtre : on la fait apparaître en entier.
  useEffect(() => {
    if (open) listRef.current?.scrollIntoView({ block: "nearest" });
  }, [open, options.length]);

  async function choose(opt: Option<T> | undefined) {
    if (!opt) return;
    setError(null);
    if (opt.kind === "item") {
      onPick(opt.item);
    } else {
      setBusy(true);
      try {
        await onCreate?.(opt.name);
      } catch (err) {
        setError(err instanceof ApiError ? err.message : "La création a échoué.");
        setBusy(false);
        return;
      }
      setBusy(false);
    }
    setQuery("");
    setOpen(false);
  }

  // Entrée pressée avant l'arrivée des résultats : on l'applique dès que la liste est à jour.
  useEffect(() => {
    if (fresh && pendingEnter.current) {
      pendingEnter.current = false;
      void choose(options[0]);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [fresh]);

  function onKeyDown(e: KeyboardEvent<HTMLInputElement>) {
    if (e.key === "ArrowDown") {
      e.preventDefault();
      setOpen(true);
      setActive((a) => Math.min(a + 1, Math.max(options.length - 1, 0)));
    } else if (e.key === "ArrowUp") {
      e.preventDefault();
      setActive((a) => Math.max(a - 1, 0));
    } else if (e.key === "Enter") {
      e.preventDefault();
      if (!open) return;
      if (fresh) void choose(options[active]);
      else pendingEnter.current = true;
    } else if (e.key === "Escape" && open) {
      // Referme la liste sans fermer la fenêtre qui la contient.
      e.stopPropagation();
      setOpen(false);
    }
  }

  const activeId = open && options[active] ? `${listId}-${active}` : undefined;

  return (
    <div className="flex flex-col gap-2">
      <label htmlFor={id} className="text-sm font-semibold">
        {label} {hint && <span className="font-normal text-faint">({hint})</span>}
      </label>
      <div
        ref={wrapRef}
        className="relative"
        onBlur={(e) => {
          if (!wrapRef.current?.contains(e.relatedTarget as Node | null)) setOpen(false);
        }}
      >
        <div className="flex h-12 items-center gap-3 rounded-2xl border border-border bg-surface2 px-4 transition-shadow focus-within:border-accent focus-within:shadow-[0_0_0_4px_color-mix(in_srgb,var(--accent)_20%,transparent)]">
          <Icon size={19} strokeWidth={1.75} className="shrink-0 text-faint" aria-hidden="true" />
          <input
            id={id}
            role="combobox"
            aria-expanded={open}
            aria-controls={listId}
            aria-activedescendant={activeId}
            aria-autocomplete="list"
            autoComplete="off"
            value={query}
            maxLength={maxLength}
            disabled={disabled || busy}
            placeholder={placeholder}
            onChange={(e) => {
              setQuery(e.target.value);
              pendingEnter.current = false;
              setFresh(false);
              setOpen(true);
            }}
            onFocus={() => setOpen(true)}
            onClick={() => setOpen(true)}
            onKeyDown={onKeyDown}
            className="h-full min-w-0 flex-1 bg-transparent text-[15px] text-text outline-none placeholder:text-faint"
          />
          {(loading || busy) && <Loader2 size={17} className="shrink-0 animate-spin text-faint" aria-hidden="true" />}
        </div>

        <AnimatePresence>
          {open && (
            <motion.ul
              ref={listRef}
              id={listId}
              role="listbox"
              aria-label={label}
              initial={{ opacity: 0, y: -4 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, transition: { duration: 0.1 } }}
              transition={{ duration: 0.14 }}
              className="absolute left-0 right-0 top-full z-20 mt-2 max-h-56 overflow-y-auto rounded-2xl border border-border bg-surface p-1.5 shadow-card"
            >
              {options.map((opt, i) => {
                const selected = i === active;
                return (
                  <li
                    key={opt.kind === "item" ? opt.item.id : "create"}
                    id={`${listId}-${i}`}
                    role="option"
                    aria-selected={selected}
                    onMouseDown={(e) => e.preventDefault()}
                    onClick={() => void choose(opt)}
                    onMouseMove={() => setActive(i)}
                    className={`flex cursor-pointer items-center justify-between gap-3 rounded-xl px-3 py-2.5 text-[15px] ${selected ? "bg-surface2" : ""}`}
                  >
                    {opt.kind === "item" ? (
                      <>
                        <span className="min-w-0 truncate">{getLabel(opt.item)}</span>
                        {getHint?.(opt.item) && <span className="shrink-0 text-xs text-faint">{getHint(opt.item)}</span>}
                      </>
                    ) : (
                      <span className="flex min-w-0 items-center gap-2 font-semibold text-accent-text">
                        <Plus size={16} strokeWidth={2.25} className="shrink-0" aria-hidden="true" />
                        <span className="truncate">{createLabel ? createLabel(opt.name) : `Créer « ${opt.name} »`}</span>
                      </span>
                    )}
                  </li>
                );
              })}
              {options.length === 0 && !loading && <li className="px-3 py-2.5 text-sm text-muted">{error ?? (name ? "Aucun résultat." : "Rien à proposer pour le moment.")}</li>}
            </motion.ul>
          )}
        </AnimatePresence>
      </div>
      {error && options.length > 0 && (
        <p role="alert" className="text-sm text-bad">
          {error}
        </p>
      )}
    </div>
  );
}
