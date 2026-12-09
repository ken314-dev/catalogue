import { loadPdfjs } from "../../core/pdf";

// Miniatures : petite image JPEG de la première page d'un PDF ou d'une photo, créée dans le navigateur (le serveur n'a rien à calculer).
const WIDTH = 360;
const MAX_BYTES = 280 * 1024;

// Réduit une image ou un canvas à la largeur d'une miniature et le convertit en JPEG (fond blanc : le JPEG n'a pas de transparence).
export async function thumbnailFromSource(source: HTMLCanvasElement | ImageBitmap): Promise<Blob | null> {
  const { width, height } = source;
  if (!width || !height) return null;
  const scale = Math.min(1, WIDTH / width);
  const canvas = document.createElement("canvas");
  canvas.width = Math.max(1, Math.round(width * scale));
  canvas.height = Math.max(1, Math.round(height * scale));
  const ctx = canvas.getContext("2d");
  if (!ctx) return null;
  ctx.fillStyle = "#fff";
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.drawImage(source, 0, 0, canvas.width, canvas.height);
  const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, "image/jpeg", 0.8));
  return blob && blob.size <= MAX_BYTES ? blob : null;
}

const IMAGE_EXTENSIONS = ["jpg", "jpeg", "png", "webp", "gif"];

// Le type MIME d'un fichier choisi sur l'ordinateur (parfois vide selon le système) : on se rabat sur l'extension.
export function guessMime(file: File): string {
  if (file.type) return file.type;
  const ext = file.name.split(".").pop()?.toLowerCase() ?? "";
  if (ext === "pdf") return "application/pdf";
  return IMAGE_EXTENSIONS.includes(ext) ? `image/${ext === "jpg" ? "jpeg" : ext}` : "";
}

// Miniature d'un PDF ou d'une photo ; null pour les autres formats, ou si le navigateur n'y arrive pas (le fichier est ajouté quand même).
export async function makeThumbnail(blob: Blob, mime: string): Promise<Blob | null> {
  try {
    if (mime.startsWith("image/")) {
      const bitmap = await createImageBitmap(blob, { resizeWidth: WIDTH * 2, resizeQuality: "medium" }).catch(() => createImageBitmap(blob));
      try {
        return await thumbnailFromSource(bitmap);
      } finally {
        bitmap.close();
      }
    }
    if (mime === "application/pdf") {
      const pdfjs = await loadPdfjs();
      const task = pdfjs.getDocument({ data: new Uint8Array(await blob.arrayBuffer()) });
      try {
        const page = await (await task.promise).getPage(1);
        const view = page.getViewport({ scale: WIDTH / page.getViewport({ scale: 1 }).width });
        const canvas = document.createElement("canvas");
        canvas.width = Math.floor(view.width);
        canvas.height = Math.floor(view.height);
        await page.render({ canvas, viewport: view }).promise;
        return await thumbnailFromSource(canvas);
      } finally {
        void task.destroy();
      }
    }
  } catch {
    // la miniature est un plus : pas d'erreur affichée
  }
  return null;
}
