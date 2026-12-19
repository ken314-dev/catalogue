-- Migration 008 : suivi de l'indexation du texte des documents (table chunks déjà créée en 001).
-- text_status : done (texte indexé), empty (aucun texte trouvé), unsupported (format non lisible), failed (erreur, réessayable).
-- embedded_model : modèle qui a calculé les vecteurs de ce fichier (fournisseur:modèle:dimension), pour détecter un changement de modèle.
alter table files
  add column text_status text check (text_status in ('done', 'empty', 'unsupported', 'failed')),
  add column text_note text,
  add column text_indexed_at timestamptz,
  add column embedded_model text,
  add column embedded_at timestamptz;

create index files_text_status_idx on files (text_status);
