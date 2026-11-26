import { useEffect, useState } from "react";
import { apiGet } from "../../core/api";

type Health = { status: string; app: string; time: string };
type State = { kind: "loading" } | { kind: "ok"; data: Health } | { kind: "error" };

// Carte qui prouve que le site et l'API communiquent.
export function ApiStatus() {
  const [state, setState] = useState<State>({ kind: "loading" });

  useEffect(() => {
    let cancelled = false;
    apiGet<Health>("/health")
      .then((data) => !cancelled && setState({ kind: "ok", data }))
      .catch(() => !cancelled && setState({ kind: "error" }));
    return () => {
      cancelled = true;
    };
  }, []);

  return (
    <div className="flex items-start gap-3 rounded-3xl border border-border bg-surface p-5 shadow-card" role="status" aria-live="polite">
      <span
        className="mt-1.5 h-3 w-3 shrink-0 rounded-full"
        style={{ background: state.kind === "ok" ? "var(--ok)" : state.kind === "error" ? "var(--bad)" : "var(--faint)" }}
        aria-hidden="true"
      />
      <div>
        <p className="font-semibold">
          {state.kind === "loading" && "Connexion à l'API..."}
          {state.kind === "ok" && "API connectée"}
          {state.kind === "error" && "API injoignable"}
        </p>
        <p className="mt-1 text-sm text-muted">
          {state.kind === "ok" && `${state.data.app} répond (${new Date(state.data.time).toLocaleTimeString("fr-FR")}).`}
          {state.kind === "error" && "Lance l'API dans un autre terminal avec : bun run dev:api"}
          {state.kind === "loading" && "Vérification en cours."}
        </p>
      </div>
    </div>
  );
}
