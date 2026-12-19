# Étape 12c : les fichiers commencent à la hauteur du volet « Dossiers »

Site seulement : pas de changement d'API, pas de migration, pas de nouvelle dépendance. À installer après 12b.

## Ce qui change (ordinateur)

- La barre d'outils de la Bibliothèque (onglets Tous / Documents / Audios / Photos, tri, affichage grille ou liste, Ajouter) passe **dans l'en-tête**, à droite du titre, à côté de la loupe et du bouton des couleurs.
- La première ligne de fichiers commence donc exactement à la hauteur du volet « Dossiers » (mesuré : 91 px pour les deux, aux tailles d'écran testées).
- Les filtres (Catégorie, Thème, Événement, Période) sont derrière un bouton **Filtres** (icône d'entonnoir, avec le mot sur les grands écrans). Un clic déplie ou replie leur rangée sous la barre. Un petit badge indique combien de filtres sont actifs, même rangée repliée.
- Le tri s'affiche « Date » avec une icône ; son menu est inchangé.
- Le sous-titre de la page (« Tous les fichiers ») ne s'affiche plus dans l'en-tête de la Bibliothèque en dessous de 1536 px de large, pour laisser la place aux onglets.
- Les petits écrans de l'ordinateur (moins d'environ 1250 px de large) : si tout ne tient pas sur une ligne, la barre passe sur 2 lignes dans l'en-tête, comme avant 12b mais sans perdre le reste.
- **Téléphone** : inchangé (onglets, tri, filtres visibles au-dessus des fichiers).

## Fichiers (4)

apps/web/src/layout/Header.tsx
apps/web/src/layout/pageHeader.tsx
apps/web/src/features/library/LibraryPage.tsx
apps/web/src/features/library/KindTabs.tsx

## Installation (depuis F:\dev\catalogue)

Décompresse le zip à la racine du projet en acceptant de remplacer les fichiers. Le site se recharge tout seul.

## À vérifier

- Bibliothèque : la première ligne de fichiers est au même niveau que « Dossiers ».
- Les onglets, le tri, grille / liste et Ajouter fonctionnent comme avant.
- Bouton Filtres : déplie la rangée des filtres ; choisir un filtre met un badge sur le bouton.
- Les autres pages (Accueil, Recherche, Favoris, Corbeille, Administration, page d'un fichier) gardent leur en-tête de 12b.

## Commit

```
git add -A
git commit -m "etape 12c: barre d'outils de la bibliotheque dans l'en-tete, fichiers a la hauteur des dossiers"
git tag etape-12c
```
