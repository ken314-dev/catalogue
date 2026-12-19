# Étape 12b : en-tête compact (le contenu commence plus haut)

Site seulement : pas de changement d'API, pas de migration, pas de nouvelle dépendance.

## Ce qui change

- **En-tête sur une seule ligne** (ordinateur) : le titre (24 px au lieu de 32 px) et son sous-titre sont côte à côte ; sur la page d'un fichier, le lien « Bibliothèque » est devant le titre. L'en-tête passe d'environ 150 px à environ 73 px de haut : le cadre des fichiers et l'aperçu commencent donc environ 75 px plus haut.
- **Recherche rétractable** : réduite à une loupe ronde. Un clic sur la loupe, ou Ctrl K, l'ouvre et place le curseur dedans. Elle se referme quand on la quitte, sauf si elle contient du texte (dans la bibliothèque, le filtre reste donc visible). Échap vide le champ et la referme.
- **Bouton des couleurs** un peu plus petit (40 px) à côté de la loupe.
- **Téléphone** : inchangé (recherche pleine largeur sous le titre).
- Menu latéral : le grand avatar ne s'affiche que sur les écrans d'au moins 900 px de haut ; sur le tien (environ 817 px), il est plus petit, donc « Bibliothèque » n'est plus coupée en haut du menu.
- Apparition des cartes : mode `backwards` au lieu de `both`, pour qu'aucune carte ne reste figée à demi transparente.

## Fichiers (6)

apps/web/src/layout/Header.tsx, HeaderSearch.tsx, AppShell.tsx, Sidebar.tsx
apps/web/src/core/ui/ThemeToggle.tsx
apps/web/src/core/theme/theme.css

## Installation (depuis F:\dev\catalogue)

1. Décompresse le zip à la racine du projet en acceptant de remplacer les fichiers.
2. Si le site tourne déjà (`bun run dev` ou `bun --bun vite`), il se recharge tout seul. Sinon, lance-le comme d'habitude.

## À vérifier

- Bibliothèque : le cadre des fichiers commence plus haut ; la loupe s'ouvre au clic et avec Ctrl K, se referme quand le champ est vide.
- Tape un mot dans la loupe : la liste se filtre et la loupe reste ouverte.
- Page d'un fichier : « < Bibliothèque » et le titre sont sur la même ligne.
- Le bouton des couleurs ouvre toujours le choix des thèmes.
- Téléphone (ou fenêtre étroite) : recherche inchangée.
- Les cartes de la bibliothèque s'affichent bien (titre et miniature visibles), y compris après un changement de thème.

## Commit

```
git add -A
git commit -m "etape 12b: en-tete compact, recherche retractable, contenu plus haut"
git tag etape-12b
```
