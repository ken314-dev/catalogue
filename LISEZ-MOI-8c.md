# Étape 8c : partager par lien

Un fichier peut être envoyé à quelqu'un qui n'a pas de compte, par une adresse qui expire et que l'on peut révoquer.

## Ce que ça fait
- Sur la page d'un fichier, la carte **Partager par lien** (visible pour l'administrateur et pour le contributeur propriétaire du fichier) : durée de 1, 7, 30 ou 90 jours (7 par défaut), bouton **Copier**, **Révoquer le lien**, nombre d'ouvertures.
- Le lien s'ouvre **sans compte** sur `/partage/...` : PDF, audio et photos se lisent dans la page, **tous les formats** (Word, Excel...) se téléchargent avec le bouton Télécharger.
- Un seul lien par fichier : en créer un nouveau remplace l'ancien (l'ancien cesse de marcher).
- Le lien n'est affiché **qu'à sa création**. Le serveur n'en garde que l'empreinte (comme un mot de passe). Si tu l'as perdu, crée-en un nouveau.
- Le fichier passe par l'API (jamais un lien direct vers le stockage) : expiration, révocation et corbeille agissent immédiatement.
- Lien faux, expiré ou révoqué : même message dans tous les cas. Plus de 20 essais ratés en 10 minutes depuis la même adresse : blocage temporaire (429).
- Journal : `share_create`, `share_revoke`, `share_open`, `share_download`.

## Fichiers
Copie le contenu du zip dans `F:\dev\catalogue` en acceptant de remplacer les fichiers.
Pas de nouvelle dépendance, pas de `bun install`.

## Commandes (PowerShell, dans F:\dev\catalogue)
```
bun run migrate
cd apps\api
bun run test
cd ..\..
bun run dev:api
bun run dev:web
```
`bun run migrate` applique la migration `006_share_links.sql` (la table `share_links`, jamais utilisée jusqu'ici, est refaite).

## Résultat attendu
- Migration : `006_share_links.sql` appliquée.
- Tests API : **88 pass, 0 fail** (72 + 16 nouveaux, dans `tests/shares.test.ts`).
- Sur le site : ouvre un PDF, descends à **Partager par lien**, clique **Créer le lien**, copie-le, ouvre-le dans une fenêtre de navigation privée (sans connexion) : le PDF s'affiche et le bouton Télécharger marche. Teste ensuite **Révoquer le lien**, puis recharge la fenêtre privée : message « Ce lien n'existe pas, a expiré ou a été révoqué. »

## Commit
```
git add .
git commit -m "etape 8c: partager par lien (liens publics, expiration, revocation, telechargement)"
git tag etape-8c
git push --follow-tags
```

## Pour plus tard (étape 13, mise en ligne)
Cloudflare Pages doit renvoyer `index.html` pour toutes les adresses (règle « SPA fallback »), sinon `/partage/...` donnerait une page 404 à l'ouverture directe. On le réglera à ce moment-là.
