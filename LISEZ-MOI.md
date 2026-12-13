Copie le dossier apps dans F:\dev\catalogue (remplacer si demandé). Aucune installation.

PowerShell :
  cd F:\dev\catalogue\apps\api
  bun scripts/list-users.ts                 (tous les comptes)
  bun scripts/list-users.ts --sans-tests    (sans les comptes de test)
  bun scripts/reset-password.ts             (nouveau mot de passe d'un compte)
