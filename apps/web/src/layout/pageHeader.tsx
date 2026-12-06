import { createContext, useContext, useEffect, useMemo, useState, type ReactNode } from "react";

// Ce qu'une page peut préciser dans l'en-tête : un sous-titre sous le titre (usePageSubtitle), ou, pour la page d'un fichier,
// son propre titre et un lien de retour au-dessus (usePageTitle).
export type BackLink = { to: string; label: string };
type HeaderState = { subtitle: string | null; title: string | null; back: BackLink | null };
const EMPTY: HeaderState = { subtitle: null, title: null, back: null };

const Ctx = createContext<{ state: HeaderState; patch: (p: Partial<HeaderState>) => void }>({ state: EMPTY, patch: () => {} });

export function PageHeaderProvider({ children }: { children: ReactNode }) {
  const [state, setState] = useState<HeaderState>(EMPTY);
  const value = useMemo(() => ({ state, patch: (p: Partial<HeaderState>) => setState((s) => ({ ...s, ...p })) }), [state]);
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
