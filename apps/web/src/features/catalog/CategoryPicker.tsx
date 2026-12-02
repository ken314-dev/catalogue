import { useEffect, useState } from "react";
import { motion } from "motion/react";
import { Check } from "lucide-react";
import { listCategories } from "./catalogApi";
import type { Category } from "./types";

// Choix de la catégorie : une seule, parmi celles créées par l'administrateur.
export function CategoryPicker({ value, onChange, error, disabled }: { value: string | null; onChange: (id: string) => void; error?: string | null; disabled?: boolean }) {
  const [categories, setCategories] = useState<Category[] | null>(null);
  const [failed, setFailed] = useState(false);

  function load() {
    setFailed(false);
    listCategories().then(setCategories, () => setFailed(true));
  }
  useEffect(load, []);

  return (
    <div className="flex flex-col gap-2">
      <span id="category-label" className="text-sm font-semibold">
        Catégorie
      </span>
      <div role="group" aria-labelledby="category-label" aria-describedby={error ? "category-error" : undefined} className="flex flex-wrap gap-2">
        {categories === null && !failed && [0, 1, 2, 3].map((i) => <span key={i} className="h-9 w-24 animate-pulse rounded-full bg-surface2" />)}
        {categories?.map((c) => {
          const on = value === c.id;
          return (
            <motion.button
              key={c.id}
              id={`category-${c.id}`}
              type="button"
              aria-pressed={on}
              disabled={disabled}
              whileTap={{ scale: 0.96 }}
              onClick={() => onChange(c.id)}
              className={`inline-flex h-9 items-center gap-2 rounded-full border px-3.5 text-sm font-medium transition-colors disabled:opacity-60 ${on ? "border-text bg-surface2 text-text" : "border-border text-muted hover:border-muted hover:text-text"}`}
            >
              {on ? <Check size={15} strokeWidth={2.5} aria-hidden="true" /> : <span className="h-2.5 w-2.5 rounded-full" style={{ background: c.color }} aria-hidden="true" />}
              {c.name}
            </motion.button>
          );
        })}
      </div>
      {failed && (
        <p role="alert" className="text-sm text-bad">
          Les catégories n'ont pas pu être chargées.{" "}
          <button type="button" onClick={load} className="font-semibold underline">
            Réessayer
          </button>
        </p>
      )}
      {error && (
        <p id="category-error" role="alert" className="text-sm text-bad">
          {error}
        </p>
      )}
    </div>
  );
}
