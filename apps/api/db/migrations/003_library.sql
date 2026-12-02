-- Étape 7 : bibliothèque (dossiers, listes filtrées, consultations).

-- Deux dossiers de même nom ne peuvent pas coexister au même endroit (majuscules ignorées).
create unique index folders_name_key on folders (coalesce(parent_id, '00000000-0000-0000-0000-000000000000'::uuid), lower(btrim(name)));

-- Accélère l'affichage d'un dossier, des derniers ajouts et des statistiques de consultation.
create index files_folder_idx on files (folder_id) where deleted_at is null;
create index files_created_idx on files (created_at desc) where deleted_at is null;
create index activity_log_action_idx on activity_log (action, created_at desc);
