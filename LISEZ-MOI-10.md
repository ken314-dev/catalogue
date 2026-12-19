# Étape 10 : recherche dans le contenu des documents

Copie les fichiers de ce zip dans F:\dev\catalogue en gardant les mêmes dossiers.

## 1. Installer les trois bibliothèques et appliquer la migration

```powershell
cd F:\dev\catalogue\apps\api
bun add unpdf fflate @huggingface/transformers
cd F:\dev\catalogue
bun run migrate
```
- unpdf lit le texte des PDF, fflate ouvre les fichiers Word, Excel, PowerPoint et OpenDocument, @huggingface/transformers fait tourner le modèle local.
- bun add modifie package.json et bun.lock : c'est normal, ils seront dans ton commit.
- Un message « Blocked 2 postinstalls » peut s'afficher : ne rien faire. Si, plus tard, le test du modèle parle de « onnxruntime » ou d'un fichier « .node » introuvable, lance `bun pm trust onnxruntime-node` dans apps\api puis relance l'API.
- Attendu pour la migration : 008_indexing.sql appliquée.

## 2. Tests de l'API

```powershell
cd F:\dev\catalogue\apps\api
bun test --timeout 300000
```
Attendu : 118 pass, 0 fail (dont 20 nouveaux tests dans tests\indexing.test.ts). Lance bien la commande depuis apps\api : ce dossier contient ton .env. Ces tests utilisent un faux modèle : ils ne téléchargent rien.

## 3. Essayer dans le site

```powershell
cd F:\dev\catalogue
bun run dev:api
bun run dev:web
```
Va dans Administration > Indexation (nouvel onglet).
1. Clique sur « Tester le modèle ». Au premier essai, le modèle local (environ 120 Mo) est téléchargé : compte une à deux minutes. Attendu : « 384 dimensions », et une ressemblance plus forte entre les deux phrases de même sens qu'entre les deux phrases sans rapport. Si une erreur s'affiche, envoie-moi son texte (jamais le contenu de ton .env).
2. Clique sur « Indexer N documents ». Une barre de progression avance ; laisse la page ouverte. À la fin : le nombre de documents lus, sans texte (PDF scannés), non lisibles (anciens doc, xls, ppt) ou en erreur.
3. Dans « Essayer la recherche », cherche un mot présent dans un de tes PDF ou Word, en mode « Mots-clés » : le résultat montre le titre, la page (PDF) et un extrait avec le mot surligné. Les accents et les majuscules sont ignorés (« jeune » trouve « jeûne »).
4. Cherche ensuite une idée en mode « Par le sens » (par exemple « réunion des responsables » pour un document qui parle de « comité de direction »). Les résultats les plus proches sortent en premier, avec une note de similarité.
Les nouveaux documents ajoutés ensuite sont lus automatiquement, en arrière-plan.

## 4. Ce qui est lu, et ce qui ne l'est pas

| Format | Texte lu |
|---|---|
| PDF avec texte | oui, page par page |
| docx, odt, rtf, txt, md | oui |
| pptx, odp | oui, une page par diapositive |
| xlsx, ods, csv | les mots (libellés, noms, commentaires), pas les chiffres |
| PDF scanné (image) | non : « sans texte » (pas d'OCR prévu) |
| doc, xls, ppt (anciens) | non : recherche par titre, catégorie, thèmes et événement |
| audios et photos | non : métadonnées seulement |

Un fichier de plus de 40 Mo n'est pas lu. Un fichier abîmé ou protégé par mot de passe est compté « en erreur » avec la raison ; « Indexer » le réessaie.

## 5. Changer de fournisseur de recherche par le sens

Le choix se fait dans apps\api\.env (jamais colle ces valeurs dans le chat). Après chaque changement : arrête l'API (Ctrl+C), relance `bun run dev:api`, puis Administration > Indexation > « Tester le modèle » > « Indexer N documents ». Les vecteurs de deux modèles ne sont pas comparables : le site détecte le changement et propose de tout recalculer. Les recherches par mots-clés continuent de marcher pendant ce temps.

### A. Gemini (Google), sans changer la base
1. Crée une clé sur Google AI Studio (aistudio.google.com, « Get API key »).
2. Dans .env :
```
EMBEDDING_PROVIDER=gemini
GEMINI_API_KEY=ta-cle
```
Les vecteurs ont 384 dimensions comme la base : rien d'autre à faire. Attention : sur l'offre gratuite, Google peut utiliser les textes envoyés ; évite-le pour des documents confidentiels.

### B. Cloudflare Workers AI (modèle bge-m3), avec changement de la base
1. Dans le tableau de bord Cloudflare : note l'identifiant de ton compte, et crée un jeton d'API avec la permission « Workers AI ». Regarde dans ton tableau de bord le quota gratuit quotidien ; au-delà, la page du modèle indique $0,0118 par million de tokens.
2. Dans .env :
```
EMBEDDING_PROVIDER=cloudflare
CLOUDFLARE_ACCOUNT_ID=ton-identifiant
CLOUDFLARE_AI_TOKEN=ton-jeton
```
3. Ce modèle produit 1024 dimensions : la colonne de la base doit suivre. Dans Supabase > SQL Editor, exécute :
```sql
drop index if exists chunks_embedding_idx;
update chunks set embedding = null;
alter table chunks alter column embedding type vector(1024);
create index chunks_embedding_idx on chunks using hnsw (embedding vector_cosine_ops);
```
Tant que ce SQL n'est pas fait, l'onglet Indexation affiche : « La base attend des vecteurs de 384 dimensions, le modèle en produit 1024 », et la recherche par le sens est mise en pause (les mots-clés marchent).

### C. Revenir au modèle local
Dans .env : `EMBEDDING_PROVIDER=local` (ou supprime la ligne). Si tu étais passé à Cloudflare, remets la colonne en 384 :
```sql
drop index if exists chunks_embedding_idx;
update chunks set embedding = null;
alter table chunks alter column embedding type vector(384);
create index chunks_embedding_idx on chunks using hnsw (embedding vector_cosine_ops);
```

### D. Tout désactiver sauf les mots-clés
`EMBEDDING_PROVIDER=none`.

## 6. À savoir

- Le modèle local occupe environ 400 à 500 Mo de mémoire quand il travaille. L'hébergement gratuit prévu pour l'API (Render, 512 Mo) risque d'être trop juste : à l'étape 13, on utilisera probablement Gemini ou Cloudflare en ligne et le modèle local sur ton PC. On en reparlera avant le déploiement.
- Je n'ai pas pu télécharger le modèle depuis mon environnement : le test du modèle sur ton PC est la vraie validation. Les connexions à Gemini et à Cloudflare ont été vérifiées avec des réponses simulées seulement, pas avec de vrais comptes.
- Les notes de similarité du modèle local sont toujours assez hautes (les phrases sans rapport obtiennent déjà 0,7 environ) : à l'étape 11, on réglera les étiquettes « Très pertinent » et « Pertinent » avec tes vrais documents.

## 7. Commit et étiquette

```powershell
cd F:\dev\catalogue
git add .
git commit -m "etape 10: recherche dans le contenu (extraction, passages, mots-cles, sens, indexation admin)"
git tag etape-10
git push origin main --tags
```

Quand tout est bon, dis « tout est bon » : on passe à l'étape 11 (page de recherche).
