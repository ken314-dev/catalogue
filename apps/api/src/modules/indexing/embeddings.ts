// Calcul des embeddings (vecteurs de sens). Un seul point d'entrée : getEmbeddingProvider().
// Le fournisseur se choisit dans apps/api/.env avec EMBEDDING_PROVIDER : local (défaut), gemini, cloudflare, none.
// La colonne chunks.embedding a une dimension fixe (384 à l'origine) : le fournisseur choisi doit produire cette dimension (voir le guide pour en changer).
import { join, resolve, sep } from "node:path";
import { env } from "../../core/env";

export type EmbedKind = "passage" | "query";

export type EmbeddingProvider = {
  name: string;
  model: string;
  dimension: number;
  embed(texts: string[], kind: EmbedKind): Promise<number[][]>;
};

export class EmbeddingError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "EmbeddingError";
  }
}

// Identifiant stocké avec chaque fichier : quand il change (autre modèle), le fichier est à recalculer.
export const modelTag = (p: EmbeddingProvider): string => `${p.name}:${p.model}:${p.dimension}`;

export function normalize(v: number[]): number[] {
  let sum = 0;
  for (const x of v) sum += x * x;
  const norm = Math.sqrt(sum) || 1;
  return v.map((x) => x / norm);
}

const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));

// Appel HTTP avec deux nouvelles tentatives si le service est saturé (429) ou en panne passagère (5xx).
async function postJson(url: string, headers: Record<string, string>, body: unknown, label: string): Promise<any> {
  let last = "";
  for (let attempt = 0; attempt < 3; attempt++) {
    let res: Response;
    try {
      res = await fetch(url, { method: "POST", headers: { "Content-Type": "application/json", ...headers }, body: JSON.stringify(body) });
    } catch {
      throw new EmbeddingError(`${label} : service injoignable (connexion Internet ?).`);
    }
    if (res.ok) return res.json();
    last = `${res.status} ${(await res.text().catch(() => "")).slice(0, 200)}`;
    if (res.status !== 429 && res.status < 500) break;
    await wait(1500 * (attempt + 1));
  }
  throw new EmbeddingError(`${label} : refus du service (${last}). Vérifie la clé et les quotas.`);
}

// --- Modèle local : multilingual-e5-small (gratuit, 384 dimensions, comprend le français), exécuté sur ce serveur.
export const LOCAL_MODEL = "Xenova/multilingual-e5-small";

// Fichiers du modèle à placer dans apps/api/models/Xenova/multilingual-e5-small/ pour travailler sans Internet.
export const LOCAL_MODEL_FILES = ["config.json", "tokenizer.json", "tokenizer_config.json", "special_tokens_map.json", "onnx/model_quantized.onnx"];

// Dossier des modèles téléchargés à la main (par défaut apps/api/models, ignoré par Git : le modèle dépasse la limite de 100 Mo de GitHub).
export const modelsDir = (): string => resolve(env.EMBEDDING_MODEL_DIR ?? join(import.meta.dir, "..", "..", "..", "models"));

// État du dossier : tous les fichiers présents (usable), aucun (empty, le modèle sera téléchargé), ou une partie (missing non vide).
export async function localModelFiles(dir: string = modelsDir()): Promise<{ present: string[]; missing: string[] }> {
  const present: string[] = [];
  const missing: string[] = [];
  for (const f of LOCAL_MODEL_FILES) ((await Bun.file(join(dir, LOCAL_MODEL, f)).exists()) ? present : missing).push(f);
  return { present, missing };
}

function localProvider(): EmbeddingProvider {
  let extractor: any = null;
  let loading: Promise<any> | null = null;
  const load = () =>
    (loading ??= (async () => {
      // 1. Modèle placé dans le projet : lu sur le disque, aucune connexion Internet.
      const dir = modelsDir();
      const files = await localModelFiles(dir);
      const onDisk = files.present.length > 0;
      if (onDisk && files.missing.length > 0) {
        loading = null;
        throw new EmbeddingError(`Le dossier du modèle est incomplet (${join(dir, LOCAL_MODEL)}). Fichiers manquants : ${files.missing.join(", ")}.`);
      }
      const spec = "@huggingface/transformers";
      let lib: any;
      try {
        lib = await import(spec);
      } catch {
        loading = null;
        throw new EmbeddingError("Le modèle local n'est pas installé : lance « bun add @huggingface/transformers » dans apps\\api.");
      }
      if (onDisk) {
        lib.env.localModelPath = dir + sep;
        lib.env.allowLocalModels = true;
        lib.env.allowRemoteModels = false;
      } else if (env.EMBEDDING_CACHE_DIR) lib.env.cacheDir = env.EMBEDDING_CACHE_DIR;
      // 2. Sinon : téléchargement au premier lancement, avec trois essais (les connexions instables coupent parfois).
      let lastError = "";
      for (let attempt = 1; attempt <= (onDisk ? 1 : 3); attempt++) {
        try {
          extractor = await lib.pipeline("feature-extraction", LOCAL_MODEL, { dtype: "q8" });
          return extractor;
        } catch (err) {
          lastError = (err as Error).message;
          if (attempt < 3 && !onDisk) await wait(3000);
        }
      }
      loading = null;
      throw new EmbeddingError(
        onDisk
          ? `Lecture du modèle placé dans ${join(dir, LOCAL_MODEL)} impossible : ${lastError}`
          : `Téléchargement du modèle local impossible (connexion Internet nécessaire, environ 135 Mo) : ${lastError}. Solution : place les fichiers du modèle à la main dans ${join(dir, LOCAL_MODEL)} (voir LISEZ-MOI-10b.md).`,
      );
    })());
  let chain: Promise<unknown> = Promise.resolve();
  return {
    name: "local",
    model: LOCAL_MODEL,
    dimension: 384,
    async embed(texts, kind) {
      // Le modèle e5 demande un préfixe selon l'usage.
      const prefix = kind === "query" ? "query: " : "passage: ";
      const run = async () => {
        const ex = await load();
        const out: number[][] = [];
        for (let i = 0; i < texts.length; i += 8) {
          const t = await ex(texts.slice(i, i + 8).map((x) => prefix + x), { pooling: "mean", normalize: true });
          out.push(...(t.tolist() as number[][]));
        }
        return out;
      };
      // Un calcul à la fois : le modèle occupe déjà le processeur.
      const result = chain.then(run, run);
      chain = result.catch(() => {});
      return result;
    },
  };
}

// --- Gemini (Google) : gemini-embedding-001 accepte une dimension de sortie choisie, ici 384 comme la base.
function geminiProvider(): EmbeddingProvider {
  const model = "gemini-embedding-001";
  const dimension = 384;
  return {
    name: "gemini",
    model,
    dimension,
    async embed(texts, kind) {
      if (!env.GEMINI_API_KEY) throw new EmbeddingError("GEMINI_API_KEY manque dans apps/api/.env.");
      const out: number[][] = [];
      for (let i = 0; i < texts.length; i += 50) {
        const data = await postJson(
          `https://generativelanguage.googleapis.com/v1beta/models/${model}:batchEmbedContents`,
          { "x-goog-api-key": env.GEMINI_API_KEY },
          { requests: texts.slice(i, i + 50).map((text) => ({ model: `models/${model}`, content: { parts: [{ text }] }, taskType: kind === "query" ? "RETRIEVAL_QUERY" : "RETRIEVAL_DOCUMENT", outputDimensionality: dimension })) },
          "Gemini",
        );
        const items = data?.embeddings;
        if (!Array.isArray(items)) throw new EmbeddingError("Gemini : réponse inattendue.");
        // Une dimension réduite n'est pas normalisée par le service : on le fait ici.
        out.push(...items.map((e: { values: number[] }) => normalize(e.values)));
      }
      return out;
    },
  };
}

// --- Cloudflare Workers AI : bge-m3 (multilingue), 1024 dimensions : la colonne de la base doit passer à vector(1024) (voir le guide).
function cloudflareProvider(): EmbeddingProvider {
  const model = "@cf/baai/bge-m3";
  return {
    name: "cloudflare",
    model,
    dimension: 1024,
    async embed(texts) {
      if (!env.CLOUDFLARE_ACCOUNT_ID || !env.CLOUDFLARE_AI_TOKEN) throw new EmbeddingError("CLOUDFLARE_ACCOUNT_ID et CLOUDFLARE_AI_TOKEN manquent dans apps/api/.env.");
      const out: number[][] = [];
      for (let i = 0; i < texts.length; i += 20) {
        const data = await postJson(
          `https://api.cloudflare.com/client/v4/accounts/${env.CLOUDFLARE_ACCOUNT_ID}/ai/run/${model}`,
          { Authorization: `Bearer ${env.CLOUDFLARE_AI_TOKEN}` },
          { text: texts.slice(i, i + 20) },
          "Cloudflare",
        );
        const vectors = data?.result?.data;
        if (!Array.isArray(vectors)) throw new EmbeddingError("Cloudflare : réponse inattendue.");
        out.push(...(vectors as number[][]).map(normalize));
      }
      return out;
    },
  };
}

let cached: { key: string; provider: EmbeddingProvider | null } | null = null;

// null = recherche par le sens désactivée (EMBEDDING_PROVIDER=none).
export function getEmbeddingProvider(): EmbeddingProvider | null {
  const key = env.EMBEDDING_PROVIDER;
  if (cached?.key === key) return cached.provider;
  let provider: EmbeddingProvider | null;
  switch (key) {
    case "none": provider = null; break;
    case "local": provider = localProvider(); break;
    case "gemini": provider = geminiProvider(); break;
    case "cloudflare": provider = cloudflareProvider(); break;
    default: throw new EmbeddingError(`EMBEDDING_PROVIDER « ${key} » inconnu : choisis local, gemini, cloudflare ou none.`);
  }
  cached = { key, provider };
  return provider;
}

// Pour les tests : remplace le fournisseur (null pour revenir à la configuration).
export function setEmbeddingProviderForTests(provider: EmbeddingProvider | null | undefined): void {
  cached = provider === undefined ? null : { key: env.EMBEDDING_PROVIDER, provider };
}

// Au démarrage de l'API : charge le modèle local en arrière-plan, pour que la première recherche par le sens n'attende pas.
export async function warmUpEmbeddings(): Promise<void> {
  try {
    const provider = getEmbeddingProvider();
    if (!provider || provider.name !== "local") return;
    const t = performance.now();
    await provider.embed(["échauffement"], "query");
    console.log(`Modèle de recherche par le sens prêt (${Math.round(performance.now() - t)} ms).`);
  } catch (err) {
    console.log(`Modèle de recherche par le sens non préchargé : ${(err as Error).message}`);
  }
}
