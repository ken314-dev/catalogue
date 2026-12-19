# Étape 11d : erreur Gemini 404 (modèle indisponible)

Cause : le modèle par défaut `gemini-2.5-flash` est maintenant réservé par Google aux comptes qui l'utilisaient déjà. Une clé neuve reçoit donc une erreur 404. Google recommande pour les nouveaux projets `gemini-3.5-flash-lite` (économique) ou `gemini-3.8-flash` (plus puissant).

## Réparation immédiate (sans zip)

1. Ouvre `F:\dev\catalogue\apps\api\.env`.
2. Ajoute (ou remplace) la ligne, sans espaces ni guillemets :
   `GEMINI_MODEL=gemini-3.5-flash-lite`
3. Enregistre, arrête l'API (Ctrl C) et relance `bun run dev:api`.
4. Administration > Assistant IA : le champ Modèle doit afficher `gemini-3.5-flash-lite`. Refais une explication.

## Ce que le zip change (facultatif)

- Le modèle par défaut devient `gemini-3.5-flash-lite` (donc plus besoin de la ligne ci-dessus pour une nouvelle installation).
- Une erreur 404 affiche maintenant un message clair qui indique quoi faire, au lieu de « erreur (404) ».
- Un test de plus pour ce cas.

Fichiers : apps/api/src/core/env.ts, apps/api/src/modules/explain/explain.gemini.ts, apps/api/.env.example, apps/api/tests/explain.test.ts. Aucune migration.

```powershell
cd F:\dev\catalogue\apps\api
bunx tsc --noEmit
bun test tests/explain.test.ts --timeout 300000
```

Commit : `etape 11d: modele Gemini par defaut et message d'erreur 404`, tag `etape-11d`.

Si l'erreur persiste avec ce modèle, essaie `GEMINI_MODEL=gemini-3.8-flash`. Si la 404 reste, envoie-moi le message complet (sans la clé).
