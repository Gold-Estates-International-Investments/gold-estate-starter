-- =====================================================================
-- Gold Estates PMS — 006: own IDs, Mediaelx ID as extra field, projects
--
-- * Properties get IDs from our own sequence. The original Mediaelx ID is
--   kept in properties.mediaelx_id, only to redirect old URLs such as
--   /woning/829/... to the same property.
-- * properties.show_in_listing: whether a property appears in "All
--   properties" on the website (projects can show all, some or none of
--   their properties there).
-- * projects: everything a project page needs (texts and SEO per language,
--   slugs, cover image, location, price from, status, order).
-- =====================================================================

-- Properties ------------------------------------------------------------
alter table public.properties
  add column if not exists mediaelx_id bigint,
  add column if not exists show_in_listing boolean not null default true;

create unique index if not exists properties_mediaelx_id_key
  on public.properties (mediaelx_id) where mediaelx_id is not null;

-- Our own numbering starts at 100000, well above any Mediaelx ID (highest ~21000),
-- so a number never means two different properties.
alter table public.properties alter column id restart with 100000;

-- Projects ----------------------------------------------------------------
create type public.project_status as enum ('coming_soon', 'selling', 'sold_out');

alter table public.projects
  add column if not exists mediaelx_id bigint unique,
  add column if not exists title_i18n jsonb not null default '{}'::jsonb,
  add column if not exists content_i18n jsonb not null default '{}'::jsonb,
  add column if not exists seo_title_i18n jsonb not null default '{}'::jsonb,
  add column if not exists seo_description_i18n jsonb not null default '{}'::jsonb,
  add column if not exists keywords_i18n jsonb not null default '{}'::jsonb,
  add column if not exists slug_i18n jsonb not null default '{}'::jsonb,
  add column if not exists cover_image_url text,
  add column if not exists country_code text not null default 'es',
  add column if not exists province text,
  add column if not exists town text,
  add column if not exists price_from numeric(14, 2),
  add column if not exists status public.project_status not null default 'selling',
  add column if not exists featured boolean not null default false,
  add column if not exists sort_order int not null default 0;

create index if not exists properties_project_idx on public.properties (project_id);
