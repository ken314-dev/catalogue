-- Étape 8c : partage par lien. La table share_links de 001 n'a jamais servi (aucune ligne) : on la refait.
-- Le jeton n'est jamais stocké : seule son empreinte (SHA-256) l'est, comme un mot de passe.
-- Un seul lien par fichier : en créer un nouveau remplace l'ancien.
drop table share_links;

create table share_links (
  id uuid primary key default gen_random_uuid(),
  file_id uuid not null unique references files(id) on delete cascade,
  token_hash text not null unique,
  expires_at timestamptz not null,
  revoked_at timestamptz,
  opens integer not null default 0,
  last_opened_at timestamptz,
  created_by uuid references users(id) on delete set null,
  created_at timestamptz not null default now()
);

alter table share_links enable row level security;
