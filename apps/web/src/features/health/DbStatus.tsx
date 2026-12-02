import { ServiceStatus } from "./ServiceStatus";

export function DbStatus() {
  return (
    <ServiceStatus
      path="/health/db"
      field="database"
      texts={{
        ok: "Base de données connectée",
        okHint: (b) => `${b.tables ?? 0} tables prêtes.`,
        notConfigured: "Base de données non configurée",
        notConfiguredHint: "Renseigne DATABASE_URL dans apps/api/.env (étape 4 du guide).",
        error: "Base de données injoignable",
        errorHint: "Vérifie DATABASE_URL et ta connexion internet, puis relance l'API.",
      }}
    />
  );
}
