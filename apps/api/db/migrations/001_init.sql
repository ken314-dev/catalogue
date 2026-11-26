-- Migration 001 : schéma initial du catalogue (extensions, tables, index, recherche en français sans accents).
create extension if not exists vector with schema public;
create extension if not exists unaccent with schema public;
create extension if not exists pg_trgm with schema public;

create text search configuration public.fr_unaccent (copy = pg_catalog.french);
alter text search configuration public.fr_unaccent
  alter mapping for hword, hword_part, word
  with public.unaccent, pg_catalog.french_stem;

create type user_role as enum ('admin', 'contributor', 'reader');
create type file_kind as enum ('document', 'audio', 'image');

create table users (
  id uuid primary key default gen_random_uuid(),
  email text unique not null,
  name text not null,
  password_hash text not null,
  role user_role not null default 'reader',
  created_at timestamptz not null default now()
);

create table folders (
  id uuid primary key default gen_random_uuid(),
  parent_id uuid references folders(id) on delete cascade,
  name text not null,
  created_at timestamptz not null default now()
);

create table categories (
  id uuid primary key default gen_random_uuid(),
  name text unique not null,
  color text not null default '#6366f1'
);

create table themes (
  id uuid primary key default gen_random_uuid(),
  name text unique not null
);

create table events (
  id uuid primary key default gen_random_uuid(),
  name text unique not null,
  event_date date
);

create table files (
  id uuid primary key default gen_random_uuid(),
  title text not null,
  description text,
  kind file_kind not null,
  mime_type text not null,
  size_bytes bigint not null,
  sha256 text not null,
  storage_key text not null,
  original_name text not null,
  folder_id uuid references folders(id) on delete set null,
  category_id uuid references categories(id) on delete set null,
  theme_id uuid references themes(id) on delete set null,
  event_id uuid references events(id) on delete set null,
  doc_date date,
  page_count int,
  duration_seconds int,
  uploaded_by uuid references users(id) on delete set null,
  deleted_at timestamptz,
  created_at timestamptz not null default now(),
  meta_tsv tsvector generated always as (
    to_tsvector('public.fr_unaccent',
      coalesce(title, '') || ' ' || coalesce(description, '') || ' ' || coalesce(original_name, ''))
  ) stored
);
create unique index files_sha_unique on files (sha256) where deleted_at is null;
create index files_meta_idx on files using gin (meta_tsv);
create index files_title_trgm on files using gin (title gin_trgm_ops);
create index files_filters_idx on files (kind, category_id, event_id, theme_id, folder_id, doc_date);

create table chunks (
  id bigserial primary key,
  file_id uuid not null references files(id) on delete cascade,
  page int not null,
  position int not null,
  content text not null,
  tsv tsvector generated always as (to_tsvector('public.fr_unaccent', content)) stored,
  embedding vector(384)
);
create index chunks_tsv_idx on chunks using gin (tsv);
create index chunks_embedding_idx on chunks using hnsw (embedding vector_cosine_ops);
create index chunks_file_idx on chunks (file_id);

create table favorites (
  user_id uuid not null references users(id) on delete cascade,
  file_id uuid not null references files(id) on delete cascade,
  primary key (user_id, file_id)
);

create table saved_searches (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references users(id) on delete cascade,
  name text not null,
  params jsonb not null,
  created_at timestamptz not null default now()
);

create table share_links (
  token text primary key,
  file_id uuid not null references files(id) on delete cascade,
  expires_at timestamptz not null,
  created_by uuid references users(id) on delete set null,
  created_at timestamptz not null default now()
);

create table activity_log (
  id bigserial primary key,
  user_id uuid references users(id) on delete set null,
  action text not null,
  file_id uuid,
  detail jsonb,
  created_at timestamptz not null default now()
);
-- Sécurité Supabase : les tables du schéma "public" sont accessibles par l'API REST publique de Supabase.
-- On active la protection par lignes (RLS) sans aucune règle : la clé publique ne peut rien lire.
-- Notre API se connecte avec le rôle "postgres", qui contourne la RLS, donc elle fonctionne normalement.
alter table users enable row level security;
alter table folders enable row level security;
alter table categories enable row level security;
alter table themes enable row level security;
alter table events enable row level security;
alter table files enable row level security;
alter table chunks enable row level security;
alter table favorites enable row level security;
alter table saved_searches enable row level security;
alter table share_links enable row level security;
alter table activity_log enable row level security;
