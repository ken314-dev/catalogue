# Étape 10b : modèle local placé dans le projet (sans téléchargement automatique)

Le modèle de recherche par le sens (multilingual-e5-small, environ 135 Mo au total) se place à la main dans le projet. L'API le lit alors sur le disque : plus aucune connexion Internet n'est nécessaire pour l'utiliser. Si le dossier n'existe pas, l'API retente le téléchargement automatique (trois essais), comme avant.

## 1. Remplacer trois fichiers

Copie ce zip dans F:\dev\catalogue (mêmes dossiers) : apps\api\src\modules\indexing\embeddings.ts, apps\api\src\core\env.ts, apps\api\tests\indexing.test.ts.

## 2. Télécharger les fichiers du modèle (reprise automatique en cas de coupure)

```powershell
cd F:\dev\catalogue\apps\api
New-Item -ItemType Directory -Force -Path models\Xenova\multilingual-e5-small\onnx | Out-Null
cd models\Xenova\multilingual-e5-small
$b = "https://huggingface.co/Xenova/multilingual-e5-small/resolve/main"
$o = "-L","-C","-","--retry","30","--retry-all-errors","--retry-delay","3"
curl.exe @o -o config.json "$b/config.json"
curl.exe @o -o tokenizer_config.json "$b/tokenizer_config.json"
curl.exe @o -o special_tokens_map.json "$b/special_tokens_map.json"
curl.exe @o -o tokenizer.json "$b/tokenizer.json"
curl.exe @o -o onnx\model_quantized.onnx "$b/onnx/model_quantized.onnx"
```
- Le dernier fichier (environ 118 Mo) est le long. Si la connexion tombe, curl réessaie tout seul et reprend là où il s'était arrêté. Si la commande s'arrête quand même, relance simplement la même ligne : elle continue sans tout recommencer.
- Autre moyen : ouvre chaque adresse dans ton navigateur (Edge et Chrome savent reprendre un téléchargement interrompu) et enregistre le fichier au bon endroit :
  - https://huggingface.co/Xenova/multilingual-e5-small/resolve/main/config.json
  - https://huggingface.co/Xenova/multilingual-e5-small/resolve/main/tokenizer_config.json
  - https://huggingface.co/Xenova/multilingual-e5-small/resolve/main/special_tokens_map.json
  - https://huggingface.co/Xenova/multilingual-e5-small/resolve/main/tokenizer.json
  - https://huggingface.co/Xenova/multilingual-e5-small/resolve/main/onnx/model_quantized.onnx (à mettre dans le sous-dossier onnx)

## 3. Vérifier ce qui est arrivé

```powershell
cd F:\dev\catalogue\apps\api\models
Get-ChildItem -Recurse -File | Select-Object FullName, Length
```
Tailles attendues (environ) : config.json 658 octets, special_tokens_map.json 167 octets, tokenizer_config.json 443 octets, tokenizer.json 17 Mo, onnx\model_quantized.onnx 118 Mo. Un fichier beaucoup plus petit est incomplet : relance sa ligne curl.

## 4. Empêcher Git d'envoyer le modèle sur GitHub (obligatoire)

GitHub refuse les fichiers de plus de 100 Mo : le modèle fait 118 Mo, un `git push` échouerait.

```powershell
cd F:\dev\catalogue
Add-Content .gitignore "apps/api/models/"
git status
```
`git status` ne doit pas mentionner apps/api/models. (Le modèle n'a pas besoin d'être sur GitHub : chaque poste ou serveur le place lui-même.)

## 5. Essayer

Arrête l'API (Ctrl+C) et relance `bun run dev:api`, puis Administration > Indexation > « Tester le modèle ». Cette fois la réponse doit venir en quelques secondes, sans téléchargement : « 384 dimensions », et une ressemblance plus forte entre les deux phrases de même sens.

Messages possibles :
- « Le dossier du modèle est incomplet... Fichiers manquants : ... » : un des cinq fichiers n'est pas au bon endroit (le chemin doit être apps\api\models\Xenova\multilingual-e5-small\...).
- « Lecture du modèle placé dans ... impossible » : colle-moi le texte, sans rien d'autre.

## 6. Tests (facultatif)

```powershell
cd F:\dev\catalogue\apps\api
bun test --timeout 300000
```
Attendu : 119 pass, 0 fail (un test de plus que l'étape 10, sur la vérification du dossier du modèle).

## 7. Commit et étiquette

```powershell
cd F:\dev\catalogue
git add .
git commit -m "etape 10b: modele local lu depuis apps/api/models (sans telechargement), nouveaux essais automatiques"
git tag etape-10b
git push origin main --tags
```
(Si l'étape 10 n'est pas encore commitée, un seul commit « etape 10 » avec le tag etape-10 suffit.)
