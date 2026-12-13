# Étape 8d : défilement par zones (comme l'Explorateur Windows) et cartes rétractables

Ce zip remplace la première version de 8d (il contient tous les fichiers de 8d).

## Ce que ça change
- Sur ordinateur et tablette large, la page entière ne défile plus. Le menu de gauche et l'en-tête (titre, recherche) restent en place sur toutes les pages.
- **Bibliothèque** : trois zones défilent séparément (menu de gauche, volet des dossiers, liste des fichiers). Onglets, tri, Ajouter et filtres restent fixes.
- **Accueil** : les trois cartes du haut (Documents, Audios, Photos) restent fixes. Dessous, la colonne de gauche (Consultations et Événements récents) et la colonne de droite (Derniers ajouts) défilent chacune séparément, selon la position du curseur.
- **Aperçu d'un fichier** : le lecteur (à gauche) et la colonne de droite (Actions, Informations, Partager par lien) défilent séparément.
- Pages à un seul bloc (Favoris, Corbeille, Administration, Recherche) : l'en-tête reste fixe et le contenu défile dessous.
- **Page Aperçu** : Actions reste visible ; « Informations » et « Partager par lien » sont deux cartes repliées. Un clic sur le titre déroule le contenu, un deuxième clic le replie.
- Sur téléphone, rien ne change : la page défile normalement.

## Fichiers
Copie le contenu du zip dans `F:\dev\catalogue` en acceptant de remplacer les fichiers. Seul le site change (aucune migration, aucune installation, l'API ne change pas).

## Commandes (PowerShell, dans F:\dev\catalogue)
```
bun run dev:api
bun run dev:web
```

## À vérifier
1. Accueil : place le curseur sur Consultations et fais défiler : les trois cartes du haut et Derniers ajouts ne bougent pas. Puis place-le sur Derniers ajouts.
2. Ouvre un fichier : fais défiler la colonne de droite sans que le lecteur bouge, et inversement.
3. Bibliothèque : liste des fichiers, volet des dossiers, menu de gauche, chacun seul.
4. Fenêtre réduite à la taille d'un téléphone : la page défile normalement.

## Commit
```
git add .
git commit -m "etape 8d: defilement par zones (explorateur) et cartes retractables"
git tag etape-8d
git push --follow-tags
```
