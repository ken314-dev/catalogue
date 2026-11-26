import { useEffect, useState } from "react";
import { apiGetWithStatus } from "../../core/api";

type DbHealth = { status: string; database: "connected" | "not_configured" | "unreachable"; tables?: number };
type State = { kind: "loading" } | { kind: "ok"; tables: number } | { kind: "not_configured" } | { kind: "error" };

// Carte qui indique si l'API parle bien à la base de données.
export function DbStatus() {
  const [state, setState] = useState<State>({ kind: "loading" });

  useEffect(() => {
    let cancelled = false;
    apiGetWithStatus<DbHealth>("/health/db")
      .then(({ body }) => {
        if (cancelled) return;
        if (body.database === "connected") setState({ kind: "ok", tables: body.tables ?? 0 });
        else if (body.database === "not_configured") setState({ kind: "not_configured" });
        else setState({ kind: "error" });
      })
      .catch(() => !cancelled && setState({ kind: "error" }));
    return () => {
      cancelled = true;
    };
  }, []);

  const dot = state.kind === "ok" ? "var(--ok)" : state.kind === "error" ? "var(--bad)" : "var(--faint)";

  return (
    <div className="flex items-start gap-3 rounded-3xl border border-border bg-surface p-5 shadow-card" role="status" aria-live="polite">
      <span className="mt-1.5 h-3 w-3 shrink-0 rounded-full" style={{ background: dot }} aria-hidden="true" />
      <div>
        <p className="font-semibold">
          {state.kind === "loading" && "Vérification de la base..."}
          {state.kind === "ok" && "Base de données connectée"}
          {state.kind === "not_configured" && "Base de données non configurée"}
          {state.kind === "error" && "Base de données injoignable"}
        </p>
        <p className="mt-1 text-sm text-muted">
          {state.kind === "ok" && `${state.tables} tables prêtes.`}
          {state.kind === "not_configured" && "Renseigne DATABASE_URL dans apps/api/.env (étape 4 du guide)."}
          {state.kind === "error" && "Vérifie DATABASE_URL et ta connexion internet, puis relance l'API."}
          {state.kind === "loading" && "Vérification en cours."}
        </p>
      </div>
    </div>
  );
}
