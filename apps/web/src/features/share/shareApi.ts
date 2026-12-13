import { apiDelete, apiGet, apiGetBytes, apiPost } from "../../core/api";
import { API_URL } from "../../core/config";

export const SHARE_DURATIONS = [
  { days: 1, label: "1 jour" },
  { days: 7, label: "7 jours" },
  { days: 30, label: "30 jours" },
  { days: 90, label: "90 jours" },
] as const;

// Le lien actuel d'un fichier, tel que le voit son propriétaire (le jeton lui-même n'est donné qu'à la création).
export type ShareInfo = { createdAt: string; expiresAt: string; expired: boolean; opens: number; lastOpenedAt: string | null };

export const getShare = async (fileId: string) => (await apiGet<{ share: ShareInfo | null }>(`/shares/${fileId}`)).share;
export const createShare = (fileId: string, days: number) => apiPost<{ token: string; expiresAt: string }>(`/shares/${fileId}`, { days });
export const revokeShare = (fileId: string) => apiDelete<{ ok: true }>(`/shares/${fileId}`);

// Adresse à envoyer aux personnes qui n'ont pas de compte.
export const sharePageUrl = (token: string) => `${window.location.origin}/partage/${token}`;

// Côté public (sans compte).
export type PublicShare = { title: string; originalName: string; kind: "document" | "audio" | "image"; mimeType: string; sizeBytes: number; viewable: boolean; expiresAt: string };
export const getPublicShare = (token: string) => apiGet<PublicShare>(`/share/${token}`);
export const publicContentUrl = (token: string) => `${API_URL}/share/${token}/content`;
export const publicDownloadUrl = (token: string) => `${API_URL}/share/${token}/download`;
export const getPublicBytes = (token: string) => apiGetBytes(`/share/${token}/content`);

// Exemple : « 9 décembre 2026 à 14:30 ».
export const formatDateTime = (iso: string): string => new Date(iso).toLocaleString("fr-FR", { dateStyle: "long", timeStyle: "short" });
