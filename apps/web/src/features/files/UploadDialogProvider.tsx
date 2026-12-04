import { createContext, useCallback, useContext, useMemo, useState, type ReactNode } from "react";
import { UploadDialog } from "./UploadDialog";

type OpenOptions = { folderId?: string | null };
const UploadDialogContext = createContext<{ open: (options?: OpenOptions) => void; version: number; changed: () => void } | null>(null);

// Place la fenêtre d'ajout de fichier une seule fois pour tout le site ; n'importe quel bouton peut l'ouvrir.
// `version` augmente à chaque fichier ajouté, déplacé ou supprimé (`changed`) : les pages qui affichent des fichiers ou des dossiers s'en servent pour se rafraîchir.
export function UploadDialogProvider({ children }: { children: ReactNode }) {
  const [isOpen, setIsOpen] = useState(false);
  const [defaultFolderId, setDefaultFolderId] = useState<string | null>(null);
  const [version, setVersion] = useState(0);
  const open = useCallback((options?: OpenOptions) => {
    setDefaultFolderId(options?.folderId ?? null);
    setIsOpen(true);
  }, []);
  const close = useCallback(() => setIsOpen(false), []);
  const uploaded = useCallback(() => setVersion((v) => v + 1), []);
  const value = useMemo(() => ({ open, version, changed: uploaded }), [open, version, uploaded]);
  return (
    <UploadDialogContext.Provider value={value}>
      {children}
      <UploadDialog open={isOpen} onClose={close} defaultFolderId={defaultFolderId} onUploaded={uploaded} />
    </UploadDialogContext.Provider>
  );
}

export function useUploadDialog() {
  const ctx = useContext(UploadDialogContext);
  if (!ctx) throw new Error("useUploadDialog doit être utilisé dans un UploadDialogProvider");
  return ctx;
}

// Compteur qui change à chaque fichier ajouté (pour rafraîchir une liste).
export const useFilesVersion = () => useUploadDialog().version;

// À appeler après avoir déplacé, renommé ou supprimé des fichiers ou des dossiers : la bibliothèque et l'accueil se rechargent.
export const useNotifyFilesChanged = () => useUploadDialog().changed;
