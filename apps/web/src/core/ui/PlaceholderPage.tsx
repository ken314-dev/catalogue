import type { ReactNode } from "react";
import type { LucideIcon } from "lucide-react";
import { Card } from "./Card";

// Page provisoire : titre, explication et étape à laquelle elle sera construite.
export function PlaceholderPage({ title, description, step, icon: Icon, children }: { title: string; description: string; step: string; icon: LucideIcon; children?: ReactNode }) {
  return (
    <section className="flex flex-col gap-4">
      <Card className="flex items-start gap-5 p-6">
        <span className="flex h-14 w-14 shrink-0 items-center justify-center rounded-2xl text-white" style={{ background: "linear-gradient(135deg, #ff9a5c, #d6247f)" }}>
          <Icon size={26} strokeWidth={1.75} aria-hidden="true" />
        </span>
        <div>
          <p className="text-sm text-faint">Construit à l'{step}</p>
          <h2 className="mt-1 text-2xl font-bold tracking-tight">{title}</h2>
          <p className="mt-2 max-w-xl leading-relaxed text-muted">{description}</p>
        </div>
      </Card>
      {children}
    </section>
  );
}
