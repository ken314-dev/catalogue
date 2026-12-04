import { useState } from "react";
import { Check, ChevronDown } from "lucide-react";
import { motion } from "motion/react";
import { Dropdown } from "../../../core/ui/Dropdown";
import { AddFileButton, type ApiFileKind, type HomeStats } from "../../files";

const W = 640;
const H = 190;
const TOP = 24;
const BOTTOM = 165;

const TYPES: { value: "all" | ApiFileKind; label: string }[] = [
  { value: "all", label: "Tous les types" },
  { value: "document", label: "Documents" },
  { value: "audio", label: "Audios" },
  { value: "image", label: "Photos" },
];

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

// Graphique des consultations des 30 derniers jours (fichiers ouverts), pour tous les types ou un seul. La courbe se révèle de gauche à droite.
export function ConsultationsChart({ stats }: { stats: HomeStats }) {
  const [type, setType] = useState<"all" | ApiFileKind>("all");
  const values = type === "all" ? stats.consultations : stats.kinds[type].opens;
  const max = Math.max(...values, 1); // au moins 1 : un mois sans consultation donne une courbe plate, pas une erreur
  const pts: [number, number][] = values.map((v, i) => [(i / (values.length - 1)) * W, BOTTOM - (v / max) * (BOTTOM - TOP)]);
  const line = smooth(pts);
  const area = `${line} L${W},${H} L0,${H} Z`;
  const last = pts[pts.length - 1];
  const total = values.reduce((a, b) => a + b, 0);

  return (
    <section className="rounded-[22px] border border-border bg-surface p-[22px] shadow-card">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-border pb-4">
        <div>
          <h2 className="text-lg font-bold tracking-tight">Consultations</h2>
          <p className="mt-0.5 text-[13px] text-muted">30 derniers jours</p>
        </div>
        <div className="flex items-center gap-3">
          <Dropdown
            align="right"
            panelClassName="w-48"
            button={({ open, toggle, panelId }) => (
              <button type="button" onClick={toggle} aria-expanded={open} aria-controls={panelId} className="flex items-center gap-2 text-sm text-muted transition-colors hover:text-text">
                {TYPES.find((t) => t.value === type)?.label}
                <ChevronDown size={14} strokeWidth={2} className={`transition-transform ${open ? "rotate-180" : ""}`} aria-hidden="true" />
              </button>
            )}
          >
            {(close) => (
              <ul className="flex flex-col gap-0.5">
                {TYPES.map((t) => (
                  <li key={t.value}>
                    <button type="button" onClick={() => { setType(t.value); close(); }} className="flex w-full items-center justify-between rounded-xl px-3 py-2 text-left text-sm hover:bg-surface2">
                      {t.label}
                      {type === t.value && <Check size={16} strokeWidth={2} aria-hidden="true" />}
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </Dropdown>
          <AddFileButton />
        </div>
      </div>

      <svg key={type} viewBox={`0 0 ${W} ${H}`} role="img" aria-label={`Courbe des consultations sur les 30 derniers jours : ${total} au total`} className="mt-4 block h-auto w-full overflow-visible">
        <defs>
          <linearGradient id="chart-stroke" x1="0" x2="1" y1="0" y2="0">
            <stop offset="0" stopColor="#FF9A5C" />
            <stop offset="1" stopColor="#E5398F" />
          </linearGradient>
          <linearGradient id="chart-fill" x1="0" x2="0" y1="0" y2="1">
            <stop offset="0" stopColor="#E5398F" stopOpacity="0.22" />
            <stop offset="1" stopColor="#E5398F" stopOpacity="0" />
          </linearGradient>
          <clipPath id="chart-reveal">
            <motion.rect x="-10" y="-10" height={H + 20} initial={{ width: 0 }} animate={{ width: W + 20 }} transition={{ duration: 1.3, ease: "easeInOut" }} />
          </clipPath>
        </defs>
        {[30, 95, 160].map((y) => (
          <line key={y} x1="0" x2={W} y1={y} y2={y} stroke="var(--border)" strokeWidth="1" vectorEffect="non-scaling-stroke" />
        ))}
        <g clipPath="url(#chart-reveal)">
          <path d={area} fill="url(#chart-fill)" />
          <path d={line} fill="none" stroke="url(#chart-stroke)" strokeWidth="3" strokeLinecap="round" vectorEffect="non-scaling-stroke" />
        </g>
        <motion.circle cx={last[0]} cy={last[1]} r="6" fill="#FF5C5C" initial={{ scale: 0 }} animate={{ scale: 1 }} transition={{ delay: 1.2, type: "spring", stiffness: 400, damping: 18 }} style={{ transformBox: "fill-box", transformOrigin: "center" }} />
      </svg>

      <div className="mt-2 flex justify-between text-[13px] text-faint" aria-hidden="true">
        <span>Il y a 30 jours</span>
        <span>Aujourd'hui</span>
      </div>
    </section>
  );
}
