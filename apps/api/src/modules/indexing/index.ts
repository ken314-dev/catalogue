// Interface publique du module : seul ce fichier est importé par le reste de l'API.
export { indexingRoutes, searchRoutes } from "./indexing.routes";
export { scheduleIndexing } from "./indexing.service";
export { excerpt, highlight, levelFor, metadataFoundIn, plain, queryWords, thresholdsFor } from "./catalog-search";
export type { Relevance } from "./catalog-search";
export { EmbeddingError, getEmbeddingProvider, warmUpEmbeddings } from "./embeddings";
export { semanticState } from "./indexing.service";
export { MARK_END, MARK_START } from "./search.service";
