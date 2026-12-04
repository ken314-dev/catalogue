import { Hono } from "hono";
import { DatabaseNotConfiguredError } from "../../core/db";
import { StorageNotConfiguredError } from "../../core/storage";
import { requireAuth, requireRole } from "../auth";
import type { AuthEnv } from "../auth/auth.middleware";
import { emptyTrash, listTrash, purgeFile, restoreFile } from "./files.manage";
import { FileError } from "./files.service";

export const trashRoutes = new Hono<AuthEnv>();

trashRoutes.use("*", requireAuth, requireRole("admin", "contributor"));

trashRoutes.onError((err, c) => {
  if (err instanceof FileError) return c.json({ error: err.message }, err.status);
  if (err instanceof StorageNotConfiguredError || err instanceof DatabaseNotConfiguredError) return c.json({ error: err.message }, 503);
  console.error(err);
  return c.json({ error: "Erreur inattendue du serveur." }, 500);
});

const actorOf = (c: { get(key: "user"): { id: string; role: "admin" | "contributor" | "reader" } }) => {
  const { id, role } = c.get("user");
  return { id, role };
};

// GET /trash : les fichiers de la corbeille (tous pour l'administrateur, les siens pour le contributeur).
trashRoutes.get("/", async (c) => c.json({ files: await listTrash(actorOf(c)) }));

// DELETE /trash : vide la corbeille (administrateur seulement). Irréversible.
trashRoutes.delete("/", async (c) => c.json({ deleted: await emptyTrash(actorOf(c)) }));

// POST /trash/:id/restore : sort un fichier de la corbeille.
trashRoutes.post("/:id/restore", async (c) => c.json({ file: await restoreFile(c.req.param("id"), actorOf(c)) }));

// DELETE /trash/:id : efface définitivement un fichier de la corbeille. Irréversible.
trashRoutes.delete("/:id", async (c) => {
  await purgeFile(c.req.param("id"), actorOf(c));
  return c.json({ ok: true });
});
