# Diagnostic 4 : que fait la base pendant le test qui expire

Script en lecture seule : il ne modifie rien. Il regarde toutes les 4 secondes les requêtes en cours dans ta base et affiche celles qui attendent (verrou, calcul, etc.).

Il faut deux fenêtres PowerShell.

Fenêtre 1 :
```powershell
cd F:\dev\catalogue\apps\api
bun scripts/diagnostic-attente.ts
```
Elle affiche « Surveillance lancée ». Laisse-la ouverte.

Fenêtre 2 (tout de suite après) :
```powershell
cd F:\dev\catalogue\apps\api
bun test tests/search.test.ts --timeout 120000
```
(Le fichier entier : le test « mode intelligent » a besoin des tests qui le précèdent, il ne marche pas seul.)

Attends la fin du test (au plus 2 à 3 minutes), puis copie ici ce qu'affiche la fenêtre 1 (les lignes numérotées [x s]). Si une ligne ressemble à un mot de passe ou à une adresse de base de données, masque-la.
