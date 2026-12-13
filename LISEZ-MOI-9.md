# Étape 9 : Administration

Remplace ou ajoute les fichiers de ce zip dans F:\dev\catalogue en gardant les mêmes dossiers.

## 1. Appliquer la migration (ajoute la colonne « compte désactivé »)

```powershell
cd F:\dev\catalogue
bun run migrate
```
Attendu : la migration 007_users_disabled.sql est appliquée.

## 2. Tests de l'API

```powershell
cd apps\api
bun test --timeout 300000
```
Attendu : 98 pass, 0 fail (dont 10 nouveaux tests dans tests/admin.test.ts).

## 3. Lancer le site

```powershell
cd F:\dev\catalogue
bun run dev:api      # un terminal
bun run dev:web      # un autre terminal
```

## 4. À vérifier dans Administration (connecté en administrateur)

- Utilisateurs : créer un compte (bouton « Générer » pour le mot de passe provisoire), modifier nom et rôle, réinitialiser le mot de passe, désactiver puis réactiver. Un compte désactivé ne peut plus se connecter, même s'il l'était déjà. Tu ne peux ni te désactiver ni changer ton propre rôle, et le dernier administrateur actif est protégé.
- Catégories : créer, renommer, changer la couleur. Supprimer est refusé tant qu'une catégorie contient des fichiers (corbeille comprise).
- Thèmes et Événements : renommer, fusionner (les fichiers passent sur l'élément conservé), supprimer. Un événement garde sa date, modifiable.
- Miniatures : le bouton « Créer les miniatures manquantes » les génère dans le navigateur (PDF et photos). Garde l'onglet ouvert pendant le traitement ; « Arrêter » est possible à tout moment.
- Journal : les actions s'affichent en phrases. Case à cocher pour voir aussi consultations et téléchargements ; « Afficher les actions plus anciennes » charge la suite.
- Système : les trois cartes d'état (API, base, stockage).

## 5. Notes

- La règle « toujours au moins un administrateur actif » est codée mais non testée automatiquement (il faudrait désactiver de vrais administrateurs).
- Seuls les administrateurs accèdent à /admin (contributeur et lecteur reçoivent un refus).

## 6. Commit et étiquette

```powershell
git add .
git commit -m "etape 9: administration (utilisateurs, categories, themes, evenements, miniatures, journal)"
git tag etape-9
git push origin main --tags
```

Quand tout est bon, dis « tout est bon » : on passe à l'étape 10 (recherche dans le contenu).
