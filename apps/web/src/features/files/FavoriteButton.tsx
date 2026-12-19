import { useEffect, useRef, useState, type CSSProperties } from "react";
import { Star } from "lucide-react";
import { setFavorite } from "./filesApi";
import { useNotifyFilesChanged } from "./UploadDialogProvider";

// Favori d'un fichier pour la personne connectée : l'étoile change tout de suite, puis l'API enregistre (retour en arrière si elle refuse).
// Les listes se rechargent ensuite (la page Favoris perd le fichier retiré).
export function useFavorite(file: { id: string; favorite: boolean } | null, onError?: (message: string) => void) {
  const notify = useNotifyFilesChanged();
  const [favorite, setFavoriteState] = useState(file?.favorite ?? false);
  const busy = useRef(false);
  useEffect(() => setFavoriteState(file?.favorite ?? false), [file?.id, file?.favorite]);

  async function toggle() {
    if (!file || busy.current) return;
    const next = !favorite;
    busy.current = true;
    setFavoriteState(next);
    try {
      await setFavorite(file.id, next);
      notify();
    } catch {
      setFavoriteState(!next);
      onError?.(next ? "Impossible d'ajouter aux favoris." : "Impossible de retirer des favoris.");
    } finally {
      busy.current = false;
    }
  }
  return { favorite, toggle };
}

// L'étoile : pleine (couleur d'accent) quand le fichier est en favori.
export function FavoriteButton({ favorite, onToggle, title, className = "", style }: { favorite: boolean; onToggle: () => void; title: string; className?: string; style?: CSSProperties }) {
  return (
    <button type="button" style={style} onClick={onToggle} aria-pressed={favorite} aria-label={favorite ? `Retirer ${title} des favoris` : `Ajouter ${title} aux favoris`} className={`flex items-center justify-center rounded-full transition-colors ${className}`}>
      <Star size={16} strokeWidth={1.75} aria-hidden="true" className={favorite ? "fill-accent text-accent" : "text-muted"} />
    </button>
  );
}
