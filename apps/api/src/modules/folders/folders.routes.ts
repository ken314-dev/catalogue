import { Hono } from "hono";
import { DatabaseNotConfiguredError } from "../../core/db";
import { requireAuth, requireRole } from "../auth";
import type { AuthEnv } from "../auth/auth.middleware";
import { countUnfiled, createFolder, deleteFolder, folderImpact, FolderError, listFolders, updateFolder } from "./folders.service";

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

// PATCH /folders/:id { name?, parentId? } : renomme et/ou déplace un dossier (parentId null : à la racine). Contributeurs et administrateurs.
foldersRoutes.patch("/:id", requireRole("admin", "contributor"), async (c) => {
  const body = await c.req.json().catch(() => null);
  const data = body && typeof body === "object" ? (body as Record<string, unknown>) : {};
  if (data.name === undefined && !("parentId" in data)) throw new FolderError(400, "Rien à modifier : indique un nom ou un dossier de destination.");
  const folder = await updateFolder(c.req.param("id"), { name: data.name, parentId: data.parentId, moves: "parentId" in data }, c.get("user").id);
  return c.json({ folder });
});

// GET /folders/:id/impact : ce que la suppression du dossier emporterait (pour la confirmation).
foldersRoutes.get("/:id/impact", requireRole("admin", "contributor"), async (c) => c.json(await folderImpact(c.req.param("id"))));

// DELETE /folders/:id : supprime le dossier et ses sous-dossiers ; leurs fichiers vont à la corbeille. Administrateurs seulement.
foldersRoutes.delete("/:id", requireRole("admin"), async (c) => c.json(await deleteFolder(c.req.param("id"), c.get("user").id)));
