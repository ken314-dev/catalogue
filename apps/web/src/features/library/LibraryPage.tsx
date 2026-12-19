import { useCallback, useEffect, useMemo, useRef, useState, type CSSProperties } from "react";
import { createPortal } from "react-dom";
import { useSearchParams } from "react-router-dom";
import { AlertCircle, ArrowDownUp, Check, ChevronDown, FileSearch, ListFilter, Loader2, X } from "lucide-react";
import { ApiError } from "../../core/api";
import { Button } from "../../core/ui/Button";
import { Dropdown } from "../../core/ui/Dropdown";
import { usePageSubtitle, useHeaderSlot } from "../../layout/pageHeader";
import { getEvent, getTheme, listCategories, type CatalogEvent, type Category, type Theme } from "../catalog";
import { AddFileButton, bulkFiles, FileCard, FileRow, listFiles, updateFile, useFilesVersion, useNotifyFilesChanged, type FileExplorer, type FileRecord, type FileSort, type KindCounts } from "../files";
import { deepFileCount, deleteFolder, pathLabel, updateFolder, useFolders, type Folder } from "../folders";
import { restoreFile } from "../trash";
import { useUser } from "../auth";
import { endDrag, startDrag, type DragPayload } from "./dragState";
import { ExplorerDialogs, type ExplorerActions, type ExplorerDialog } from "./ExplorerDialogs";
import { FolderPanel } from "./FolderPanel";
import { KindTabs } from "./KindTabs";
import { SelectionBar } from "./SelectionBar";
import { LibraryFilters } from "./LibraryFilters";
import { ColumnsPicker } from "./ColumnsPicker";
import { useColumns, useViewMode } from "./useViewMode";
import { ViewToggle } from "./ViewToggle";
import { emptyState, hasCriteria, readState, toApiFilters, toSearchParams, type LibraryState } from "./libraryParams";

const PAGE_SIZE = 24;
const SORT_LABELS: Record<FileSort, { short: string; long: string }> = {
  recent: { short: "Récents", long: "Ajoutés récemment" },
  title: { short: "Titre", long: "Titre, de A à Z" },
  date: { short: "Date", long: "Date du document" },
};

// Vrai à partir de la largeur « ordinateur » (celle où le menu latéral apparaît).
function useDesktop() {
  const query = "(min-width: 1024px)";
  const [on, setOn] = useState(() => typeof window !== "undefined" && window.matchMedia(query).matches);
  useEffect(() => {
    const m = window.matchMedia(query);
    const h = () => setOn(m.matches);
    m.addEventListener("change", h);
    return () => m.removeEventListener("change", h);
  }, []);
  return on;
}

// Bibliothèque : le volet des dossiers à gauche ; à droite, onglets par type, filtres, tri, et les fichiers en grille ou en liste.
// La recherche (champ de l'en-tête), le dossier choisi et les filtres se combinent : tout vit dans l'adresse de la page.
export function LibraryPage() {
  const user = useUser();
  const canEdit = user.role !== "reader";
  const [params, setParams] = useSearchParams();
  const state = useMemo(() => readState(params), [params]);
  const version = useFilesVersion();
  const { folders, unfiled, loaded: foldersLoaded, failed: foldersFailed, reload: reloadFolders } = useFolders(version);

  const [categories, setCategories] = useState<Category[]>([]);
  const [names, setNames] = useState<Record<string, string>>({});
  const remember = useCallback((id: string, name: string) => setNames((m) => (m[id] === name ? m : { ...m, [id]: name })), []);

  const [view, setView] = useViewMode();
  const [columns, setColumns] = useColumns();
  const [files, setFiles] = useState<FileRecord[]>([]);
  const [total, setTotal] = useState(0);
  const [counts, setCounts] = useState<KindCounts | null>(null);
  const [loading, setLoading] = useState(true);
  const [loadingMore, setLoadingMore] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);

  // Sur ordinateur, la barre d'outils (onglets, tri, affichage, Ajouter, bouton Filtres) est logée dans l'en-tête : les fichiers commencent
  // ainsi à la même hauteur que le volet des dossiers. La rangée des filtres se déplie sous la barre, à la demande.
  const desktop = useDesktop();
  const slot = useHeaderSlot(desktop);
  const inHeader = desktop && !!slot;
  const [filtersOpen, setFiltersOpen] = useState(false);

  const apiFilters = useMemo(() => toApiFilters(state), [state]);
  const requestKey = JSON.stringify([apiFilters, state.sort, version]);

  // ----- Explorateur : sélection, fenêtres, messages -----
  const changed = useNotifyFilesChanged();
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [dialog, setDialog] = useState<ExplorerDialog | null>(null);
  const [status, setStatus] = useState<{ text: string; undo?: () => Promise<void> } | null>(null);
  const canManageFile = (f: FileRecord) => user.role === "admin" || (user.role === "contributor" && f.uploadedBy === user.id);
  const message = (err: unknown, fallback: string) => (err instanceof ApiError ? err.message : fallback);
  const plural = (n: number, one: string, many: string) => `${n} ${n > 1 ? many : one}`;
  const where = (id: string | null) => (id ? `« ${pathLabel(folders, id) || "Dossier"} »` : "« Sans dossier »");

  useEffect(() => setSelected(new Set()), [requestKey]);
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && setSelected((s) => (s.size > 0 ? new Set() : s));
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);
  useEffect(() => {
    if (!status) return;
    const t = window.setTimeout(() => setStatus(null), 9000);
    return () => window.clearTimeout(t);
  }, [status]);

  const toggle = (id: string) =>
    setSelected((s) => {
      const next = new Set(s);
      if (!next.delete(id)) next.add(id);
      return next;
    });

  async function moveFiles(ids: string[], folderId: string | null) {
    const r = await bulkFiles(ids, "move", folderId);
    setSelected(new Set());
    changed();
    setStatus({ text: `${plural(r.done, "fichier déplacé", "fichiers déplacés")} vers ${where(folderId)}.${r.skipped > 0 ? ` ${plural(r.skipped, "ignoré", "ignorés")} (ajouté par quelqu'un d'autre).` : ""}` });
  }

  async function trashFiles(ids: string[], label: string) {
    const r = await bulkFiles(ids, "trash");
    setSelected(new Set());
    changed();
    setStatus({
      text: r.done > 0 ? `${label} mis à la corbeille.${r.skipped > 0 ? ` ${plural(r.skipped, "ignoré", "ignorés")} (ajouté par quelqu'un d'autre).` : ""}` : "Rien n'a été supprimé : ces fichiers ont été ajoutés par quelqu'un d'autre.",
      undo:
        r.done > 0
          ? async () => {
              await Promise.all(ids.map((id) => restoreFile(id).catch(() => undefined)));
              setStatus(null);
              changed();
            }
          : undefined,
    });
  }

  const actions: ExplorerActions = {
    renameFile: async (id, title) => {
      await updateFile(id, { title });
      changed();
      setStatus({ text: "Fichier renommé." });
    },
    moveFiles,
    renameFolder: async (id, name) => {
      await updateFolder(id, { name });
      changed();
      setStatus({ text: "Dossier renommé." });
    },
    moveFolder: async (id, parentId) => {
      await updateFolder(id, { parentId });
      changed();
      setStatus({ text: `Dossier déplacé vers ${parentId ? where(parentId) : "la racine"}.` });
    },
    deleteFolder: async (folder: Folder) => {
      const r = await deleteFolder(folder.id);
      changed();
      setStatus({ text: `Dossier « ${folder.name} » supprimé.${r.trashedFiles > 0 ? ` ${plural(r.trashedFiles, "fichier est", "fichiers sont")} à la corbeille.` : ""}` });
    },
  };

  // Glisser-déposer : un fichier (ou la sélection) ou un dossier lâché sur un dossier du volet.
  function dropOn(targetId: string | null, payload: DragPayload) {
    const run = payload.type === "files" ? moveFiles(payload.ids, targetId) : actions.moveFolder(payload.id, targetId);
    run.catch((err) => setActionError(message(err, "Le déplacement a échoué.")));
  }

  const explorerFor = (f: FileRecord): FileExplorer => {
    const isSelected = selected.has(f.id);
    return {
      selecting: selected.size > 0,
      selected: isSelected,
      onToggle: () => toggle(f.id),
      canManage: canManageFile(f),
      onRename: () => setDialog({ kind: "renameFile", file: f }),
      onMove: () => setDialog({ kind: "moveFiles", ids: [f.id], label: `« ${f.title} »`, currentFolderId: f.folder?.id ?? null }),
      onTrash: () => void trashFiles([f.id], `« ${f.title} »`).catch((err) => setActionError(message(err, "La mise à la corbeille a échoué."))),
      onDragStart: (e) => startDrag(e, { type: "files", ids: isSelected ? [...selected] : [f.id] }),
      onDragEnd: endDrag,
    };
  };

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

  // Dossier de l'adresse qui n'existe plus : retour à « Tous les fichiers ».
  useEffect(() => {
    if (foldersLoaded && state.folder && state.folder !== "root" && !folders.some((f) => f.id === state.folder)) update({ folder: null }, true);
  }, [foldersLoaded, folders, state.folder, update]);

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
        setCounts(r.counts);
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
      setCounts(r.counts);
    } catch (err) {
      setActionError(err instanceof ApiError ? err.message : "Impossible de charger la suite.");
    } finally {
      setLoadingMore(false);
    }
  }

  const folderLabel = state.folder === "root" ? "Sans dossier" : state.folder ? (pathLabel(folders, state.folder) || "Dossier") : "Tous les fichiers";
  usePageSubtitle(folderLabel);

  const criteria = hasCriteria(state);
  const filterCount = [state.categoryId, state.themeId, state.eventId, state.from || state.to].filter(Boolean).length;
  const clearFilters = () => update({ ...emptyState, folder: state.folder, sort: state.sort });
  const libraryEmpty = !criteria && !state.folder && !loading && total === 0 && foldersLoaded;
  const addFolderId = state.folder && state.folder !== "root" ? state.folder : null;

  const toolbar = (
        <div className={inHeader ? "flex min-w-0 flex-wrap items-center justify-end gap-x-2.5 gap-y-2" : "flex flex-wrap items-center justify-between gap-3"}>
          <KindTabs value={state.kind} counts={counts} onChange={(kind) => update({ kind })} compact={inHeader} />
          <div className="flex items-center gap-3">
            <Dropdown
              align="right"
              panelClassName="w-56"
              button={({ open, toggle, panelId }) => (
                <button type="button" onClick={toggle} aria-expanded={open} aria-controls={panelId} className="flex items-center gap-2 text-sm text-muted transition-colors hover:text-text">
                  {inHeader ? <ArrowDownUp size={14} strokeWidth={2} aria-hidden="true" /> : "Trier : "}
                  <span className={inHeader ? "sr-only 2xl:not-sr-only" : ""}>{SORT_LABELS[state.sort].short}</span>
                  <ChevronDown size={14} strokeWidth={2} className={`transition-transform ${open ? "rotate-180" : ""}`} aria-hidden="true" />
                </button>
              )}
            >
              {(close) => (
                <ul className="flex flex-col gap-0.5">
                  {(Object.keys(SORT_LABELS) as FileSort[]).map((s) => (
                    <li key={s}>
                      <button type="button" onClick={() => { update({ sort: s }); close(); }} className="flex w-full items-center justify-between rounded-xl px-3 py-2 text-left text-sm hover:bg-surface2">
                        {SORT_LABELS[s].long}
                        {state.sort === s && <Check size={16} strokeWidth={2} aria-hidden="true" />}
                      </button>
                    </li>
                  ))}
                </ul>
              )}
            </Dropdown>
            <ViewToggle value={view} onChange={setView} />
            {view === "grid" && desktop && <ColumnsPicker value={columns} onChange={setColumns} />}
            {inHeader && (
              <button type="button" onClick={() => setFiltersOpen((o) => !o)} aria-expanded={filtersOpen} aria-label="Filtres" title="Filtres" className={`inline-flex items-center gap-2 whitespace-nowrap rounded-xl border px-3 py-2.5 2xl:px-3.5 text-sm font-medium transition-colors hover:bg-surface2 ${filtersOpen || filterCount > 0 ? "border-text text-text" : "border-border text-muted hover:text-text"}`}>
                <ListFilter size={16} strokeWidth={2} aria-hidden="true" />
                <span className="hidden 2xl:inline">Filtres</span>
                {filterCount > 0 && <span className="flex h-5 min-w-5 items-center justify-center rounded-full bg-text px-1 text-[11px] font-bold text-bg">{filterCount}</span>}
              </button>
            )}
            <AddFileButton folderId={addFolderId} label="Ajouter" />
          </div>
        </div>
  );

  return (
    <div className="flex flex-wrap items-start gap-5 lg:min-h-0 lg:flex-1 lg:flex-nowrap">
      <FolderPanel folders={folders} unfiled={unfiled} selected={state.folder} canEdit={canEdit} onSelect={(id) => update({ folder: id })}
        onReload={reloadFolders}
        deepCount={(id) => deepFileCount(folders, id)}
        actions={{ onRename: (folder) => setDialog({ kind: "renameFolder", folder }), onMove: (folder) => setDialog({ kind: "moveFolder", folder }), onDelete: user.role === "admin" ? (folder) => setDialog({ kind: "deleteFolder", folder }) : undefined, onDrop: dropOn }}
      />

      <section className="flex min-w-0 flex-[1_1_480px] flex-col gap-4 lg:h-full lg:min-h-0">
        {foldersFailed && (
          <p role="alert" className="text-sm text-bad">
            Les dossiers n'ont pas pu être chargés.{" "}
            <button type="button" onClick={() => void reloadFolders()} className="font-semibold underline">
              Réessayer
            </button>
          </p>
        )}

        {inHeader && slot ? createPortal(toolbar, slot) : toolbar}

        {(!inHeader || filtersOpen) && (
        <LibraryFilters
          state={state}
          categories={categories}
          eventLabel={state.eventId ? (names[state.eventId] ?? "Événement") : null}
          themeLabel={state.themeId ? (names[state.themeId] ?? "Thème") : null}
          onChange={update}
          onPickEvent={(e: CatalogEvent) => {
            remember(e.id, e.name);
            update({ eventId: e.id });
          }}
          onPickTheme={(t: Theme) => {
            remember(t.id, t.name);
            update({ themeId: t.id });
          }}
          onClearAll={clearFilters}
          canClear={criteria}
        />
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

        {status && (
          <div role="status" className="flex items-center gap-3 rounded-2xl border border-border bg-surface px-4 py-3 text-sm shadow-card">
            <Check size={18} strokeWidth={2} className="shrink-0 text-accent-text" aria-hidden="true" />
            <span className="flex-1">{status.text}</span>
            {status.undo && (
              <button type="button" onClick={() => void status.undo?.().catch((err) => setActionError(message(err, "L'annulation a échoué.")))} className="shrink-0 font-semibold text-accent-text underline">
                Annuler
              </button>
            )}
            <button type="button" onClick={() => setStatus(null)} aria-label="Fermer le message" className="shrink-0 text-muted">
              <X size={16} aria-hidden="true" />
            </button>
          </div>
        )}

        <div aria-busy={loading} className="lg:-mx-2 lg:min-h-0 lg:flex-1 lg:overflow-y-auto lg:px-2 lg:-mt-1 lg:pb-2 lg:pt-1 lg:[scrollbar-width:thin]">
          {error ? (
            <div role="alert" className="flex flex-col items-start gap-3 rounded-[22px] border border-border bg-surface p-5 shadow-card">
              <p className="text-sm text-bad">{error}</p>
              <Button variant="ghost" onClick={() => update({})}>
                Réessayer
              </Button>
            </div>
          ) : loading && files.length === 0 ? (
            view === "grid" ? (
              <ul style={{ "--cols": columns } as CSSProperties} className="flex flex-wrap gap-4 lg:grid lg:grid-cols-[repeat(var(--cols),minmax(0,1fr))]" aria-label="Chargement">
                {[0, 1, 2, 3, 4, 5].map((i) => (
                  <li key={i} className="h-[214px] max-w-[290px] flex-[1_1_calc(50%-8px)] animate-pulse sm:flex-[1_1_200px] lg:max-w-none rounded-[20px] border border-border bg-surface" />
                ))}
              </ul>
            ) : (
              <ul className="flex flex-col gap-3 rounded-[22px] border border-border bg-surface p-4 shadow-card" aria-label="Chargement">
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
            )
          ) : files.length === 0 ? (
            <div className="flex flex-col items-center gap-3 rounded-[22px] border border-border bg-surface px-4 py-10 text-center shadow-card">
              <span className="flex h-14 w-14 items-center justify-center rounded-full bg-surface2 text-faint">
                <FileSearch size={26} strokeWidth={1.5} aria-hidden="true" />
              </span>
              <p className="font-semibold">{criteria ? "Aucun fichier ne correspond" : libraryEmpty ? "Ta bibliothèque est vide" : "Ce dossier ne contient pas encore de fichier"}</p>
              <p className="max-w-sm text-sm text-muted">{criteria ? "Essaie d'autres mots ou retire un filtre." : canEdit ? "Ajoute un fichier ou crée un dossier pour commencer à classer." : "Les fichiers ajoutés apparaîtront ici."}</p>
              {criteria && (
                <Button variant="ghost" onClick={clearFilters}>
                  Effacer les filtres
                </Button>
              )}
            </div>
          ) : (
            <>
              {view === "grid" ? (
                <ul style={{ "--cols": columns } as CSSProperties} className={`rise flex flex-wrap ${columns >= 5 ? "gap-3" : "gap-4"} transition-opacity lg:grid lg:grid-cols-[repeat(var(--cols),minmax(0,1fr))] ${loading ? "opacity-60" : ""}`}>
                  {files.map((f) => (
                    <FileCard key={f.id} file={f} columns={desktop ? columns : undefined} onError={setActionError} explorer={canEdit ? explorerFor(f) : undefined} />
                  ))}
                </ul>
              ) : (
                <ul className={`flex flex-col rounded-[22px] border border-border bg-surface px-3.5 py-2 shadow-card transition-opacity ${loading ? "opacity-60" : ""}`}>
                  {files.map((f) => (
                    <FileRow key={f.id} file={f} onError={setActionError} explorer={canEdit ? explorerFor(f) : undefined} />
                  ))}
                </ul>
              )}
              {files.length < total && (
                <div className="flex justify-center pt-4">
                  <Button variant="ghost" onClick={loadMore} disabled={loadingMore}>
                    {loadingMore && <Loader2 size={16} className="animate-spin" aria-hidden="true" />}
                    Afficher plus ({total - files.length} restant{total - files.length > 1 ? "s" : ""})
                  </Button>
                </div>
              )}
            </>
          )}
        </div>
      </section>

      <ExplorerDialogs dialog={dialog} folders={folders} actions={actions} onClose={() => setDialog(null)} />
      <SelectionBar
        count={selected.size}
        total={files.filter(canManageFile).length}
        onMove={() => {
          const homes = new Set(files.filter((f) => selected.has(f.id)).map((f) => f.folder?.id ?? null));
          setDialog({ kind: "moveFiles", ids: [...selected], label: plural(selected.size, "fichier", "fichiers"), currentFolderId: homes.size === 1 ? [...homes][0] : undefined });
        }}
        onTrash={() => void trashFiles([...selected], plural(selected.size, "fichier", "fichiers")).catch((err) => setActionError(message(err, "La mise à la corbeille a échoué.")))}
        onSelectAll={() => setSelected(new Set(files.filter(canManageFile).map((f) => f.id)))}
        onClear={() => setSelected(new Set())}
      />
    </div>
  );
}
