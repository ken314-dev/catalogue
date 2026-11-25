import { app } from "./app";
import { env } from "./core/env";

console.log(`API démarrée sur http://localhost:${env.PORT}`);

export default {
  port: env.PORT,
  fetch: app.fetch,
};
