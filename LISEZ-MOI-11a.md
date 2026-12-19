# Étape 11a : la page Recherche

Cette livraison remplace la page « Recherche » (jusqu'ici une page vide) par la vraie page de recherche.
Aucune migration de base de données : la table des recherches enregistrées existait déjà.
Aucune nouvelle dépendance.

## Ce qui change pour toi

- **Un grand champ de recherche** (Ctrl K pour y aller), validé avec Entrée ou le bouton « Chercher ».
- **Trois modes** :
  - *Métadonnées* : titres, descriptions, dates, événements, thèmes, catégories, noms de fichiers. C'est le seul mode qui retrouve les audios et les photos. Les onglets Tous / Documents / Audios / Photos avec leurs nombres sont là.
  - *Contenu des documents* : les mots exacts à l'intérieur des documents (accents ignorés), avec un extrait où les mots trouvés sont surlignés et la page.
  - *Intelligente* : mots exacts et recherche par le sens, fusionnés. Chaque résultat porte une étiquette (Très pertinent, Pertinent, Peu pertinent) et la mention « Trouvé par le sens de la phrase », « Trouvé dans le contenu du document » ou « les deux ». Si le modèle n'est pas prêt, un message l'indique et les mots exacts répondent quand même.
- **Filtres** : Catégorie, Thème, Événement, Période (les mêmes que la bibliothèque), valables dans les trois modes.
- **« Ouvrir à la page N »** : un résultat PDF s'ouvre directement à la bonne page (adresse `.../fichier/ID?page=N`). Le lien de retour de la fiche ramène à la recherche, avec les mêmes critères.
- **Recherches enregistrées** : bouton « Enregistrer cette recherche » (nom au choix), volet « Recherches enregistrées » à droite (sous les résultats sur téléphone). Un clic relance la recherche avec ses critères ; la croix la supprime. Elles sont personnelles (50 au maximum par personne).
- **Recherche de l'en-tête** : depuis l'accueil, la bibliothèque mise à part, Entrée ouvre maintenant la page Recherche avec ton texte (avant : la bibliothèque). Dans la bibliothèque, elle continue de filtrer la liste au fil de la saisie.
- La recherche par métadonnées trouve aussi maintenant par **nom de catégorie**.
- Chaque résultat « par le sens » montre en petit sa **similarité** (de 0 à 1). Les seuils d'étiquettes (Très pertinent, etc.) sont des valeurs de départ pour le modèle local ; avec tes vrais documents, dis-moi si trop ou pas assez de résultats apparaissent et je les ajuste.

## Installer

Dézippe à la racine du projet (`F:\dev\catalogue`) en acceptant le remplacement des fichiers, puis, dans PowerShell :

```powershell
cd F:\dev\catalogue\apps\api
bunx tsc --noEmit
bun test --timeout 300000
cd ..\web
bunx tsc -b
cd ..\..
bun run dev:api
```
(dans un second terminal : `bun run dev:web`)

Résultat attendu : aucune erreur de type, tous les tests qui passent (129 dans mon environnement : 119 + 10 nouveaux ; le nombre peut différer chez toi si tu as d'autres fichiers de test).

## À vérifier à la main

1. Menu **Recherche** : tape un mot présent dans un titre, mode *Métadonnées* : les fichiers sortent avec « Trouvé dans : titre… ». Les onglets Audios et Photos fonctionnent.
2. Mode *Contenu des documents* : cherche un mot lu dans un PDF ou un Word : extrait surlignant le mot, bouton « Ouvrir à la page N » pour un PDF ; il t'amène à cette page.
3. Mode *Intelligente* : tape une phrase (« la réunion du dimanche »). Les résultats portent une étiquette et la similarité. (Le premier appel peut prendre une dizaine de secondes : le modèle se charge.)
4. Ajoute un filtre (catégorie, période) : les résultats suivent.
5. « Enregistrer cette recherche », donne-lui un nom, puis clique-la dans le volet de droite, puis supprime-la.
6. Sur téléphone (ou fenêtre étroite) : pas de défilement horizontal.

## Étape 10 encore à valider

L'étape 10 attend encore ton « tout est bon » : le mode *Intelligente* est le bon test que la recherche par le sens fonctionne après la correction du délai (10c).

## Git

```powershell
git add -A
git commit -m "etape 11a: page de recherche (3 modes, filtres, pertinence, ouverture a la bonne page, recherches enregistrees)"
git tag etape-11a
git push
git push --tags
```

## Fichiers livrés

API : `files/files.service.ts`, `files/index.ts`, `indexing/catalog-search.ts` (nouveau), `indexing/indexing.routes.ts`, `saved-searches/*` (nouveau), `app.ts`, `tests/search.test.ts` (nouveau).
Site : `features/search/*` (page, résultats, recherches enregistrées), `features/library/index.ts`, `features/preview/PdfViewer.tsx` et `PreviewPage.tsx` (ouverture à la page), `layout/HeaderSearch.tsx`.

## Prochaine étape : 11b

Boutons d'explication sur les résultats : « Comprendre ce résultat » (local, gratuit, privé) et « Explication par Gemini » (avec encadré des risques et avantages), interrupteur dans l'Administration, journal des envois et option « confidentiel ».
