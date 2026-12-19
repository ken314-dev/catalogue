# Diagnostic 2 : la recherche par le sens, étape par étape

Un seul fichier : `apps/api/scripts/diagnostic-sens.ts`. Il ne modifie rien. Chaque étape a un délai maximum (30 s, ou 3 minutes pour le chargement du modèle), puis il passe à la suivante et indique « BLOQUÉ ».

Dézippe à la racine du projet, puis (le site peut rester éteint) :

```powershell
cd F:\dev\catalogue\apps\api
bun scripts/diagnostic-sens.ts
```

La première fois, l'étape 2 peut durer une à deux minutes (chargement du modèle local). Envoie-moi tout ce qui s'affiche.
