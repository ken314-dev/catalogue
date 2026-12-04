import { useCallback, useEffect, useState } from "react";
import { listFolders } from "./foldersApi";
import type { Folder } from "./types";

// Charge la liste des dossiers (et le nombre de fichiers sans dossier), et la recharge quand `refreshKey` change (par exemple après un ajout de fichier).
export function useFolders(refreshKey = 0) {
  const [folders, setFolders] = useState<Folder[]>([]);
  const [unfiled, setUnfiled] = useState(0);
  const [loaded, setLoaded] = useState(false);
  const [failed, setFailed] = useState(false);

  const reload = useCallback(() => {
    setFailed(false);
    return listFolders().then(
      (r) => {
        setFolders(r.folders);
        setUnfiled(r.unfiled);
        setLoaded(true);
      },
      () => setFailed(true),
    );
  }, []);

  useEffect(() => {
    void reload();
  }, [reload, refreshKey]);

  return { folders, unfiled, loaded, failed, reload };
}
