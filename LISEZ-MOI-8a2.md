# Étape 8a2 : volet des dossiers plus grand

Un seul fichier change : apps/web/src/features/library/FolderPanel.tsx. Aucune commande d'installation.

## Ce qui change (ordinateur)
- Largeur 280 px (au lieu de 240).
- Hauteur qui suit le nombre de dossiers, jusqu'à la hauteur de l'écran (moins l'en-tête), puis la liste défile jusqu'au dernier dossier.
- Le volet reste accroché en haut quand tu fais défiler les fichiers.
- Le nom complet d'un dossier s'affiche en infobulle au survol.
- Téléphone : inchangé.

## Git
git add -A
git commit -m "etape 8a2: volet des dossiers plus grand (hauteur dynamique, largeur 280, fixe au defilement)"
git tag etape-8a2
