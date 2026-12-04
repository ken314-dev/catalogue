import { Hono } from "hono";
import { DatabaseNotConfiguredError } from "../../core/db";
import { requireAuth, requireRole } from "../auth";
import type { AuthEnv } from "../auth/auth.middleware";
import { countUnfiled, createFolder, FolderError, listFolders } from "./folders.service";

export const foldersRoutes = new Hono<AuthEnv>();

foldersRoutes.use("*", requireAuth);

foldersRoutes.onError((err, c) => {
  if (err instanceof FolderError) return c.json({ error: err.message }, err.status);
  if (err instanceof DatabaseNotConfiguredError) return c.json({ error: err.message }, 503);
  console.error(err);
  return c.json({ error: "Erreur inattendue du serveur." }, 500);
});

// GET /folders : tous les dossiers (à plat, avec le nombre de fichiers de chacun) et le nombre de fichiers sans dossier.
foldersRoutes.get("/", async (c) => c.json({ folders: await listFolders(), unfiled: await countUnfiled() }));

// POST /folders { name, parentId? } : crée un dossier (ou renvoie l'existant). Contributeurs et administrateurs.
foldersRoutes.post("/", requireRole("admin", "contributor"), async (c) => {
  const body = await c.req.json().catch(() => null);
  const data = body && typeof body === "object" ? (body as Record<string, unknown>) : {};
  const { folder, created } = await createFolder(data.name, data.parentId);
  return c.json({ folder, created }, created ? 201 : 200);
});
