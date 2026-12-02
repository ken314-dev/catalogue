import { useEffect, useState } from "react";
import { AnimatePresence, motion } from "motion/react";
import { Sparkles, Tag, X } from "lucide-react";
import { SearchPicker } from "../../core/ui/SearchPicker";
import { createTheme, searchThemes, suggestThemes } from "./catalogApi";
import type { Theme, ThemeSuggestion } from "./types";

export const MAX_THEMES = 10;

// Choix des thèmes (plusieurs possibles). Des thèmes déjà utilisés sont proposés d'après le titre et la description.
export function ThemePicker({ selected, onChange, contextText, disabled }: { selected: Theme[]; onChange: (themes: Theme[]) => void; contextText: string; disabled?: boolean }) {
  const [suggestions, setSuggestions] = useState<ThemeSuggestion[]>([]);
  const full = selected.length >= MAX_THEMES;
  const add = (t: Theme): void => {
    if (!full && !selected.some((s) => s.id === t.id)) onChange([...selected, t]);
  };

  useEffect(() => {
    if (contextText.trim().length < 3) {
      setSuggestions([]);
      return;
    }
    let cancelled = false;
    const timer = setTimeout(() => {
      suggestThemes(contextText).then(
        (s) => !cancelled && setSuggestions(s),
        () => !cancelled && setSuggestions([]),
      );
    }, 500);
    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [contextText]);

  const proposed = suggestions.filter((s) => !selected.some((t) => t.id === s.id));

  return (
    <div className="flex flex-col gap-3">
      <SearchPicker<Theme>
        id="file-themes"
        label="Thèmes"
        hint="facultatif, plusieurs possibles"
        icon={Tag}
        placeholder={full ? `${MAX_THEMES} thèmes au maximum` : "Chercher ou ajouter un thème"}
        search={searchThemes}
        getLabel={(t) => t.name}
        getHint={(t) => (t.uses > 0 ? `${t.uses} fichier${t.uses > 1 ? "s" : ""}` : undefined)}
        onPick={add}
        onCreate={async (name) => add(await createTheme(name))}
        createLabel={(name) => `Créer le thème « ${name} »`}
        exclude={selected.map((t) => t.id)}
        maxLength={60}
        disabled={disabled || full}
      />

      {selected.length > 0 && (
        <ul className="flex flex-wrap gap-2" aria-label="Thèmes choisis">
          <AnimatePresence initial={false}>
            {selected.map((t) => (
              <motion.li key={t.id} layout initial={{ opacity: 0, scale: 0.9 }} animate={{ opacity: 1, scale: 1 }} exit={{ opacity: 0, scale: 0.9 }} transition={{ duration: 0.14 }} className="inline-flex h-8 items-center gap-1 rounded-full border border-border bg-surface2 pl-3 pr-1 text-sm font-medium">
                {t.name}
                <button type="button" disabled={disabled} aria-label={`Retirer le thème ${t.name}`} onClick={() => onChange(selected.filter((s) => s.id !== t.id))} className="flex h-6 w-6 items-center justify-center rounded-full text-muted hover:bg-border hover:text-text">
                  <X size={14} strokeWidth={2.25} aria-hidden="true" />
                </button>
              </motion.li>
            ))}
          </AnimatePresence>
        </ul>
      )}

      <AnimatePresence initial={false}>
        {proposed.length > 0 && !full && (
          <motion.div key="suggestions" initial={{ opacity: 0, height: 0 }} animate={{ opacity: 1, height: "auto" }} exit={{ opacity: 0, height: 0 }} transition={{ duration: 0.18 }} className="overflow-hidden">
            <p className="mb-2 flex items-center gap-1.5 text-sm text-muted">
              <Sparkles size={15} strokeWidth={1.75} className="text-accent-text" aria-hidden="true" />
              Thèmes suggérés d'après le titre et la description
            </p>
            <ul className="flex flex-wrap gap-2">
              {proposed.map((s) => (
                <li key={s.id}>
                  <button type="button" disabled={disabled} onClick={() => add(s)} className="inline-flex h-8 items-center rounded-full border border-dashed border-accent px-3 text-sm font-medium text-accent-text transition-colors hover:bg-surface2">
                    + {s.name}
                  </button>
                </li>
              ))}
            </ul>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
