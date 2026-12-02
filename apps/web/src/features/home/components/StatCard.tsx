import { Link } from "react-router-dom";
import { motion } from "motion/react";
import { fileKinds, type FileKind } from "../../../core/ui/fileKinds";

// Carte "nombre de fichiers" d'un type, avec ses mini barres d'activité.
export function StatCard({ kind, count, chip, bars }: { kind: FileKind; count: number; chip: string; bars: number[] }) {
  const to = `/bibliotheque?type=${kind}`;
  const k = fileKinds[kind];
  const Icon = k.icon;
  return (
    <motion.div whileHover={{ y: -3 }} transition={{ type: "spring", stiffness: 400, damping: 28 }} className="min-w-0">
      <Link
        to={to}
        className="group relative flex h-full flex-col gap-3 overflow-hidden rounded-3xl border border-border bg-surface p-3.5 shadow-card transition-colors hover:border-[color:var(--kind)] sm:p-5"
        style={{ ["--kind" as string]: k.color }}
      >
        <span className="pointer-events-none absolute -right-10 -top-10 h-32 w-32 rounded-full opacity-60 blur-2xl" style={{ background: k.bg }} aria-hidden="true" />
        <span className="relative flex h-10 w-10 items-center justify-center rounded-full sm:h-11 sm:w-11" style={{ background: k.bg, color: k.fg }}>
          <Icon size={20} strokeWidth={1.75} aria-hidden="true" />
        </span>
        <div className="relative">
          <p className="text-3xl font-bold leading-none tracking-tight sm:text-4xl">{count}</p>
          <p className="mt-1.5 text-sm text-muted">{k.label}</p>
        </div>
        <div className="relative mt-auto flex items-end justify-between gap-2">
          <span className="hidden h-8 items-center rounded-full px-2.5 text-xs font-semibold sm:inline-flex" style={{ background: k.bg, color: k.fg }}>
            {chip}
          </span>
          <div className="flex h-9 flex-1 items-end justify-end gap-1" aria-hidden="true">
            {bars.map((h, i) => (
              <span key={i} className="w-1.5 rounded-full sm:w-2" style={{ height: `${h}%`, background: `linear-gradient(to top, ${k.color}, transparent)` }} />
            ))}
          </div>
        </div>
      </Link>
    </motion.div>
  );
}
