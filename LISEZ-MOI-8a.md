# Étape 8a : page Aperçu et modification des fiches

Pas de nouvelle migration. Une nouvelle dépendance : pdfjs-dist (lecteur PDF).

## Installer
1. Copie le contenu du zip dans F:\dev\catalogue en acceptant de remplacer les fichiers.
2. Dans F:\dev\catalogue : `bun install`
3. Tests : `bun run test` (attendu : 64 tests API réussis, aucun échec)
4. Lancer : `bun run dev:api` et `bun run dev:web`

## À vérifier dans le navigateur
- Clic sur un fichier (bibliothèque, accueil, grille, liste) : ouvre la page Aperçu (adresse /bibliotheque/fichier/...), menu Bibliothèque reste actif, fil d'Ariane "Bibliothèque / dossier" au-dessus du titre.
- PDF : pages précédente / suivante (ou flèches du clavier), "Plein écran", "Type : PDF, N pages".
- Audio : lecture / pause, ±10 s, vitesse (1×, 1,25×, 1,5×, 2×, 0,75×), clic sur l'onde pour se placer.
- Photo : flèches précédente / suivante parmi les photos du même dossier, compteur "i / n", double clic pour zoomer, balayage sur téléphone, plein écran.
- Word, Excel, PowerPoint... : message "Ce format ne s'affiche pas dans le navigateur" et bouton Télécharger.
- Carte Informations : Catégorie, Thème(s), Événement, Date du document, Importé le, Dossier, Type, Taille, Ajouté par, Description.
- "Modifier" (admin, ou contributeur sur ses fichiers) : titre, catégorie, dossier, événement, date, description, thèmes ; la page se met à jour sans rechargement.
- "Mettre à la corbeille" depuis la page, puis retour à la bibliothèque.
- Lecteur : aucune modification pour le rôle lecteur (pas de bouton Modifier ni corbeille).

## Reporté à l'étape 8b
Favori (étoile, page Favoris), miniatures, "Partager par lien".

## Git
git add -A
git commit -m "etape 8a: page Apercu (PDF, audio, photo) et modification des fiches"
git tag etape-8a
