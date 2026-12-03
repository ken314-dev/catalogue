import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useSearchParams } from "react-router-dom";
import { AnimatePresence, motion } from "motion/react";
import { AlertCircle, FileSearch, FolderPlus, Loader2, Search, SlidersHorizontal, X } from "lucide-react";
import { ApiError } from "../../core/api";
import { Button } from "../../core/ui/Button";
import { Card } from "../../core/ui/Card";
import { fileKinds } from "../../core/ui/fileKinds";
import { getEvent, getTheme, listCategories, type CatalogEvent, type Category, type Theme } from "../catalog";
import { AddFileButton, FileCard, FileRow, listFiles, useFilesVersion, type FileRecord } from "../files";
import { Breadcrumb, childrenOf, deepFileCount, FolderCard, NewFolderForm, pathOf, useFolders } from "../folders";
import { useUser } from "../auth";
import { formatDate } from "../catalog";
import { LibraryFilters } from "./LibraryFilters";
import { useViewMode } from "./useViewMode";
import { ViewToggle } from "./ViewToggle";
import { emptyState, isFiltering, panelFilterCount, readState, toApiFilters, toSearchParams, type LibraryState } from "./libraryParams";

const PAGE_SIZE = 24;

// Bibliothèque : on parcourt les dossiers, ou on filtre pour chercher dans toute la bibliothèque.
export function LibraryPage() {
  const user = useUser();
  const canEdit = user.role !== "reader";
  const [params, setParams] = useSearchParams();
  const state = useMemo(() => readState(params), [params]);
  const version = useFilesVersion();
  const { folders, loaded: foldersLoaded, failed: foldersFailed, reload: reloadFolders } = useFolders(version);

  const [categories, setCategories] = useState<Category[]>([]);
  const [names, setNames] = useState<Record<string, string>>({});
  const remember = useCallback((id: string, name: string) => setNames((m) => (m[id] === name ? m : { ...m, [id]: name })), []);

  const [qInput, setQInput] = useState(state.q);
  const [view, setView] = useViewMode();
  const [panelOpen, setPanelOpen] = useState(false);
  const [newFolderOpen, setNewFolderOpen] = useState(false);

  const [files, setFiles] = useState<FileRecord[]>([]);
  const [total, setTotal] = useState(0);
  const [loading, setLoading] = useState(true);
  const [loadingMore, setLoadingMore] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);

  const filtering = isFiltering(state);
  const apiFilters = useMemo(() => toApiFilters(state), [state]);
  const requestKey = JSON.stringify([apiFilters, state.sort, version]);

  // Modifier un critère change l'adresse de la page (`replace` : sans ajouter d'étape à l'historique, pour la saisie).
  // `latest` garde la dernière valeur demandée, même avant que la page ne se soit redessinée : deux changements
  // rapprochés (choisir un thème puis une date) s'additionnent au lieu de s'écraser.
  const latest = useRef(state);
  useEffect(() => {
    latest.current = state;
  }, [state]);
  const update = useCallback(
    (patch: Partial<LibraryState>, replace = false) => {
      const next = { ...latest.current, ...patch };
      latest.current = next;
      setParams(toSearchParams(next), { replace });
    },
    [setParams],
  );

  useEffect(() => {
    listCategories().then(setCategories, () => {});
  }, []);

  // Noms des événements et thèmes filtrés quand on arrive par un lien (l'adresse ne contient que leur identifiant).
  useEffect(() => {
    if (state.eventId && !names[state.eventId]) getEvent(state.eventId).then((e) => remember(e.id, e.name), () => {});
    if (state.themeId && !names[state.themeId]) getTheme(state.themeId).then((t) => remember(t.id, t.name), () => {});
  }, [state.eventId, state.themeId, names, remember]);

  // Saisie dans la recherche : appliquée après une courte pause.
  useEffect(() => setQInput(state.q), [state.q]);
  useEffect(() => {
    if (qInput === state.q) return;
    const timer = setTimeout(() => update({ q: qInput }, true), 300);
    return () => clearTimeout(timer);
  }, [qInput, state.q, update]);

  // Dossier de l'adresse qui n'existe plus : retour à la racine.
  const path = useMemo(() => pathOf(folders, state.folder), [folders, state.folder]);
  useEffect(() => {
    if (foldersLoaded && state.folder && path.length === 0) update({ folder: null }, true);
  }, [foldersLoaded, state.folder, path.length, update]);

  // Première page.
  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    setError(null);
    listFiles(apiFilters, state.sort, PAGE_SIZE, 0).then(
      (r) => {
        if (cancelled) return;
        setFiles(r.files);
        setTotal(r.total);
        setLoading(false);
      },
      (err) => {
        if (cancelled) return;
        setError(err instanceof ApiError ? err.message : "Impossible de charger les fichiers.");
        setLoading(false);
      },
    );
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [requestKey]);

  async function loadMore() {
    setLoadingMore(true);
    try {
      const r = await listFiles(apiFilters, state.sort, PAGE_SIZE, files.length);
      setFiles((prev) => [...prev, ...r.files.filter((f) => !prev.some((p) => p.id === f.id))]);
      setTotal(r.total);
    } catch (err) {
      setActionError(err instanceof ApiError ? err.message : "Impossible de charger la suite.");
    } finally {
      setLoadingMore(false);
    }
  }

  const clearFilters = () => update({ ...emptyState, folder: state.folder, sort: state.sort });
  const subfolders = filtering ? [] : childrenOf(folders, state.folder);
  const currentFolder = path[path.length - 1] ?? null;
  const categoryName = categories.find((c) => c.id === state.categoryId)?.name ?? "Catégorie";

  // Filtres actifs, affichés sous la recherche pour pouvoir les retirer d'un clic même panneau fermé.
  const chips: { key: string; label: string; remove: () => void }[] = [];
  if (state.kind) chips.push({ key: "kind", label: fileKinds[state.kind].label, remove: () => update({ kind: null }) });
  if (state.categoryId) chips.push({ key: "cat", label: categoryName, remove: () => update({ categoryId: null }) });
  if (state.eventId) chips.push({ key: "event", label: names[state.eventId] ?? "Événement", remove: () => update({ eventId: null }) });
  if (state.themeId) chips.push({ key: "theme", label: names[state.themeId] ?? "Thème", remove: () => update({ themeId: null }) });
  if (state.from || state.to) {
    const label = state.from && state.to ? `Du ${formatDate(state.from)} au ${formatDate(state.to)}` : state.from ? `Depuis le ${formatDate(state.from)}` : `Jusqu'au ${formatDate(state.to)}`;
    chips.push({ key: "period", label, remove: () => update({ from: "", to: "" }) });
  }

  const filterCount = panelFilterCount(state);
  const libraryEmpty = !filtering && !state.folder && foldersLoaded && folders.length === 0 && !loading && total === 0;

  return (
    <div className="flex flex-col gap-4 lg:gap-5">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <h2 className="truncate text-xl font-bold tracking-tight sm:text-2xl">{filtering ? "Résultats" : (currentFolder?.name ?? "Tous les dossiers")}</h2>
          <p className="mt-1 text-sm text-muted">{filtering ? `${total} fichier${total > 1 ? "s" : ""} dans toute la bibliothèque` : currentFolder ? "Dossier" : "Parcours tes dossiers ou utilise la recherche et les filtres"}</p>
        </div>
        {canEdit && (
          <div className="flex flex-wrap gap-3">
            {!filtering && (
              <Button variant="ghost" icon={FolderPlus} onClick={() => setNewFolderOpen((o) => !o)} aria-expanded={newFolderOpen}>
                Nouveau dossier
              </Button>
            )}
            <AddFileButton folderId={filtering ? null : state.folder} />
          </div>
        )}
      </div>

      <div className="flex gap-3">
        <div className="flex h-12 min-w-0 flex-1 items-center gap-3 rounded-2xl border border-border bg-surface px-4 transition-shadow focus-within:border-accent focus-within:shadow-[0_0_0_4px_color-mix(in_srgb,var(--accent)_20%,transparent)]">
          <Search size={19} strokeWidth={1.75} className="shrink-0 text-faint" aria-hidden="true" />
          <input type="search" aria-label="Rechercher par titre, thème ou événement" value={qInput} onChange={(e) => setQInput(e.target.value)} placeholder="Chercher par titre, thème ou événement" className="h-full min-w-0 flex-1 bg-transparent text-[15px] text-text outline-none placeholder:text-faint [&::-webkit-search-cancel-button]:hidden" />
          {qInput && (
            <button type="button" onClick={() => setQInput("")} aria-label="Effacer la recherche" className="-mr-2 flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-muted hover:bg-surface2 hover:text-text">
              <X size={17} strokeWidth={1.75} aria-hidden="true" />
            </button>
          )}
        </div>
        <ViewToggle value={view} onChange={setView} />
        <button type="button" onClick={() => setPanelOpen((o) => !o)} aria-expanded={panelOpen} aria-controls="library-filters" aria-label={filterCount > 0 ? `Filtres, ${filterCount} actif${filterCount > 1 ? "s" : ""}` : "Filtres"} className={`inline-flex h-12 shrink-0 items-center gap-2 rounded-2xl border px-4 text-sm font-semibold transition-colors ${panelOpen || filterCount > 0 ? "border-text bg-surface text-text" : "border-border bg-surface text-muted hover:border-muted hover:text-text"}`}>
          <SlidersHorizontal size={18} strokeWidth={1.75} aria-hidden="true" />
          <span className="hidden sm:inline">Filtres</span>
          {filterCount > 0 && <span className="flex h-5 min-w-5 items-center justify-center rounded-full bg-accent px-1.5 text-xs font-bold text-white">{filterCount}</span>}
        </button>
      </div>

      <AnimatePresence initial={false}>
        {panelOpen && (
          <motion.div id="library-filters" key="panel" initial={{ opacity: 0, height: 0 }} animate={{ opacity: 1, height: "auto" }} exit={{ opacity: 0, height: 0 }} transition={{ duration: 0.2 }} className="-mx-1 overflow-hidden px-1">
            <Card className="p-4 sm:p-5">
              <LibraryFilters
                state={state}
                categories={categories}
                eventLabel={state.eventId ? (names[state.eventId] ?? null) : null}
                themeLabel={state.themeId ? (names[state.themeId] ?? null) : null}
                onChange={update}
                onPickEvent={(e: CatalogEvent) => {
                  remember(e.id, e.name);
                  update({ eventId: e.id });
                }}
                onPickTheme={(t: Theme) => {
                  remember(t.id, t.name);
                  update({ themeId: t.id });
                }}
              />
            </Card>
          </motion.div>
        )}
      </AnimatePresence>

      {chips.length > 0 && (
        <ul className="flex flex-wrap items-center gap-2" aria-label="Filtres actifs">
          {chips.map((c) => (
            <li key={c.key} className="inline-flex h-8 items-center gap-1 rounded-full border border-border bg-surface pl-3 pr-1 text-sm font-medium">
              {c.label}
              <button type="button" onClick={c.remove} aria-label={`Retirer le filtre ${c.label}`} className="flex h-6 w-6 items-center justify-center rounded-full text-muted hover:bg-surface2 hover:text-text">
                <X size={14} strokeWidth={2.25} aria-hidden="true" />
              </button>
            </li>
          ))}
          <li>
            <button type="button" onClick={clearFilters} className="px-2 text-sm font-semibold text-accent-text hover:underline">
              Effacer les filtres
            </button>
          </li>
        </ul>
      )}

      {!filtering && (
        <>
          <Breadcrumb path={path} onOpen={(id) => update({ folder: id })} />
          {newFolderOpen && canEdit && (
            <NewFolderForm
              parentId={state.folder}
              parentName={currentFolder?.name ?? null}
              onCancel={() => setNewFolderOpen(false)}
              onCreated={async () => {
                await reloadFolders();
                setNewFolderOpen(false);
              }}
            />
          )}
          {foldersFailed && (
            <p role="alert" className="text-sm text-bad">
              Les dossiers n'ont pas pu être chargés.{" "}
              <button type="button" onClick={() => void reloadFolders()} className="font-semibold underline">
                Réessayer
              </button>
            </p>
          )}
          {subfolders.length > 0 && (
            <ul className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3" aria-label="Dossiers">
              {subfolders.map((f) => (
                <li key={f.id} className="min-w-0">
                  <FolderCard name={f.name} fileCount={deepFileCount(folders, f.id)} subfolderCount={childrenOf(folders, f.id).length} onOpen={() => update({ folder: f.id })} />
                </li>
              ))}
            </ul>
          )}
        </>
      )}

      {actionError && (
        <div role="alert" className="flex items-start gap-2.5 rounded-2xl border border-bad/40 bg-bad/10 px-4 py-3 text-sm text-bad">
          <AlertCircle size={18} strokeWidth={1.75} className="mt-0.5 shrink-0" aria-hidden="true" />
          <span className="flex-1">{actionError}</span>
          <button type="button" onClick={() => setActionError(null)} aria-label="Fermer le message" className="shrink-0">
            <X size={16} aria-hidden="true" />
          </button>
        </div>
      )}

      <Card className="p-3 sm:p-5" aria-busy={loading}>
        {error ? (
          <div role="alert" className="flex flex-col items-start gap-3 p-2">
            <p className="text-sm text-bad">{error}</p>
            <Button variant="ghost" onClick={() => update({})}>
              Réessayer
            </Button>
          </div>
        ) : loading && files.length === 0 ? (
          <ul className="flex flex-col gap-3 p-2" aria-label="Chargement">
            {[0, 1, 2, 3].map((i) => (
              <li key={i} className="flex items-center gap-3">
                <span className="h-11 w-11 animate-pulse rounded-full bg-surface2" />
                <span className="flex flex-1 flex-col gap-2">
                  <span className="h-4 w-2/3 animate-pulse rounded bg-surface2" />
                  <span className="h-3 w-1/3 animate-pulse rounded bg-surface2" />
                </span>
              </li>
            ))}
          </ul>
        ) : files.length === 0 ? (
          <div className="flex flex-col items-center gap-3 px-4 py-10 text-center">
            <span className="flex h-14 w-14 items-center justify-center rounded-full bg-surface2 text-faint">
              <FileSearch size={26} strokeWidth={1.5} aria-hidden="true" />
            </span>
            <p className="font-semibold">{filtering ? "Aucun fichier ne correspond" : libraryEmpty ? "Ta bibliothèque est vide" : currentFolder ? "Ce dossier ne contient pas encore de fichier" : "Aucun fichier à la racine"}</p>
            <p className="max-w-sm text-sm text-muted">{filtering ? "Essaie d'autres mots ou retire un filtre." : canEdit ? "Ajoute un fichier ou crée un dossier pour commencer à classer." : "Les fichiers ajoutés apparaîtront ici."}</p>
            {filtering && (
              <Button variant="ghost" onClick={clearFilters}>
                Effacer les filtres
              </Button>
            )}
          </div>
        ) : (
          <>
            {!filtering && subfolders.length > 0 && <h2 className="px-2 pb-1 pt-1 text-sm font-semibold text-muted">Fichiers de ce dossier</h2>}
            {view === "grid" ? (
              <ul className={`grid grid-cols-2 gap-3 p-1 transition-opacity sm:grid-cols-3 sm:gap-4 xl:grid-cols-4 ${loading ? "opacity-60" : ""}`}>
                {files.map((f) => (
                  <FileCard key={f.id} file={f} onError={setActionError} />
                ))}
              </ul>
            ) : (
              <ul className={`flex flex-col transition-opacity ${loading ? "opacity-60" : ""}`}>
                {files.map((f) => (
                  <FileRow key={f.id} file={f} showFolder={filtering} onError={setActionError} />
                ))}
              </ul>
            )}
            {files.length < total && (
              <div className="flex justify-center pt-3">
                <Button variant="ghost" onClick={loadMore} disabled={loadingMore}>
                  {loadingMore && <Loader2 size={16} className="animate-spin" aria-hidden="true" />}
                  Afficher plus ({total - files.length} restant{total - files.length > 1 ? "s" : ""})
                </Button>
              </div>
            )}
          </>
        )}
      </Card>
    </div>
  );
}
