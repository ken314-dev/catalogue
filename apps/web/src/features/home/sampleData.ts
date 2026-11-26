import type { FileKind } from "../../core/ui/fileKinds";

// DONNÉES D'EXEMPLE pour montrer la mise en page. Elles seront remplacées par les vraies données à l'étape 7.
export const sampleStats: { kind: FileKind; count: number; chip: string; bars: number[] }[] = [
  { kind: "pdf", count: 6, chip: "+2 ce mois", bars: [30, 55, 40, 70, 50, 85, 65] },
  { kind: "audio", count: 3, chip: "+1 ce mois", bars: [45, 25, 60, 35, 75, 50, 40] },
  { kind: "photo", count: 3, chip: "+1 ce mois", bars: [20, 40, 30, 55, 45, 60, 80] },
];

export const sampleWeek = { labels: ["Lun", "Mar", "Mer", "Jeu", "Ven", "Sam", "Dim"], values: [32, 41, 36, 58, 52, 74, 88] };

export const sampleEvents = [
  { name: "Assemblée générale 2025", count: 4 },
  { name: "Retraite annuelle 2025", count: 3 },
  { name: "Conférence jeunesse 2026", count: 3 },
];

export const sampleRecent: { kind: FileKind; name: string; meta: string }[] = [
  { kind: "pdf", name: "Rapport financier 2025", meta: "PDF, 15 mars 2025" },
  { kind: "audio", name: "Discours d'ouverture", meta: "Audio, 15 mars 2025" },
  { kind: "photo", name: "Photo de groupe de l'assemblée", meta: "Photo, 15 mars 2025" },
  { kind: "pdf", name: "Compte rendu de l'assemblée", meta: "PDF, 16 mars 2025" },
  { kind: "audio", name: "Prédication de la retraite", meta: "Audio, 21 juin 2025" },
];
