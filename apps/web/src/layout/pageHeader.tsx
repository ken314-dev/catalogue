import { createContext, useContext, useEffect, useMemo, useState, type ReactNode } from "react";

// Une page peut aussi loger sa barre d'outils dans l'en-tête, à droite du titre (useHeaderSlot) : la Bibliothèque y met ses onglets, le tri et « Ajouter »,
// pour que ses fichiers commencent à la même hauteur que le volet des dossiers.

// Ce qu'une page peut préciser dans l'en-tête : un sous-titre sous le titre (usePageSubtitle), ou, pour la page d'un fichier,
// son propre titre et un lien de retour au-dessus (usePageTitle).
export type BackLink = { to: string; label: string };
type HeaderState = { subtitle: string | null; title: string | null; back: BackLink | null; toolbar: boolean };
const EMPTY: HeaderState = { subtitle: null, title: null, back: null, toolbar: false };

const Ctx = createContext<{ state: HeaderState; patch: (p: Partial<HeaderState>) => void; slot: HTMLElement | null; setSlot: (el: HTMLElement | null) => void }>({ state: EMPTY, patch: () => {}, slot: null, setSlot: () => {} });

export function PageHeaderProvider({ children }: { children: ReactNode }) {
  const [state, setState] = useState<HeaderState>(EMPTY);
  const [slot, setSlot] = useState<HTMLElement | null>(null);
  const value = useMemo(() => ({ state, slot, setSlot, patch: (p: Partial<HeaderState>) => setState((s) => ({ ...s, ...p })) }), [state, slot]);
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export const usePageHeader = () => useContext(Ctx).state;

export function usePageSubtitle(text: string | null) {
  const { patch } = useContext(Ctx);
  useEffect(() => {
    patch({ subtitle: text });
    return () => patch({ subtitle: null });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [text]);
}

// Titre de la page (à la place de celui du menu) et lien de retour ; `back` doit être stable d'un rendu à l'autre (ou null).
export function usePageTitle(title: string | null, back: BackLink | null) {
  const { patch } = useContext(Ctx);
  const backTo = back?.to ?? null;
  const backLabel = back?.label ?? null;
  useEffect(() => {
    patch({ title, back: backTo && backLabel ? { to: backTo, label: backLabel } : null });
    return () => patch({ title: null, back: null });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [title, backTo, backLabel]);
}

// Emplacement de l'en-tête (ordinateur) où une page peut envoyer sa barre d'outils avec un « portail ».
export function HeaderSlot({ className }: { className?: string }) {
  const { setSlot } = useContext(Ctx);
  return <div ref={setSlot} className={className} />;
}

// Renvoie l'emplacement (ou null tant qu'il n'est pas affiché) et signale à l'en-tête qu'il est occupé tant que `active` est vrai.
export function useHeaderSlot(active: boolean) {
  const { slot, patch } = useContext(Ctx);
  useEffect(() => {
    patch({ toolbar: active && !!slot });
    return () => patch({ toolbar: false });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [active, slot]);
  return slot;
}
