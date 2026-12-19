import { Hono } from "hono";
import { cors } from "hono/cors";
import { env } from "./core/env";
import { adminRoutes } from "./modules/admin";
import { authRoutes } from "./modules/auth";
import { catalogRoutes } from "./modules/catalog";
import { filesRoutes, thumbRoutes, trashRoutes } from "./modules/files";
import { foldersRoutes } from "./modules/folders";
import { healthRoutes } from "./modules/health";
import { indexingRoutes, searchRoutes } from "./modules/indexing";
import { explainRoutes } from "./modules/explain";
import { savedSearchRoutes } from "./modules/saved-searches";
import { publicShareRoutes, sharesRoutes } from "./modules/shares";

// Assemblage des modules : une ligne `app.route` par module.
export const app = new Hono();

app.use("*", cors({ origin: env.CORS_ORIGIN }));

app.route("/health", healthRoutes);
app.route("/auth", authRoutes);
app.route("/catalog", catalogRoutes);
app.route("/files", filesRoutes);
app.route("/folders", foldersRoutes);
app.route("/trash", trashRoutes);
app.route("/thumbs", thumbRoutes);
app.route("/shares", sharesRoutes);
app.route("/share", publicShareRoutes);
app.route("/admin", adminRoutes);
app.route("/indexing", indexingRoutes);
app.route("/search", searchRoutes);
app.route("/saved-searches", savedSearchRoutes);
app.route("/explain", explainRoutes);
