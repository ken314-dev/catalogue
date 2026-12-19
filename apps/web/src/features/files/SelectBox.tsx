import type { CSSProperties } from "react";
import { Check } from "lucide-react";

// Case ronde de sélection d'un fichier. Visible au survol (toujours sur écran tactile), et dès que des fichiers sont sélectionnés.
export function SelectBox({ checked, visible, label, onToggle, className = "", style }: { checked: boolean; visible: boolean; label: string; onToggle: () => void; className?: string; style?: CSSProperties }) {
  return (
    <button
      type="button"
      style={style}
      role="checkbox"
      aria-checked={checked}
      aria-label={label}
      onClick={(e) => {
        e.stopPropagation();
        onToggle();
      }}
      className={`flex h-6 w-6 items-center justify-center rounded-full border-2 transition-opacity focus-visible:opacity-100 group-hover:opacity-100 [@media(hover:none)]:opacity-100 ${checked ? "border-accent bg-accent text-white" : "border-muted bg-surface/90 text-transparent"} ${visible || checked ? "opacity-100" : "opacity-0"} ${className}`}
    >
      <Check size={14} strokeWidth={3} aria-hidden="true" />
    </button>
  );
}
