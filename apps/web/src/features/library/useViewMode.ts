import { useCallback, useState } from "react";

export type ViewMode = "list" | "grid";
const KEY = "catalogue.library.view";

// Mode d'affichage de la bibliothèque (liste ou grille), mémorisé dans le navigateur.
// Le stockage du navigateur peut être indisponible (navigation privée) : on retombe alors sur la grille.
export function useViewMode(): [ViewMode, (mode: ViewMode) => void] {
  const [mode, setModeState] = useState<ViewMode>(() => {
    try {
      return localStorage.getItem(KEY) === "list" ? "list" : "grid";
    } catch {
      return "grid";
    }
  });
  const setMode = useCallback((next: ViewMode) => {
    setModeState(next);
    try {
      localStorage.setItem(KEY, next);
    } catch {
      /* sans conséquence : le choix vaut pour cette visite */
    }
  }, []);
  return [mode, setMode];
}

export const COLUMN_CHOICES = [3, 4, 5, 6] as const;
export type Columns = (typeof COLUMN_CHOICES)[number];
const COLUMNS_KEY = "catalogue.library.columns";

// Nombre de fichiers par ligne en grille (ordinateur) : 4 par défaut, mémorisé dans le navigateur.
export function useColumns(): [Columns, (n: Columns) => void] {
  const [cols, setColsState] = useState<Columns>(() => {
    try {
      const n = Number(localStorage.getItem(COLUMNS_KEY));
      return (COLUMN_CHOICES as readonly number[]).includes(n) ? (n as Columns) : 4;
    } catch {
      return 4;
    }
  });
  const setCols = useCallback((next: Columns) => {
    setColsState(next);
    try {
      localStorage.setItem(COLUMNS_KEY, String(next));
    } catch {
      /* sans conséquence : le choix vaut pour cette visite */
    }
  }, []);
  return [cols, setCols];
}
