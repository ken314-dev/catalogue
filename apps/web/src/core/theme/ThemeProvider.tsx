import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from "react";
import { MotionConfig } from "motion/react";
import { DEFAULT_THEME, THEMES, THEME_IDS, type MotionPref, type ThemeId } from "./themes";

type ThemeContextValue = { theme: ThemeId; setTheme: (t: ThemeId) => void; motion: MotionPref; setMotion: (m: MotionPref) => void };

const ThemeContext = createContext<ThemeContextValue | null>(null);

function readInitialTheme(): ThemeId {
  const current = document.documentElement.getAttribute("data-theme") as ThemeId | null;
  return current && THEME_IDS.includes(current) ? current : DEFAULT_THEME;
}

function readInitialMotion(): MotionPref {
  return document.documentElement.getAttribute("data-motion") === "reduced" ? "reduced" : "auto";
}

function remember(key: string, value: string) {
  try {
    localStorage.setItem(key, value);
  } catch {
    // stockage indisponible : le réglage reste valable pour la session
  }
}

// Thème de couleur et réglage d'animation, mémorisés dans le navigateur. index.html les applique avant l'affichage (pas de flash).
export function ThemeProvider({ children }: { children: ReactNode }) {
  const [theme, setThemeState] = useState<ThemeId>(readInitialTheme);
  const [motion, setMotionState] = useState<MotionPref>(readInitialMotion);

  useEffect(() => {
    document.documentElement.setAttribute("data-theme", theme);
    remember("theme", theme);
    // Couleur de la barre du navigateur sur téléphone.
    const bar = THEMES.find((t) => t.id === theme)?.barColor;
    if (bar) document.querySelector('meta[name="theme-color"]')?.setAttribute("content", bar);
  }, [theme]);

  useEffect(() => {
    document.documentElement.setAttribute("data-motion", motion);
    remember("motion", motion);
  }, [motion]);

  const setTheme = useCallback((t: ThemeId) => setThemeState(t), []);
  const setMotion = useCallback((m: MotionPref) => setMotionState(m), []);
  const value = useMemo(() => ({ theme, setTheme, motion, setMotion }), [theme, setTheme, motion, setMotion]);

  return (
    <ThemeContext.Provider value={value}>
      {/* "user" : respecte le réglage du système ; "always" : coupe aussi les animations si la personne l'a demandé ici. */}
      <MotionConfig reducedMotion={motion === "reduced" ? "always" : "user"}>{children}</MotionConfig>
    </ThemeContext.Provider>
  );
}

export function useTheme(): ThemeContextValue {
  const ctx = useContext(ThemeContext);
  if (!ctx) throw new Error("useTheme doit être utilisé dans un ThemeProvider");
  return ctx;
}
