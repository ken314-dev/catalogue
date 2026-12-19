# Étape 11b : expliquer un résultat de recherche

Deux boutons sous chaque résultat de la page Recherche :

- **Comprendre ce résultat** (tout le monde) : explication calculée sur ton serveur. Elle montre les passages à lire (avec la page pour un PDF), les mots trouvés et manquants, le niveau de pertinence et les informations de la fiche. Gratuite, rien ne sort du serveur.
- **Explication par Gemini** (administrateurs et contributeurs) : un court texte rédigé par l'IA de Google. Un encadré rappelle à chaque fois les avantages et les risques, et rien ne part avant « Envoyer à Gemini ».

Nouveautés associées :

- Option **Confidentiel**, sur un fichier (bouton « Modifier » de sa fiche) ou sur une catégorie entière (Administration > Catégories). Un document confidentiel n'a jamais d'explication Gemini. Une catégorie confidentielle rend confidentiels tous ses fichiers.
- Administration > **Assistant IA** : interrupteur (éteint par défaut), état de la clé, modèle, nombre d'envois, nombre de documents confidentiels.
- Chaque envoi à Gemini est inscrit dans le **Journal** (qui, quel document, quelle question).
- Limite : 30 explications Gemini par personne et par heure. Une même question sur un même document est gardée en mémoire et n'est pas renvoyée à Google.
- Seuls 3 passages au plus (et la fiche du document) sont envoyés, jamais le fichier entier.

## 1. Installer

Décompresse le zip à la racine du projet (F:\dev\catalogue), en acceptant de remplacer les fichiers. Il ne contient aucun package.json.

```powershell
cd F:\dev\catalogue\apps\api
bun run migrate
```

Résultat attendu : la migration `009_explain.sql` est appliquée (colonne `confidential`, tables `app_settings` et `explanations`).

## 2. (Facultatif) Activer Gemini

L'explication locale marche sans rien. Pour Gemini, ajoute dans `apps\api\.env` (écris-la toi-même, ne la colle jamais dans le chat) :

```
GEMINI_API_KEY=ta-cle
# GEMINI_MODEL=gemini-2.5-flash
```

Relance l'API, puis allume l'interrupteur dans Administration > Assistant IA.

## 3. Vérifier

```powershell
cd F:\dev\catalogue\apps\api
bunx tsc --noEmit
bun test --timeout 300000
cd ..\web
bunx tsc -b
```

Résultat attendu dans mon environnement : 137 tests réussis (129 + 8 nouveaux), aucune erreur TypeScript.
Rappel : les deux tests « par le sens » qui bloquaient chez toi (étape 10) sont un point ouvert à part ; ils n'ont pas de lien avec cette étape.

## 4. Vérifier à la main

1. Recherche > « Contenu des documents » > un mot présent dans un document > **Comprendre ce résultat** : passages surlignés, mots trouvés.
2. Administration > Assistant IA : interrupteur éteint ; sur la page Recherche le bouton Gemini est grisé avec la raison.
3. Allume l'interrupteur sans clé : le bouton reste grisé (« clé non configurée »).
4. Avec une clé : clic sur Gemini > encadré avantages/risques > Annuler n'envoie rien ; « Envoyer à Gemini » donne le texte.
5. Fiche d'un fichier > Modifier > coche **Confidentiel** : le bouton Gemini est grisé pour ce fichier. Idem pour une catégorie marquée confidentielle.
6. Journal : une ligne « Explication Gemini » avec le lien vers le fichier.

## Commit

```powershell
cd F:\dev\catalogue
git add -A
git commit -m "etape 11b: explications des resultats (locale et Gemini), option confidentiel"
git tag etape-11b
git push; git push --tags
```
