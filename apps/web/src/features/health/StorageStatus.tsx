import { ServiceStatus } from "./ServiceStatus";

export function StorageStatus() {
  return (
    <ServiceStatus
      path="/health/storage"
      field="storage"
      texts={{
        ok: "Stockage connecté",
        okHint: () => "Les fichiers peuvent être ajoutés.",
        notConfigured: "Stockage non configuré",
        notConfiguredHint: "Renseigne les variables S3_* dans apps/api/.env (étape 6 du guide).",
        error: "Stockage injoignable",
        errorHint: "Vérifie les variables S3_* et ta connexion internet, puis relance l'API.",
      }}
    />
  );
}
