import { Link } from "react-router-dom";
import { ChevronRight } from "lucide-react";
import { Card } from "../../../core/ui/Card";
import { fileKinds, type FileKind } from "../../../core/ui/fileKinds";

export function RecentFiles({ files }: { files: { kind: FileKind; name: string; meta: string }[] }) {
  return (
    <Card className="p-5 sm:p-6">
      <div className="flex items-center justify-between">
        <h2 className="text-lg font-bold tracking-tight">Derniers ajouts</h2>
        <Link to="/bibliotheque" className="text-sm font-semibold text-accent-text hover:underline">
          Tout voir
        </Link>
      </div>
      <ul className="mt-3 flex flex-col">
        {files.map((f) => {
          const k = fileKinds[f.kind];
          const Icon = k.icon;
          return (
            <li key={f.name} className="border-b border-border last:border-b-0">
              <Link to="/bibliotheque" className="group -mx-2 flex items-center gap-3 rounded-2xl px-2 py-3 transition-colors hover:bg-surface2">
                <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full" style={{ background: k.bg, color: k.fg }}>
                  <Icon size={20} strokeWidth={1.75} aria-hidden="true" />
                </span>
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-[15px] font-semibold">{f.name}</span>
                  <span className="text-sm text-muted">{f.meta}</span>
                </span>
                <ChevronRight size={18} strokeWidth={1.75} className="shrink-0 text-faint transition-transform group-hover:translate-x-0.5" aria-hidden="true" />
              </Link>
            </li>
          );
        })}
      </ul>
    </Card>
  );
}
