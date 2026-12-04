import { useId } from "react";
import { APP_NAME } from "../core/config";

// Pastille du logo (dossier blanc sur dégradé).
export function LogoMark({ size = 38 }: { size?: number }) {
  const gradId = `logo-grad-${useId().replace(/:/g, "")}`; // identifiant unique : plusieurs logos peuvent coexister sur une page
  return (
    <svg width={size} height={size} viewBox="0 0 36 36" aria-hidden="true" className="shrink-0">
      <defs>
        <linearGradient id={gradId} x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#FF9A5C" />
          <stop offset="1" stopColor="#D6247F" />
        </linearGradient>
      </defs>
      <rect width="36" height="36" rx="11" fill={`url(#${gradId})`} />
      <path d="M9 13a2 2 0 0 1 2-2h4l2 2h8a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2H11a2 2 0 0 1-2-2z" fill="none" stroke="#fff" strokeWidth="1.8" strokeLinejoin="round" />
    </svg>
  );
}

export function Logo() {
  const [first, ...rest] = APP_NAME.split(" ");
  return (
    <div className="flex items-center gap-3">
      <LogoMark />
      <span className="text-lg font-bold tracking-tight">
        {first} <span className="text-accent-text">{rest.join(" ")}</span>
      </span>
    </div>
  );
}
