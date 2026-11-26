// Fond de l'indicateur du menu actif (teinte d'accent qui s'estompe).
export const navPillStyle = {
  background: "linear-gradient(90deg, color-mix(in srgb, var(--accent) 16%, transparent), color-mix(in srgb, var(--accent) 3%, transparent))",
} as const;
export const navPillSpring = { type: "spring", stiffness: 420, damping: 34 } as const;
