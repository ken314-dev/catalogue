# Catalogue B.Nz

Plateforme de catalogue pour documents (PDF), audios et photos.

## Structure

- `apps/api` : l'API (Bun + Hono). Un dossier par fonctionnalité dans `src/modules/`.
- `apps/web` : le site (React + Vite), ajouté à l'étape 3.

## Lancer l'API

```
bun install
bun run dev:api
```

Puis ouvrir http://localhost:3000/health

## Tests

```
bun run test
```
