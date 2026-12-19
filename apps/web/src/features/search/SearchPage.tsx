import { useCallback, useEffect, useMemo, useRef, useState, type FormEvent } from "react";
import { useSearchParams } from "react-router-dom";
import { AlertCircle, Bookmark, Loader2, Search, SearchX } from "lucide-react";
import { ApiError } from "../../core/api";
import { Button } from "../../core/ui/Button";
import { TextPromptDialog } from "../../core/ui/TextPromptDialog";
import { getEvent, getTheme, listCategories, type CatalogEvent, type Category, type Theme } from "../catalog";
import { useFilesVersion } from "../files";
import { KindTabs, LibraryFilters, type LibraryState } from "../library";
import { getExplainStatus, type GeminiStatus } from "./explainApi";
import { ResultCard } from "./ResultCard";
import { SavedSearches } from "./SavedSearches";
import { createSavedSearch, listSavedSearches, runSearch, type SavedSearch, type SearchResponse } from "./searchApi";
import { asLibraryState, filterCount, MODES, modeLabel, readSearch, toParams, toUrl, type SearchState } from "./searchState";

const PAGE_SIZE = 20;
const shortcut = typeof navigator !== "undefined" && /Mac|iPhone|iPad/.test(navigator.userAgent) ? "⌘ K" : "Ctrl K";

// Page Recherche : un grand champ, trois modes, des filtres, les résultats (avec extraits surlignés) et les recherches enregistrées.
// Tout vit dans l'adresse de la page ; la recherche part quand on valide (Entrée), pour ne pas calculer à chaque lettre.
export function SearchPage() {
  const [params, setParams] = useSearchParams();
  const state = useMemo(() => readSearch(params), [params]);
  const version = useFilesVersion();
  const [text, setText] = useState(state.q);
  const input = useRef<HTMLInputElement>(null);

  const [categories, setCategories] = useState<Category[]>([]);
  const [names, setNames] = useState<Record<string, string>>({});
  const [saved, setSaved] = useState<SavedSearch[]>([]);
  const [savedLoaded, setSavedLoaded] = useState(false);
  const [saving, setSaving] = useState(false);
  const [flash, setFlash] = useState<string | null>(null);
  const [gemini, setGemini] = useState<GeminiStatus | null>(null);

  const [res, setRes] = useState<SearchResponse | null>(null);
  const [loading, setLoading] = useState(false);
  const [loadingMore, setLoadingMore] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const q = state.q.trim();
  const canSearch = q.length >= 2;
  const apiParams = useMemo(() => toParams(state), [state]);
  const requestKey = JSON.stringify([apiParams, version]);

  // Les changements partent de l'adresse affichée à cet instant (et non d'un rendu précédent) : deux actions rapprochées ne s'écrasent pas.
  const update = useCallback(
    (patch: Partial<SearchState>, replace = false) => {
      const next = { ...readSearch(new URLSearchParams(window.location.search)), ...patch };
      setParams(toUrl(next), { replace });
    },
    [setParams],
  );

  useEffect(() => setText(state.q), [state.q]);
  useEffect(() => {
    listCategories().then(setCategories, () => {});
    getExplainStatus().then(setGemini, () => {});
    listSavedSearches().then(
      (s) => {
        setSaved(s);
        setSavedLoaded(true);
      },
      () => setSavedLoaded(true),
    );
  }, []);

  // Ctrl K : curseur dans le grand champ.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        input.current?.focus();
        input.current?.select();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  // Noms de l'événement et du thème filtrés (l'adresse ne contient que leur identifiant).
  useEffect(() => {
    const remember = (id: string, name: string) => setNames((m) => (m[id] === name ? m : { ...m, [id]: name }));
    if (state.eventId && !names[state.eventId]) getEvent(state.eventId).then((e) => remember(e.id, e.name), () => {});
    if (state.themeId && !names[state.themeId]) getTheme(state.themeId).then((t) => remember(t.id, t.name), () => {});
  }, [state.eventId, state.themeId, names]);

  useEffect(() => {
    if (!flash) return;
    const t = window.setTimeout(() => setFlash(null), 6000);
    return () => window.clearTimeout(t);
  }, [flash]);

  // Première page de résultats.
  useEffect(() => {
    if (!canSearch) {
      setRes(null);
      setError(null);
      setLoading(false);
      return;
    }
    let cancelled = false;
    setLoading(true);
    setError(null);
    runSearch(apiParams, PAGE_SIZE, 0).then(
      (r) => {
        if (cancelled) return;
        setRes(r);
        setLoading(false);
      },
      (err) => {
        if (cancelled) return;
        setRes(null);
        setError(err instanceof ApiError ? err.message : "La recherche a échoué. Vérifie ta connexion et réessaie.");
        setLoading(false);
      },
    );
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [requestKey, canSearch]);

  async function loadMore() {
    if (!res) return;
    setLoadingMore(true);
    try {
      const r = await runSearch(apiParams, PAGE_SIZE, res.items.length);
      setRes((cur) => (cur ? { ...r, items: [...cur.items, ...r.items.filter((i) => !cur.items.some((c) => c.file.id === i.file.id))] } : r));
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Impossible de charger la suite.");
    } finally {
      setLoadingMore(false);
    }
  }

  function submit(e: FormEvent) {
    e.preventDefault();
    update({ q: text.trim() });
  }

  const onFilterChange = (patch: Partial<LibraryState>, replace?: boolean) => {
    const { categoryId, eventId, themeId, from, to } = patch;
    update({ ...(categoryId !== undefined && { categoryId }), ...(eventId !== undefined && { eventId }), ...(themeId !== undefined && { themeId }), ...(from !== undefined && { from }), ...(to !== undefined && { to }) }, replace);
  };

  async function saveSearch(name: string) {
    const created = await createSavedSearch(name, apiParams);
    setSaved((s) => [created, ...s]);
    setFlash(`Recherche « ${created.name} » enregistrée.`);
  }

  const mode = MODES.find((m) => m.value === state.mode)!;
  const backTo = `/recherche${params.toString() ? `?${params}` : ""}`;
  const hasFilters = filterCount(state) > 0;
  const metaMode = state.mode === "metadata";
  const items = res?.items ?? [];
  const total = res?.total ?? 0;

  return (
    <div className="mx-auto flex w-full max-w-[1180px] flex-col gap-5">
      <form role="search" onSubmit={submit} className="flex flex-col gap-3 sm:flex-row">
        <label className="flex min-w-0 flex-1 items-center gap-3 rounded-2xl border border-border bg-surface px-4 py-3.5 text-muted transition-shadow focus-within:border-accent focus-within:shadow-[0_0_0_4px_color-mix(in_srgb,var(--accent)_20%,transparent)]">
          <Search size={22} strokeWidth={1.75} className="shrink-0" aria-hidden="true" />
          <input
            ref={input}
            type="search"
            value={text}
            onChange={(e) => setText(e.target.value)}
            aria-label="Rechercher"
            placeholder={state.mode === "smart" ? "Décris ce que tu cherches avec une phrase…" : "Un titre, un mot, un événement…"}
            maxLength={200}
            className="min-w-0 flex-1 bg-transparent text-base text-text outline-none placeholder:text-muted [&::-webkit-search-cancel-button]:hidden"
          />
          <kbd className="hidden rounded-lg border border-border px-2 py-0.5 font-sans text-xs text-faint lg:inline">{shortcut}</kbd>
        </label>
        <Button type="submit" variant="solid" icon={loading ? Loader2 : Search} disabled={text.trim().length < 2} className="sm:px-7">
          Chercher
        </Button>
      </form>

      <div className="flex flex-wrap items-center gap-x-4 gap-y-3">
        <div role="radiogroup" aria-label="Mode de recherche" className="inline-flex max-w-full flex-wrap gap-1 rounded-full border border-border bg-surface p-1">
          {MODES.map((m) => (
            <button key={m.value} type="button" role="radio" aria-label={m.label} aria-checked={state.mode === m.value} onClick={() => update({ mode: m.value, kind: m.value === "metadata" ? state.kind : null })} className={`rounded-full px-3 py-2 text-sm font-semibold transition-colors sm:px-4 ${state.mode === m.value ? "bg-text text-bg" : "text-muted hover:text-text"}`}>
              <span className="sm:hidden">{m.short}</span>
              <span className="hidden sm:inline">{m.label}</span>
            </button>
          ))}
        </div>
        {canSearch && (
          <Button variant="ghost" icon={Bookmark} onClick={() => setSaving(true)} className="ml-auto">
            Enregistrer cette recherche
          </Button>
        )}
      </div>
      <p className="-mt-2 max-w-3xl text-[13px] leading-relaxed text-muted">{mode.help}</p>

      <LibraryFilters
        state={asLibraryState(state)}
        categories={categories}
        eventLabel={state.eventId ? (names[state.eventId] ?? "Événement") : null}
        themeLabel={state.themeId ? (names[state.themeId] ?? "Thème") : null}
        onChange={onFilterChange}
        onPickEvent={(e: CatalogEvent) => {
          setNames((m) => ({ ...m, [e.id]: e.name }));
          update({ eventId: e.id });
        }}
        onPickTheme={(t: Theme) => {
          setNames((m) => ({ ...m, [t.id]: t.name }));
          update({ themeId: t.id });
        }}
        onClearAll={() => update({ categoryId: null, eventId: null, themeId: null, from: "", to: "" })}
        canClear={hasFilters}
      />

      {flash && <p role="status" className="rounded-2xl border border-border bg-surface px-4 py-3 text-sm">{flash}</p>}

      <div className="grid gap-5 lg:grid-cols-[minmax(0,1fr)_300px] lg:items-start">
        <section aria-label="Résultats" aria-busy={loading} className="flex min-w-0 flex-col gap-4">
          {metaMode && canSearch && <KindTabs value={state.kind} counts={res?.counts ?? null} onChange={(kind) => update({ kind })} />}

          {!canSearch ? (
            <div className="flex flex-col items-center gap-3 rounded-[22px] border border-dashed border-border bg-surface px-6 py-14 text-center">
              <span className="flex h-14 w-14 items-center justify-center rounded-full bg-surface2 text-muted">
                <Search size={26} strokeWidth={1.75} aria-hidden="true" />
              </span>
              <p className="text-[17px] font-bold">Que cherches-tu ?</p>
              <p className="max-w-md text-sm text-muted">Écris au moins 2 lettres, puis valide avec Entrée. Choisis le mode au-dessus selon ce que tu sais du document.</p>
            </div>
          ) : error ? (
            <div role="alert" className="flex items-start gap-3 rounded-2xl border border-border bg-surface p-5 text-sm">
              <AlertCircle size={20} strokeWidth={1.75} className="mt-0.5 shrink-0 text-bad" aria-hidden="true" />
              <div className="flex flex-col items-start gap-3">
                <p className="text-bad">{error}</p>
                <Button variant="ghost" onClick={() => update({})}>
                  Réessayer
                </Button>
              </div>
            </div>
          ) : loading && !res ? (
            <p className="flex items-center gap-2 py-8 text-sm text-muted" role="status">
              <Loader2 size={18} className="animate-spin" aria-hidden="true" />
              Recherche en cours…
            </p>
          ) : res ? (
            <>
              {res.notice && <p role="status" className="rounded-2xl border border-border bg-surface2 px-4 py-3 text-[13px] leading-relaxed text-muted">{res.notice}</p>}
              <p className="text-sm font-semibold" role="status">
                {total === 0 ? "Aucun résultat" : `${total} ${metaMode ? (total > 1 ? "fichiers trouvés" : "fichier trouvé") : total > 1 ? "documents trouvés" : "document trouvé"}`}
                <span className="font-normal text-muted"> pour « {res.query} » : {modeLabel(res.mode).toLowerCase()}</span>
              </p>
              {total === 0 ? (
                <div className="flex flex-col items-center gap-3 rounded-[22px] border border-dashed border-border bg-surface px-6 py-12 text-center">
                  <SearchX size={28} strokeWidth={1.5} className="text-muted" aria-hidden="true" />
                  <p className="max-w-md text-sm text-muted">
                    {hasFilters ? "Rien ne correspond avec ces filtres. Retire un filtre ou essaie d'autres mots." : state.mode === "content" ? "Aucun document ne contient ces mots. Essaie un seul mot, ou le mode Intelligente." : state.mode === "smart" ? "Aucun document ne ressemble assez à ta phrase. Essaie avec d'autres mots." : "Aucun fichier ne correspond. Essaie un seul mot, ou cherche dans le contenu des documents."}
                  </p>
                </div>
              ) : (
                <ul className={`rise flex flex-col gap-3 transition-opacity ${loading ? "opacity-60" : ""}`}>
                  {items.map((item) => (
                    <ResultCard key={item.file.id} item={item} backTo={backTo} query={q} gemini={gemini} />
                  ))}
                </ul>
              )}
              {items.length < total && (
                <div className="flex justify-center">
                  <Button variant="ghost" icon={loadingMore ? Loader2 : undefined} disabled={loadingMore} onClick={() => void loadMore()}>
                    Afficher la suite ({total - items.length} restant{total - items.length > 1 ? "s" : ""})
                  </Button>
                </div>
              )}
            </>
          ) : null}
        </section>

        <SavedSearches searches={saved} loaded={savedLoaded} onRemoved={(id) => setSaved((s) => s.filter((x) => x.id !== id))} />
      </div>

      <TextPromptDialog open={saving} title="Enregistrer cette recherche" label="Nom de la recherche" initial={q} confirmLabel="Enregistrer" maxLength={80} onSubmit={saveSearch} onClose={() => setSaving(false)} />
    </div>
  );
}
