import { useCallback, useEffect, useState } from "react";
import { ApiError } from "../../core/api";

// Charge des données au premier affichage ; `reload` les relit après une modification.
export function useLoad<T>(load: () => Promise<T>): { data: T | null; error: string | null; reload: () => void } {
  const [data, setData] = useState<T | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [attempt, setAttempt] = useState(0);
  useEffect(() => {
    let cancelled = false;
    load().then(
      (d) => {
        if (cancelled) return;
        setData(d);
        setError(null);
      },
      (err) => !cancelled && setError(err instanceof ApiError ? err.message : "Impossible de charger les données."),
    );
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [attempt]);
  return { data, error, reload: useCallback(() => setAttempt((a) => a + 1), []) };
}
