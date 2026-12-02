import { useEffect, useState } from "react";
import { apiGetWithStatus } from "../../core/api";

type Body = Record<string, unknown>;
type Texts = { ok: string; okHint: (body: Body) => string; notConfigured: string; notConfiguredHint: string; error: string; errorHint: string };
type State = { kind: "loading" } | { kind: "ok"; body: Body } | { kind: "not_configured" } | { kind: "error" };

// Carte d'état d'un service (base, stockage...) : interroge une route /health/... de l'API.
export function ServiceStatus({ path, field, texts }: { path: string; field: string; texts: Texts }) {
  const [state, setState] = useState<State>({ kind: "loading" });

  useEffect(() => {
    let cancelled = false;
    apiGetWithStatus<Body>(path)
      .then(({ body }) => {
        if (cancelled) return;
        if (body[field] === "connected") setState({ kind: "ok", body });
        else if (body[field] === "not_configured") setState({ kind: "not_configured" });
        else setState({ kind: "error" });
      })
      .catch(() => !cancelled && setState({ kind: "error" }));
    return () => {
      cancelled = true;
    };
  }, [path, field]);

  const dot = state.kind === "ok" ? "var(--ok)" : state.kind === "error" ? "var(--bad)" : "var(--faint)";
  const title = state.kind === "ok" ? texts.ok : state.kind === "not_configured" ? texts.notConfigured : state.kind === "error" ? texts.error : "Vérification...";
  const hint = state.kind === "ok" ? texts.okHint(state.body) : state.kind === "not_configured" ? texts.notConfiguredHint : state.kind === "error" ? texts.errorHint : "Vérification en cours.";

  return (
    <div className="flex items-start gap-3 rounded-3xl border border-border bg-surface p-5 shadow-card" role="status" aria-live="polite">
      <span className="mt-1.5 h-3 w-3 shrink-0 rounded-full" style={{ background: dot }} aria-hidden="true" />
      <div>
        <p className="font-semibold">{title}</p>
        <p className="mt-1 text-sm text-muted">{hint}</p>
      </div>
    </div>
  );
}
