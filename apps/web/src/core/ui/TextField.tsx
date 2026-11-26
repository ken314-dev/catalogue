import type { InputHTMLAttributes, ReactNode } from "react";
import type { LucideIcon } from "lucide-react";

// Champ de saisie avec étiquette, icône à gauche et bouton facultatif à droite.
export function TextField({ label, icon: Icon, trailing, id, ...props }: { label: string; icon: LucideIcon; trailing?: ReactNode } & InputHTMLAttributes<HTMLInputElement> & { id: string }) {
  return (
    <div className="flex flex-col gap-2">
      <label htmlFor={id} className="text-sm font-semibold">
        {label}
      </label>
      <div className="flex h-12 items-center gap-3 rounded-2xl border border-border bg-surface2 px-4 transition-shadow focus-within:border-accent focus-within:shadow-[0_0_0_4px_color-mix(in_srgb,var(--accent)_20%,transparent)]">
        <Icon size={19} strokeWidth={1.75} className="shrink-0 text-faint" aria-hidden="true" />
        <input id={id} className="h-full min-w-0 flex-1 bg-transparent text-[15px] text-text outline-none placeholder:text-faint" {...props} />
        {trailing}
      </div>
    </div>
  );
}
