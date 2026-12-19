# Étape 11c : recherche intelligente plus rapide

Ce que tes mesures montraient : la base répond vite (0,3 à 1,4 s), mais le premier calcul du vecteur dans un API fraîchement lancé coûte 6 à 100 s (chargement du modèle), et chaque recherche enchaîne une dizaine d'allers-retours vers Supabase, chacun d'environ 0,5 s sur ta connexion.

## Ce qui change (API seulement, aucune migration)

1. **Modèle préchargé au démarrage** : l'API charge le modèle local en arrière-plan dès qu'elle démarre. Tu verras dans la fenêtre de `bun run dev:api` la ligne « Modèle de recherche par le sens prêt (… ms) ». La première recherche n'attend plus ce chargement (attends simplement que la ligne apparaisse).
2. **Mots et sens cherchés en même temps** au lieu de l'un après l'autre.
3. **Structure de la colonne des vecteurs gardée 60 s** en mémoire : un aller-retour de moins par recherche.
4. **Vecteur de la question gardé en mémoire** (100 dernières questions) : « Afficher la suite » ou un filtre ajouté ne refont pas le calcul.
5. **Chronomètre dans la fenêtre de l'API** : chaque recherche intelligente écrit une ligne comme
   `[recherche intelligente] 1900 ms au total (mots 700 ms, sens 1900 ms)`.
   Si elle reste lente, envoie-moi cette ligne : elle dira si c'est la base ou le modèle.

Mesure dans mon environnement avec une latence simulée de 240 ms par aller-retour : 2,1 s avant, 1,4 s après (hors chargement du modèle, qui disparaît de la première recherche grâce au point 1). Sur ta connexion, le gain sera du même ordre; le reste vient de la distance jusqu'à Supabase, qu'on ne supprime pas en local.

## Correctif de test (explain.test.ts)

Le test des explications ne dépend plus de tes catégories : il crée la sienne, et il remet l'interrupteur « Gemini » comme tu l'avais laissé (avant, il le remettait à éteint).

## Installer et vérifier

Dézippe à la racine du projet (F:\dev\catalogue), en remplaçant les fichiers.

```powershell
cd F:\dev\catalogue\apps\api
bunx tsc --noEmit
bun test --timeout 300000
```

Attendu dans mon environnement : 137 tests réussis.
Puis relance `bun run dev:api`, attends la ligne « Modèle de recherche par le sens prêt », et essaie une recherche Intelligente.

## Commit

```powershell
cd F:\dev\catalogue
git add -A
git commit -m "etape 11c: recherche intelligente plus rapide (prechargement du modele, requetes en parallele)"
git tag etape-11c
git push; git push --tags
```
