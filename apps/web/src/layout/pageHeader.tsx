import { createContext, useContext, useEffect, useMemo, useState, type ReactNode } from "react";

// Sous-titre affiché sous le titre de la page, dans l'en-tête. Une page le précise avec usePageSubtitle.
const Ctx = createContext<{ subtitle: string | null; setSubtitle: (s: string | null) => void }>({ subtitle: null, setSubtitle: () => {} });

export function PageHeaderProvider({ children }: { children: ReactNode }) {
  const [subtitle, setSubtitle] = useState<string | null>(null);
  const value = useMemo(() => ({ subtitle, setSubtitle }), [subtitle]);
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export const usePageHeader = () => useContext(Ctx);

export function usePageSubtitle(text: string | null) {
  const { setSubtitle } = useContext(Ctx);
  useEffect(() => {
    setSubtitle(text);
    return () => setSubtitle(null);
  }, [text, setSubtitle]);
}
