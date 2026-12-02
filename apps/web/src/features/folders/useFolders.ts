import { useCallback, useEffect, useState } from "react";
import { listFolders } from "./foldersApi";
import type { Folder } from "./types";

// Charge la liste des dossiers, et la recharge quand `refreshKey` change (par exemple après un ajout de fichier).
export function useFolders(refreshKey = 0) {
  const [folders, setFolders] = useState<Folder[]>([]);
  const [loaded, setLoaded] = useState(false);
  const [failed, setFailed] = useState(false);

  const reload = useCallback(() => {
    setFailed(false);
    return listFolders().then(
      (list) => {
        setFolders(list);
        setLoaded(true);
      },
      () => setFailed(true),
    );
  }, []);

  useEffect(() => {
    void reload();
  }, [reload, refreshKey]);

  return { folders, loaded, failed, reload };
}
