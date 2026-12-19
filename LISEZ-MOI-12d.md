# Étape 12d : nombre de fichiers par ligne (3, 4, 5 ou 6)

Site seulement : pas de changement d'API, pas de migration, pas de nouvelle dépendance. À installer après 12c.

## Ce qui change (ordinateur, affichage en grille)

- **4 fichiers par ligne par défaut** (au lieu de 3 environ), quelle que soit la largeur de la fenêtre.
- Un nouveau bouton dans la barre d'outils (icône de colonnes suivie du nombre, à côté du choix grille / liste) permet de choisir **3, 4, 5 ou 6 fichiers par ligne**. Le choix est mémorisé dans le navigateur.
- À 5 et 6 par ligne, les cartes deviennent plus compactes (miniature moins haute, texte un peu plus petit, bouton de téléchargement retiré de la carte : il reste dans le menu « ... » et au clic droit).
- Sous le titre, la date et la catégorie passent à la ligne au lieu d'être coupées (« 13 décembre 2026 · Compte rendu »).
- Dans l'en-tête, en dessous de 1536 px de large, le tri n'affiche plus que son icône (le menu est inchangé) pour que la barre tienne sur une seule ligne avec le nouveau bouton.
- **Téléphone et tablette** : inchangés (2 fichiers par ligne, pas de bouton). La page Favoris est inchangée.

## Fichiers (6)

apps/web/src/features/library/LibraryPage.tsx
apps/web/src/features/library/useViewMode.ts
apps/web/src/features/library/ColumnsPicker.tsx (nouveau)
apps/web/src/features/files/FileCard.tsx
apps/web/src/features/files/FavoriteButton.tsx
apps/web/src/features/files/SelectBox.tsx

## Installation (depuis F:\dev\catalogue)

Décompresse le zip à la racine du projet en acceptant de remplacer les fichiers. Le site se recharge tout seul.

## À vérifier

- Bibliothèque en grille : 4 fichiers par ligne par défaut.
- Bouton colonnes : choisir 3, 5 et 6 ; le choix reste après avoir rechargé la page.
- À 5 ou 6 par ligne : l'étoile des favoris, la case de sélection et le menu « ... » restent utilisables au survol.
- Affichage en liste : inchangé (le bouton colonnes disparaît).

## Commit

```
git add -A
git commit -m "etape 12d: nombre de fichiers par ligne au choix (4 par defaut)"
git tag etape-12d
```
