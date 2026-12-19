-- Migration 009 (étape 11b) : explications des résultats de recherche.
-- confidential : « Ne jamais envoyer à une IA externe » (sur un fichier, ou sur toute une catégorie).
alter table files add column confidential boolean not null default false;
alter table categories add column confidential boolean not null default false;

-- Réglages de l'application (par exemple : l'explication par Gemini est-elle autorisée ?). Éteint tant que l'administrateur ne l'active pas.
create table app_settings (
  key text primary key,
  value jsonb not null,
  updated_by uuid references users(id) on delete set null,
  updated_at timestamptz not null default now()
);

alter table app_settings enable row level security;

-- Explications déjà générées par une IA : une même question sur un même fichier ne repart pas deux fois chez le fournisseur.
create table explanations (
  id uuid primary key default gen_random_uuid(),
  file_id uuid not null references files(id) on delete cascade,
  query_norm text not null,
  provider text not null,
  model text not null,
  content text not null,
  created_by uuid references users(id) on delete set null,
  created_at timestamptz not null default now(),
  unique (file_id, query_norm, provider, model)
);

alter table explanations enable row level security;
