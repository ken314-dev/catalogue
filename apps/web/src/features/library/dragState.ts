import type { DragEvent } from "react";

// Ce qu'on glisse dans la bibliothèque : des fichiers, ou un dossier. Le navigateur ne dévoile le contenu d'un glisser qu'au dépôt,
// donc on garde aussi la valeur ici pour griser les destinations impossibles pendant le glissement.
export type DragPayload = { type: "files"; ids: string[] } | { type: "folder"; id: string };

export const DRAG_MIME = "application/x-catalogue";
let current: DragPayload | null = null;

export const currentDrag = () => current;

export function startDrag(e: DragEvent, payload: DragPayload): void {
  e.dataTransfer.setData(DRAG_MIME, JSON.stringify(payload));
  e.dataTransfer.effectAllowed = "move";
  current = payload;
}

export const endDrag = () => {
  current = null;
};

export const isCatalogueDrag = (e: DragEvent) => Array.from(e.dataTransfer.types).includes(DRAG_MIME);
