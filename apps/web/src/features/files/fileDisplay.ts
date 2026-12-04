import { FileSpreadsheet, FileText, FileType, Presentation, type LucideIcon } from "lucide-react";
import { fileKinds } from "../../core/ui/fileKinds";
import { toUiKind, type FileRecord } from "./types";

type Typed = Pick<FileRecord, "kind" | "mimeType">;

const OOXML = "application/vnd.openxmlformats-officedocument.";
const ODF = "application/vnd.oasis.opendocument.";

// Format d'un document d'après son type : nom court affiché à côté de la date, et icône.
const DOCUMENT_FORMATS: Record<string, { label: string; icon: LucideIcon }> = {
  "application/pdf": { label: "PDF", icon: FileText },
  "application/msword": { label: "Word", icon: FileType },
  [`${OOXML}wordprocessingml.document`]: { label: "Word", icon: FileType },
  [`${ODF}text`]: { label: "Texte ODT", icon: FileType },
  "application/rtf": { label: "Texte RTF", icon: FileType },
  "text/plain": { label: "Texte", icon: FileText },
  "text/markdown": { label: "Texte", icon: FileText },
  "application/vnd.ms-excel": { label: "Excel", icon: FileSpreadsheet },
  [`${OOXML}spreadsheetml.sheet`]: { label: "Excel", icon: FileSpreadsheet },
  [`${ODF}spreadsheet`]: { label: "Tableur ODS", icon: FileSpreadsheet },
  "text/csv": { label: "CSV", icon: FileSpreadsheet },
  "application/vnd.ms-powerpoint": { label: "PowerPoint", icon: Presentation },
  [`${OOXML}presentationml.presentation`]: { label: "PowerPoint", icon: Presentation },
  [`${ODF}presentation`]: { label: "Présentation ODP", icon: Presentation },
};

// Nom court du format : "PDF", "Word", "Excel", "Audio", "Photo"...
export function fileTypeLabel(file: Typed): string {
  return DOCUMENT_FORMATS[file.mimeType]?.label ?? fileKinds[toUiKind(file.kind)].short;
}

// Icône du fichier : propre à son format pour les documents, sinon celle de son type.
export function fileIcon(file: Typed): LucideIcon {
  const format = DOCUMENT_FORMATS[file.mimeType];
  if (format) return format.icon;
  if (file.kind === "document") return FileText;
  return fileKinds[toUiKind(file.kind)].icon;
}

// Fond de la carte d'une photo en attendant sa vraie miniature : l'un de trois dégradés, toujours le même pour une photo donnée.
const PHOTO_GRADIENTS = ["linear-gradient(135deg, #FF9A5C, #D6247F)", "linear-gradient(135deg, #6BA8FF, #7C3AED)", "linear-gradient(135deg, #34D399, #2563D8)"];
export const photoGradient = (id: string) => PHOTO_GRADIENTS[[...id].reduce((sum, ch) => sum + ch.charCodeAt(0), 0) % PHOTO_GRADIENTS.length];
