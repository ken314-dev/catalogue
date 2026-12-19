// Liste des thèmes de couleur. Les valeurs de couleur sont dans theme.css (un bloc [data-theme="..."] par thème).
export type ThemeId = "dark" | "light" | "neon" | "aurora" | "ember" | "ocean";

export type ThemeInfo = { id: ThemeId; label: string; hint: string; swatch: [string, string, string]; barColor: string };

export const THEMES: ThemeInfo[] = [
  { id: "dark", label: "Sombre", hint: "Le thème d'origine", swatch: ["#0b0b0f", "#ff5ca8", "#6ba8ff"], barColor: "#0B0B0F" },
  { id: "light", label: "Clair", hint: "Fond clair", swatch: ["#f1f1f6", "#d6247f", "#4d8df5"], barColor: "#F1F1F6" },
  { id: "neon", label: "Néon", hint: "Violet, cyan et rose électriques", swatch: ["#07040f", "#b967ff", "#22e5ff"], barColor: "#07040F" },
  { id: "aurora", label: "Aurore", hint: "Vert, bleu et violet doux", swatch: ["#060d12", "#3ee6b0", "#8b8cf8"], barColor: "#060D12" },
  { id: "ember", label: "Braise", hint: "Orange, rouge et or", swatch: ["#0f0806", "#ff7a3d", "#ffc857"], barColor: "#0F0806" },
  { id: "ocean", label: "Océan", hint: "Bleu nuit et turquoise", swatch: ["#050c18", "#38bdf8", "#2dd4bf"], barColor: "#050C18" },
];

export const THEME_IDS = THEMES.map((t) => t.id) as ThemeId[];
export const DEFAULT_THEME: ThemeId = "dark";
export type MotionPref = "auto" | "reduced";
