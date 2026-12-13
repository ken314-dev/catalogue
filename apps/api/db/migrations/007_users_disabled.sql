-- Étape 9 : un compte peut être désactivé (il ne peut plus se connecter, ses fichiers restent).
alter table users add column disabled_at timestamptz;
