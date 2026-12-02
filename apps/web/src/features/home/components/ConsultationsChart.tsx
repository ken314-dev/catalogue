import { motion } from "motion/react";
import { Card } from "../../../core/ui/Card";
import { AddFileButton } from "../../files";

const W = 600;
const H = 220;
const PAD = 24;

// Courbe lissée passant par tous les points.
function smooth(pts: [number, number][]): string {
  let d = `M${pts[0][0]},${pts[0][1]}`;
  for (let i = 1; i < pts.length; i++) {
    const [x0, y0] = pts[i - 1];
    const [x1, y1] = pts[i];
    const mx = (x0 + x1) / 2;
    d += ` C${mx},${y0} ${mx},${y1} ${x1},${y1}`;
  }
  return d;
}

// Graphique des consultations : la courbe se révèle de gauche à droite, une seule fois à l'arrivée sur la page.
export function ConsultationsChart({ labels, values }: { labels: string[]; values: number[] }) {
  const max = Math.max(...values, 1) * 1.1; // au moins 1 : une semaine sans consultation donne une courbe plate, pas une erreur
  const pts: [number, number][] = values.map((v, i) => [(i / (values.length - 1)) * W, H - PAD - (v / max) * (H - PAD * 2)]);
  const line = smooth(pts);
  const area = `${line} L${W},${H} L0,${H} Z`;
  const last = pts[pts.length - 1];

  return (
    <Card className="flex flex-col gap-4 p-5 sm:p-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-lg font-bold tracking-tight">Consultations</h2>
          <p className="text-sm text-muted">Fichiers ouverts ces 7 derniers jours</p>
        </div>
        <AddFileButton />
      </div>

      <div className="relative">
        <svg viewBox={`0 0 ${W} ${H}`} preserveAspectRatio="none" className="h-52 w-full overflow-visible sm:h-60" role="img" aria-label={`Courbe des consultations des 7 derniers jours : ${values.reduce((a, b) => a + b, 0)} au total`}>
          <defs>
            <linearGradient id="chart-stroke" x1="0" x2="1" y1="0" y2="0">
              <stop offset="0" stopColor="var(--c2)" />
              <stop offset="0.55" stopColor="var(--c1)" />
              <stop offset="1" stopColor="var(--accent)" />
            </linearGradient>
            <linearGradient id="chart-fill" x1="0" x2="0" y1="0" y2="1">
              <stop offset="0" stopColor="var(--c1)" stopOpacity="0.28" />
              <stop offset="1" stopColor="var(--c1)" stopOpacity="0" />
            </linearGradient>
          </defs>
          {[0.25, 0.5, 0.75].map((r) => (
            <line key={r} x1="0" x2={W} y1={H * r} y2={H * r} stroke="var(--border)" strokeWidth="1" strokeDasharray="4 6" vectorEffect="non-scaling-stroke" />
          ))}
          <clipPath id="chart-reveal">
            <motion.rect x="-10" y="-10" height={H + 20} initial={{ width: 0 }} animate={{ width: W + 20 }} transition={{ duration: 1.3, ease: "easeInOut" }} />
          </clipPath>
          <g clipPath="url(#chart-reveal)">
            <path d={area} fill="url(#chart-fill)" />
            <path d={line} fill="none" stroke="url(#chart-stroke)" strokeWidth="3.5" strokeLinecap="round" vectorEffect="non-scaling-stroke" />
          </g>
        </svg>
        <motion.span
          className="absolute h-3.5 w-3.5 -translate-x-1/2 -translate-y-1/2 rounded-full border-[3px] border-surface bg-accent"
          style={{ left: "100%", top: `${(last[1] / H) * 100}%`, boxShadow: "0 0 0 6px color-mix(in srgb, var(--accent) 25%, transparent)" }}
          initial={{ scale: 0 }}
          animate={{ scale: 1 }}
          transition={{ delay: 1.2, type: "spring", stiffness: 400, damping: 18 }}
          aria-hidden="true"
        />
      </div>

      <div className="flex justify-between text-xs text-faint" aria-hidden="true">
        {labels.map((l) => (
          <span key={l}>{l}</span>
        ))}
      </div>
    </Card>
  );
}
