import { useCallback, useState } from "react";

export type ViewMode = "list" | "grid";
const KEY = "catalogue.library.view";

// Mode d'affichage de la bibliothèque (liste ou grille), mémorisé dans le navigateur.
// Le stockage du navigateur peut être indisponible (navigation privée) : on retombe alors sur la liste.
export function useViewMode(): [ViewMode, (mode: ViewMode) => void] {
  const [mode, setModeState] = useState<ViewMode>(() => {
    try {
      return localStorage.getItem(KEY) === "grid" ? "grid" : "list";
    } catch {
      return "list";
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
