# Étape 12 : un site plus vivant (thèmes de couleur et fond animé)

Site seulement : aucune modification de l'API, aucune migration.

## Ce qui change
- **Six thèmes** au lieu de deux : Sombre, Clair, et quatre nouveaux : **Néon** (violet, cyan, rose électriques), **Aurore** (vert, bleu, violet doux), **Braise** (orange, rouge, or), **Océan** (bleu nuit, turquoise). Chaque thème change tout : fonds, textes, boutons, pastilles de couleur, panneau de la page de connexion, barre du navigateur sur téléphone.
- **Sélecteur de thème** : le bouton rond de l'en-tête (et de la page de connexion) ouvre un petit panneau avec les six thèmes. Le choix est mémorisé dans le navigateur.
- **Fond animé** : trois grands halos de couleur (aux couleurs du thème) qui dérivent très lentement derrière toute l'application. Les couleurs glissent en douceur quand on change de thème.
- **Petites animations** : les cartes de fichiers et les résultats de recherche se soulèvent légèrement au survol avec une lueur aux couleurs du thème; les listes de fichiers apparaissent en cascade; les boutons principaux s'éclairent au survol.
- **Réduire les animations** : un interrupteur dans le même panneau (et le réglage du téléphone ou de l'ordinateur est respecté). Il fige le fond et coupe les mouvements. Utile pour la batterie ou si l'animation fatigue.
- Légère : le fond est fait de mouvements gérés par la carte graphique, sans image à télécharger. Sur téléphone, deux halos plus petits seulement.

## Fichiers (apps/web)
Nouveaux : `src/core/theme/themes.ts`, `src/core/theme/AmbientBackground.tsx`.
Modifiés : `index.html`, `src/core/theme/theme.css`, `src/core/theme/ThemeProvider.tsx`, `src/core/ui/ThemeToggle.tsx`, `src/core/ui/Button.tsx`, `src/app/App.tsx`, `src/layout/AppShell.tsx`, `src/features/auth/LoginPage.tsx`, `src/features/auth/components/BrandPanel.tsx`, `src/features/admin/IndexationSection.tsx`, `src/features/admin/ThumbnailsSection.tsx`, `src/features/files/FileCard.tsx`, `src/features/search/ResultCard.tsx`, `src/features/search/SearchPage.tsx`, `src/features/library/LibraryPage.tsx`, `src/features/favorites/FavoritesPage.tsx`.

## Installer
Dézippe à la racine du projet (F:\dev\catalogue) en remplaçant les fichiers (il ne contient pas de package.json).

```powershell
cd F:\dev\catalogue\apps\web
bunx tsc -b
```
Attendu : aucune erreur. Puis relance le site (`bun run dev:web`) et recharge la page avec Ctrl F5.

## Vérifier à la main
1. Clique sur le bouton rond (palette) en haut à droite : les six thèmes apparaissent; choisis Néon, puis Aurore, Braise, Océan.
2. Regarde le fond pendant quelques secondes : les lueurs bougent doucement.
3. Dans le panneau, active « Réduire les animations » : le fond s'arrête.
4. Recharge la page : le thème et le réglage sont conservés.
5. Teste aussi la page de connexion (déconnexion) et la version téléphone.
6. Si un texte te paraît difficile à lire dans un thème, dis-moi lequel et où.

## Commit
```powershell
cd F:\dev\catalogue
git add -A
git commit -m "etape 12: themes de couleur (neon, aurore, braise, ocean), fond anime, petites animations"
git tag etape-12
git push; git push --tags
```
