-- Étape 8b : favoris (par utilisateur) et miniatures.
-- La table favorites existe déjà (001) : on ajoute la date, pour afficher les derniers favoris en premier.
alter table favorites add column created_at timestamptz not null default now();
create index favorites_user_idx on favorites (user_id, created_at desc);
create index favorites_file_idx on favorites (file_id);

-- Miniature d'un fichier (image JPEG stockée à côté des fichiers) : vide tant qu'elle n'a pas été créée.
alter table files add column thumb_key text;
