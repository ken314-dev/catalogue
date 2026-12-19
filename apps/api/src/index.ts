import { app } from "./app";
import { env } from "./core/env";
import { warmUpEmbeddings } from "./modules/indexing";

console.log(`API démarrée sur http://localhost:${env.PORT}`);
if (process.env.NODE_ENV !== "test") void warmUpEmbeddings();

export default {
  port: env.PORT,
  fetch: app.fetch,
  // Délai sans réponse avant que Bun coupe la requête (10 s par défaut, trop court : le premier chargement du modèle de recherche par le sens et la lecture d'un gros document dépassent 10 s).
  idleTimeout: 120,
};
