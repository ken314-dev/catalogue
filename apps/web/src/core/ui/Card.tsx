import type { HTMLAttributes } from "react";

// Conteneur arrondi commun à tous les blocs du site.
export function Card({ className = "", ...props }: HTMLAttributes<HTMLDivElement>) {
  return <div className={`rounded-3xl border border-border bg-surface shadow-card ${className}`} {...props} />;
}
