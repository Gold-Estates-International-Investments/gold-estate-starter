-- =====================================================================
-- Gold Estates PMS — core schema (step 1)
--
-- Properties, translations (7 locales), images, features, locations,
-- projects, partner feeds, import runs, audit log, users and roles.
--
-- Design notes
-- * properties.id keeps the original Mediaelx ID, so old URLs such as
--   /woning/829/... can always be redirected to the same property.
--   New properties get IDs from 1,000,000 upwards (see sequence below).
-- * Locales follow the website: en, nl, nl-be, fr, es, pl, de.
-- * Roles live in their own table (never on the profile) and are checked
--   through SECURITY DEFINER helpers, so RLS policies cannot recurse.
-- * Users without a role can log in but see nothing in the PMS.
-- =====================================================================

-- ---------------------------------------------------------------------
-- Enums
-- ---------------------------------------------------------------------
create type public.app_role as enum ('admin', 'employee', 'agent');
create type public.property_operation as enum ('sale', 'rent_long', 'rent_short');
create type public.property_condition as enum ('new_build', 'resale');
create type public.property_source as enum ('manual', 'mediaelx', 'feed');
create type public.feed_format as enum ('kyero', 'redsp', 'inmovilla', 'resales_online', 'mediaelx');
create type public.location_level as enum ('country', 'province', 'town', 'area');
create type public.import_status as enum ('running', 'success', 'failed');

-- Locales used across the site and the PMS.
create or replace function public.is_valid_locale(_locale text)
returns boolean
language sql
immutable
as $$
  select _locale in ('en', 'nl', 'nl-be', 'fr', 'es', 'pl', 'de')
$$;

-- Generic updated_at trigger.
create or replace function public.set_updated_at()
returns trigger
language plpgsql
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

-- ---------------------------------------------------------------------
-- Users: profiles and roles
-- ---------------------------------------------------------------------
create table public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  email text not null,
  full_name text,
  phone text,
  active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.user_roles (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  role public.app_role not null,
  created_at timestamptz not null default now(),
  unique (user_id, role)
);

-- E-mail addresses that automatically become admin when they sign up.
-- Only used to bootstrap the first admin; later admins assign roles in the PMS.
create table public.pms_bootstrap_admins (
  email text primary key
);
insert into public.pms_bootstrap_admins (email) values ('bruno@gold-estates.be');

create or replace function public.has_role(_user_id uuid, _role public.app_role)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1 from public.user_roles where user_id = _user_id and role = _role
  )
$$;

create or replace function public.is_staff(_user_id uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1
    from public.user_roles r
    join public.profiles p on p.id = r.user_id
    where r.user_id = _user_id and p.active
  )
$$;

-- Admin or employee: may edit properties and settings.
create or replace function public.is_editor(_user_id uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1
    from public.user_roles r
    join public.profiles p on p.id = r.user_id
    where r.user_id = _user_id and p.active and r.role in ('admin', 'employee')
  )
$$;

-- Create a profile for every new auth user; bootstrap admins get the admin role.
create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  insert into public.profiles (id, email, full_name)
  values (new.id, new.email, coalesce(new.raw_user_meta_data ->> 'full_name', ''));

  if exists (select 1 from public.pms_bootstrap_admins b where lower(b.email) = lower(new.email)) then
    insert into public.user_roles (user_id, role) values (new.id, 'admin')
    on conflict do nothing;
  end if;

  return new;
end;
$$;

create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

create trigger profiles_updated_at
  before update on public.profiles
  for each row execute function public.set_updated_at();

-- ---------------------------------------------------------------------
-- Lookups: locations, property types, features, projects
-- ---------------------------------------------------------------------
create table public.locations (
  id bigint generated by default as identity primary key,
  parent_id bigint references public.locations (id) on delete restrict,
  level public.location_level not null,
  -- ISO 3166-1 alpha-2 for countries (es, ae, it ...); inherited for children.
  country_code text not null,
  name text not null,
  -- Optional translated names: {"en": "...", "nl": "..."}.
  name_i18n jsonb not null default '{}'::jsonb,
  slug text not null,
  lat numeric(9, 6),
  lng numeric(9, 6),
  created_at timestamptz not null default now(),
  unique (parent_id, slug)
);
create index locations_parent_idx on public.locations (parent_id);
create index locations_level_idx on public.locations (level, country_code);

create table public.property_types (
  id bigint generated by default as identity primary key,
  code text not null unique,
  name_i18n jsonb not null default '{}'::jsonb,
  sort_order int not null default 0
);

create table public.features (
  id bigint generated by default as identity primary key,
  code text not null unique,
  category text not null default 'general',
  name_i18n jsonb not null default '{}'::jsonb,
  sort_order int not null default 0
);

create table public.projects (
  id bigint generated by default as identity primary key,
  name text not null,
  slug text not null unique,
  description_i18n jsonb not null default '{}'::jsonb,
  location_id bigint references public.locations (id) on delete set null,
  published boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create trigger projects_updated_at
  before update on public.projects
  for each row execute function public.set_updated_at();

-- ---------------------------------------------------------------------
-- Partner feeds and import runs
-- ---------------------------------------------------------------------
create table public.feeds (
  id bigint generated by default as identity primary key,
  name text not null,
  -- Prefix for references of imported properties, e.g. GE, CL, MI, GEH1.
  prefix text not null,
  format public.feed_format not null,
  url text not null,
  active boolean not null default true,
  -- Imported properties are published on the website automatically.
  auto_publish boolean not null default true,
  last_run_at timestamptz,
  last_status public.import_status,
  last_count int,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create trigger feeds_updated_at
  before update on public.feeds
  for each row execute function public.set_updated_at();

create table public.import_runs (
  id bigint generated by default as identity primary key,
  feed_id bigint references public.feeds (id) on delete cascade,
  started_by uuid references auth.users (id) on delete set null,
  started_at timestamptz not null default now(),
  finished_at timestamptz,
  status public.import_status not null default 'running',
  created_count int not null default 0,
  updated_count int not null default 0,
  removed_count int not null default 0,
  error_count int not null default 0,
  log jsonb not null default '[]'::jsonb
);
create index import_runs_feed_idx on public.import_runs (feed_id, started_at desc);

-- ---------------------------------------------------------------------
-- Properties
-- ---------------------------------------------------------------------
create table public.properties (
  -- Keeps the original Mediaelx ID for imported properties.
  id bigint generated by default as identity (start with 1000000) primary key,
  reference text not null unique,
  source public.property_source not null default 'manual',
  feed_id bigint references public.feeds (id) on delete set null,
  -- Reference of the property inside its feed (unique per feed).
  external_ref text,

  operation public.property_operation not null default 'sale',
  condition public.property_condition,
  type_id bigint references public.property_types (id) on delete set null,
  project_id bigint references public.projects (id) on delete set null,

  -- Location: the deepest known level plus denormalised names for fast search.
  location_id bigint references public.locations (id) on delete set null,
  country_code text not null default 'es',
  province text,
  town text,
  area text,
  lat numeric(9, 6),
  lng numeric(9, 6),

  price numeric(14, 2),
  price_previous numeric(14, 2),
  price_from boolean not null default false,
  currency text not null default 'EUR',
  price_freq text,

  bedrooms smallint,
  bathrooms smallint,
  toilets smallint,
  built_m2 numeric(10, 2),
  useful_m2 numeric(10, 2),
  plot_m2 numeric(12, 2),
  terrace_m2 numeric(10, 2),
  garden_m2 numeric(10, 2),
  solarium_m2 numeric(10, 2),
  year_built smallint,
  delivery_date date,
  floor text,
  pool text,
  parking text,
  energy_consumption text,
  energy_emissions text,
  distance_beach_m int,
  distance_golf_m int,
  distance_airport_m int,
  distance_amenities_m int,

  video_url text,
  tour_url text,

  published boolean not null default false,
  featured boolean not null default false,
  sold boolean not null default false,
  reserved boolean not null default false,
  rented boolean not null default false,
  -- Removed from its feed; kept for redirects and history.
  archived_at timestamptz,
  new_until date,

  agent_id uuid references auth.users (id) on delete set null,
  created_by uuid references auth.users (id) on delete set null,
  updated_by uuid references auth.users (id) on delete set null,
  feed_updated_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),

  unique (feed_id, external_ref)
);
create index properties_listing_idx on public.properties (published, archived_at, country_code, operation);
create index properties_price_idx on public.properties (price);
create index properties_town_idx on public.properties (town);
create index properties_type_idx on public.properties (type_id);
create index properties_location_idx on public.properties (location_id);
create index properties_updated_idx on public.properties (updated_at desc);

create trigger properties_updated_at
  before update on public.properties
  for each row execute function public.set_updated_at();

-- Title, slug, description and SEO per locale.
create table public.property_translations (
  property_id bigint not null references public.properties (id) on delete cascade,
  locale text not null check (public.is_valid_locale(locale)),
  title text,
  slug text,
  description text,
  seo_title text,
  seo_description text,
  -- True when edited in the PMS: feed imports must not overwrite it.
  locked boolean not null default false,
  updated_at timestamptz not null default now(),
  primary key (property_id, locale)
);
create index property_translations_slug_idx on public.property_translations (locale, slug);
create trigger property_translations_updated_at
  before update on public.property_translations
  for each row execute function public.set_updated_at();

-- Every slug a property has ever had, so old URLs can be 301-redirected.
create table public.property_slug_history (
  id bigint generated by default as identity primary key,
  property_id bigint not null references public.properties (id) on delete cascade,
  locale text not null check (public.is_valid_locale(locale)),
  slug text not null,
  created_at timestamptz not null default now(),
  unique (property_id, locale, slug)
);

create table public.property_images (
  id bigint generated by default as identity primary key,
  property_id bigint not null references public.properties (id) on delete cascade,
  position int not null default 0,
  -- Original URL (feed or Mediaelx). Kept until the file is copied to storage.
  source_url text,
  -- Path inside the "property-images" storage bucket once copied.
  storage_path text,
  width int,
  height int,
  alt_i18n jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);
create index property_images_property_idx on public.property_images (property_id, position);
create index property_images_to_copy_idx on public.property_images (id) where storage_path is null;

create table public.property_features (
  property_id bigint not null references public.properties (id) on delete cascade,
  feature_id bigint not null references public.features (id) on delete cascade,
  primary key (property_id, feature_id)
);
create index property_features_feature_idx on public.property_features (feature_id);

-- Internal data, never shown on the website.
create table public.property_private (
  property_id bigint primary key references public.properties (id) on delete cascade,
  owner_name text,
  owner_phone text,
  owner_email text,
  owner_price numeric(14, 2),
  commission_pct numeric(5, 2),
  commission_amount numeric(14, 2),
  address text,
  cadastral_ref text,
  community_fees numeric(10, 2),
  ibi_tax numeric(10, 2),
  keys_info text,
  notes text,
  extra jsonb not null default '{}'::jsonb,
  updated_at timestamptz not null default now()
);
create trigger property_private_updated_at
  before update on public.property_private
  for each row execute function public.set_updated_at();

-- Audit log: who changed what and when.
create table public.property_changes (
  id bigint generated by default as identity primary key,
  property_id bigint not null references public.properties (id) on delete cascade,
  user_id uuid references auth.users (id) on delete set null,
  -- 'created', 'updated', 'published', 'unpublished', 'import' ...
  action text not null,
  changes jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);
create index property_changes_property_idx on public.property_changes (property_id, created_at desc);
create index property_changes_recent_idx on public.property_changes (created_at desc);

-- ---------------------------------------------------------------------
-- Row level security
-- ---------------------------------------------------------------------
alter table public.profiles enable row level security;
alter table public.user_roles enable row level security;
alter table public.pms_bootstrap_admins enable row level security;
alter table public.locations enable row level security;
alter table public.property_types enable row level security;
alter table public.features enable row level security;
alter table public.projects enable row level security;
alter table public.feeds enable row level security;
alter table public.import_runs enable row level security;
alter table public.properties enable row level security;
alter table public.property_translations enable row level security;
alter table public.property_slug_history enable row level security;
alter table public.property_images enable row level security;
alter table public.property_features enable row level security;
alter table public.property_private enable row level security;
alter table public.property_changes enable row level security;

-- Profiles and roles
create policy "Users read own profile" on public.profiles
  for select to authenticated using (id = auth.uid());
create policy "Staff read all profiles" on public.profiles
  for select to authenticated using (public.is_staff(auth.uid()));
create policy "Users update own profile" on public.profiles
  for update to authenticated using (id = auth.uid()) with check (id = auth.uid() and active);
create policy "Admins manage profiles" on public.profiles
  for all to authenticated
  using (public.has_role(auth.uid(), 'admin'))
  with check (public.has_role(auth.uid(), 'admin'));

create policy "Users read own roles" on public.user_roles
  for select to authenticated using (user_id = auth.uid());
create policy "Staff read all roles" on public.user_roles
  for select to authenticated using (public.is_staff(auth.uid()));
create policy "Admins manage roles" on public.user_roles
  for all to authenticated
  using (public.has_role(auth.uid(), 'admin'))
  with check (public.has_role(auth.uid(), 'admin'));

create policy "Admins manage bootstrap list" on public.pms_bootstrap_admins
  for all to authenticated
  using (public.has_role(auth.uid(), 'admin'))
  with check (public.has_role(auth.uid(), 'admin'));

-- Public lookups: readable by everyone, editable by editors.
create policy "Public read locations" on public.locations for select using (true);
create policy "Editors manage locations" on public.locations for all to authenticated
  using (public.is_editor(auth.uid())) with check (public.is_editor(auth.uid()));

create policy "Public read property types" on public.property_types for select using (true);
create policy "Editors manage property types" on public.property_types for all to authenticated
  using (public.is_editor(auth.uid())) with check (public.is_editor(auth.uid()));

create policy "Public read features" on public.features for select using (true);
create policy "Editors manage features" on public.features for all to authenticated
  using (public.is_editor(auth.uid())) with check (public.is_editor(auth.uid()));

create policy "Public read published projects" on public.projects
  for select using (published or public.is_staff(auth.uid()));
create policy "Editors manage projects" on public.projects for all to authenticated
  using (public.is_editor(auth.uid())) with check (public.is_editor(auth.uid()));

-- Feeds and imports: staff read, admins manage.
create policy "Staff read feeds" on public.feeds for select to authenticated
  using (public.is_staff(auth.uid()));
create policy "Admins manage feeds" on public.feeds for all to authenticated
  using (public.has_role(auth.uid(), 'admin')) with check (public.has_role(auth.uid(), 'admin'));

create policy "Staff read import runs" on public.import_runs for select to authenticated
  using (public.is_staff(auth.uid()));

-- Properties: the website sees published, non-archived properties; staff see all.
create policy "Public read published properties" on public.properties
  for select using (published and archived_at is null);
create policy "Staff read all properties" on public.properties
  for select to authenticated using (public.is_staff(auth.uid()));
create policy "Editors insert properties" on public.properties
  for insert to authenticated with check (public.is_editor(auth.uid()));
create policy "Editors update properties" on public.properties
  for update to authenticated using (public.is_editor(auth.uid())) with check (public.is_editor(auth.uid()));
create policy "Agents update own properties" on public.properties
  for update to authenticated
  using (public.has_role(auth.uid(), 'agent') and agent_id = auth.uid())
  with check (public.has_role(auth.uid(), 'agent') and agent_id = auth.uid());
create policy "Admins delete properties" on public.properties
  for delete to authenticated using (public.has_role(auth.uid(), 'admin'));

-- Child tables follow the visibility of their property.
create or replace function public.can_edit_property(_property_id bigint)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select public.is_editor(auth.uid())
    or exists (
      select 1 from public.properties p
      where p.id = _property_id
        and p.agent_id = auth.uid()
        and public.has_role(auth.uid(), 'agent')
    )
$$;

create or replace function public.is_property_public(_property_id bigint)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1 from public.properties p
    where p.id = _property_id and p.published and p.archived_at is null
  )
$$;

create policy "Read translations" on public.property_translations for select
  using (public.is_property_public(property_id) or public.is_staff(auth.uid()));
create policy "Edit translations" on public.property_translations for all to authenticated
  using (public.can_edit_property(property_id)) with check (public.can_edit_property(property_id));

create policy "Read slug history" on public.property_slug_history for select using (true);
create policy "Edit slug history" on public.property_slug_history for all to authenticated
  using (public.can_edit_property(property_id)) with check (public.can_edit_property(property_id));

create policy "Read images" on public.property_images for select
  using (public.is_property_public(property_id) or public.is_staff(auth.uid()));
create policy "Edit images" on public.property_images for all to authenticated
  using (public.can_edit_property(property_id)) with check (public.can_edit_property(property_id));

create policy "Read property features" on public.property_features for select
  using (public.is_property_public(property_id) or public.is_staff(auth.uid()));
create policy "Edit property features" on public.property_features for all to authenticated
  using (public.can_edit_property(property_id)) with check (public.can_edit_property(property_id));

create policy "Staff read private data" on public.property_private for select to authenticated
  using (public.is_staff(auth.uid()));
create policy "Edit private data" on public.property_private for all to authenticated
  using (public.can_edit_property(property_id)) with check (public.can_edit_property(property_id));

create policy "Staff read changes" on public.property_changes for select to authenticated
  using (public.is_staff(auth.uid()));
create policy "Staff write changes" on public.property_changes for insert to authenticated
  with check (public.is_staff(auth.uid()) and user_id = auth.uid());

-- ---------------------------------------------------------------------
-- Storage bucket for property photos (public read, editors write)
-- ---------------------------------------------------------------------
insert into storage.buckets (id, name, public)
values ('property-images', 'property-images', true)
on conflict (id) do nothing;

create policy "Public read property images" on storage.objects
  for select using (bucket_id = 'property-images');
create policy "Editors upload property images" on storage.objects
  for insert to authenticated
  with check (bucket_id = 'property-images' and public.is_editor(auth.uid()));
create policy "Editors update property images" on storage.objects
  for update to authenticated
  using (bucket_id = 'property-images' and public.is_editor(auth.uid()));
create policy "Editors delete property images" on storage.objects
  for delete to authenticated
  using (bucket_id = 'property-images' and public.is_editor(auth.uid()));

-- ---------------------------------------------------------------------
-- Seed: the Mediaelx Kyero export as the first feed (inactive until the
-- importer is live).
-- ---------------------------------------------------------------------
insert into public.feeds (name, prefix, format, url, active, auto_publish)
values (
  'Mediaelx export (Kyero)',
  'GE',
  'mediaelx',
  'https://gold-estates.com/xml/kyero.php?f=660593ba93d69',
  false,
  true
);
