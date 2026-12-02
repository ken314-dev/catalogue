// Les informations qui servent à classer un fichier, telles que renvoyées par l'API.
export type Category = { id: string; name: string; color: string };
export type Theme = { id: string; name: string; uses: number };
export type ThemeSuggestion = Theme & { score: number };
export type CatalogEvent = { id: string; name: string; eventDate: string | null };

// "2026-03-14" devient "14 mars 2026" (sans décalage de fuseau horaire).
export function formatDate(iso: string): string {
  const [y, m, d] = iso.split("-").map(Number);
  return new Date(y, m - 1, d).toLocaleDateString("fr-FR", { day: "numeric", month: "long", year: "numeric" });
}
