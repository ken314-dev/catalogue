-- Étape 7e : explorateur (corbeille). On retient qui a mis un fichier à la corbeille, et on accélère l'affichage de la corbeille.
alter table files add column deleted_by uuid references users(id) on delete set null;
create index files_trash_idx on files (deleted_at desc) where deleted_at is not null;
