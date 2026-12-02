-- Étape 6b : métadonnées des fichiers (catégorie, thèmes multiples, événement, date du document).

-- unaccent n'est pas "immutable" par défaut : ce petit emballage permet de l'utiliser dans un index.
create or replace function public.f_unaccent(text) returns text
  language sql immutable parallel safe strict
  as $$ select public.unaccent('public.unaccent'::regdictionary, $1) $$;

-- Thèmes : un nom ne peut exister qu'une fois (sans tenir compte des majuscules).
-- On garde les accents dans l'unicité (jeûne et jeune sont deux thèmes différents),
-- et une version sans accent sert uniquement à la recherche.
alter table themes add column name_norm text generated always as (lower(public.f_unaccent(btrim(name)))) stored;
create unique index themes_name_lower_key on themes (lower(btrim(name)));
create index themes_name_trgm_idx on themes using gin (name_norm public.gin_trgm_ops);

alter table events add column name_norm text generated always as (lower(public.f_unaccent(btrim(name)))) stored;
create unique index events_name_lower_key on events (lower(btrim(name)));
create index events_name_trgm_idx on events using gin (name_norm public.gin_trgm_ops);

-- Un fichier peut avoir plusieurs thèmes.
create table file_themes (
  file_id uuid not null references files(id) on delete cascade,
  theme_id uuid not null references themes(id) on delete cascade,
  primary key (file_id, theme_id)
);
create index file_themes_theme_idx on file_themes (theme_id);
alter table file_themes enable row level security;

-- On reprend les thèmes déjà posés avec l'ancien champ, puis on le supprime.
insert into file_themes (file_id, theme_id)
  select id, theme_id from files where theme_id is not null
  on conflict do nothing;

drop index if exists files_filters_idx;
alter table files drop column theme_id;
create index files_filters_idx on files (kind, category_id, event_id, folder_id, doc_date);

-- Catégories de départ (l'administrateur pourra en ajouter ou les modifier à l'étape 9).
insert into categories (name, color) values
  ('Rapport', '#6366f1'),
  ('Compte rendu', '#0ea5e9'),
  ('Enseignement', '#10b981'),
  ('Prédication', '#f59e0b'),
  ('Programme', '#ec4899'),
  ('Document administratif', '#64748b'),
  ('Autre', '#a1a1aa')
on conflict (name) do nothing;
