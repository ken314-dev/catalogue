import { Link } from "react-router-dom";
import { motion } from "motion/react";
import { fileKinds, type FileKind } from "../../../core/ui/fileKinds";

// Carte « nombre de fichiers » d'un type, avec ses six petites barres d'activité (fichiers ajoutés par jour) et le nombre du mois.
export function StatCard({ kind, count, chip, bars }: { kind: FileKind; count: number; chip: string; bars: number[] }) {
  const k = fileKinds[kind];
  const Icon = k.icon;
  return (
    <motion.div whileHover={{ y: -3 }} transition={{ type: "spring", stiffness: 400, damping: 28 }} className="min-w-0">
      <Link to={`/bibliotheque?type=${kind}`} className="flex h-full flex-col gap-[22px] rounded-[22px] border border-border bg-surface p-5 shadow-card transition-colors hover:border-muted">
        <div className="flex items-center gap-3.5">
          <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-full" style={{ background: k.bg, color: k.fg }}>
            <Icon size={22} strokeWidth={1.75} aria-hidden="true" />
          </span>
          <div>
            <p className="text-[28px] font-bold leading-[1.1] tracking-[-0.03em]">{count}</p>
            <p className="text-sm text-muted">{k.label}</p>
          </div>
        </div>
        <div className="flex items-end justify-between gap-3">
          <div className="flex h-16 items-end gap-2" aria-hidden="true">
            {bars.map((h, i) => (
              <span key={i} className="w-3 rounded-[5px]" style={{ height: `${h}%`, background: `linear-gradient(180deg, ${k.color}, ${k.colorEnd})` }} />
            ))}
          </div>
          <span className="whitespace-nowrap rounded-full border border-border px-2.5 py-[5px] text-xs font-semibold text-muted">{chip}</span>
        </div>
      </Link>
    </motion.div>
  );
}
