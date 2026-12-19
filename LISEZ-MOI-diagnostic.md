# Diagnostic de la recherche par le sens

Un seul fichier : `apps/api/scripts/diagnostic-vecteurs.ts`. Il ne modifie rien dans ta base : il lit seulement, avec 20 secondes maximum par essai.

Dézippe à la racine du projet, puis :

```powershell
cd F:\dev\catalogue\apps\api
bun scripts/diagnostic-vecteurs.ts
```

Copie-colle-moi tout ce qu'il affiche (il n'affiche ni mot de passe ni adresse de base ; relis quand même avant d'envoyer).
Si une ligne dit `ERREUR ... canceling statement due to statement timeout`, c'est exactement ce que je cherche.
