-- 089: fixed addresses (URLs) for homes and projects.
--
--   home:    /<language>/<homes word>/<reference>/<keywords>
--            /nl/aanbod/ge-app-malag-i7683/nieuwbouw-appartement-estepona
--   project: /<language>/<projects word>/<project key>/<keywords>
--            /nl/projecten/ge-blr/blue-line-residence-nieuwbouw-benidorm
--
-- The keywords are made once, from facts only (type, new build / resale, town, and the island
-- or Dubai district), in the language of the page, and then kept: a rewritten title or text
-- never changes an address again. They are made when a home or project arrives (any import or
-- by hand in the PMS), before any rewrite, and fixed the moment it is first published. Only the
-- button "URL bijwerken" in the PMS makes new keywords (when a fact was wrong); the site then
-- sends the old address on with one 301, because the reference (or project key) is the key of
-- the page and any other words after it are redirected.
--
-- The words per language are in public.url_words (shown in docs/stand-van-zaken.md); fr-be uses
-- the French words. Changing a word there only affects homes and projects made afterwards.
--
-- Nothing in public.properties or public.projects is changed: the keywords live in their own
-- tables (property_urls, project_urls), so the one-off fill below touches no home (no new
-- "updated_at", no import or text triggers). Safe to run more than once.

create extension if not exists unaccent with schema extensions;

-- ---------------------------------------------------------------------------------------------
-- Word list per language: type of home, and the same with "new build" / "resale" in the right
-- order and form for that language. Kind "project" holds the new-build word of project pages.
-- ---------------------------------------------------------------------------------------------
create table if not exists public.url_words (
  locale text not null,
  kind text not null,
  base text not null,
  new_build text,
  resale text,
  primary key (locale, kind)
);
alter table public.url_words enable row level security;
drop policy if exists url_words_staff_read on public.url_words;
create policy url_words_staff_read on public.url_words
  for select to authenticated using ((select private.is_staff((select auth.uid()))));

insert into public.url_words (locale, kind, base, new_build, resale) values
  -- Dutch (Netherlands)
  ('nl', 'apartment', 'appartement', 'nieuwbouw-appartement', 'appartement-bestaande-bouw'),
  ('nl', 'penthouse', 'penthouse', 'nieuwbouw-penthouse', 'penthouse-bestaande-bouw'),
  ('nl', 'villa', 'villa', 'nieuwbouw-villa', 'villa-bestaande-bouw'),
  ('nl', 'townhouse', 'geschakelde-woning', 'nieuwbouw-geschakelde-woning', 'geschakelde-woning-bestaande-bouw'),
  ('nl', 'semi_detached', 'twee-onder-een-kap', 'nieuwbouw-twee-onder-een-kap', 'twee-onder-een-kap-bestaande-bouw'),
  ('nl', 'quad', 'geschakelde-woning', 'nieuwbouw-geschakelde-woning', 'geschakelde-woning-bestaande-bouw'),
  ('nl', 'bungalow', 'bungalow', 'nieuwbouw-bungalow', 'bungalow-bestaande-bouw'),
  ('nl', 'duplex', 'duplex', 'nieuwbouw-duplex', 'duplex-bestaande-bouw'),
  ('nl', 'ground_floor', 'benedenwoning', 'nieuwbouw-benedenwoning', 'benedenwoning-bestaande-bouw'),
  ('nl', 'studio', 'studio', 'nieuwbouw-studio', 'studio-bestaande-bouw'),
  ('nl', 'country_house', 'finca', 'nieuwbouw-finca', 'finca-bestaande-bouw'),
  ('nl', 'plot', 'bouwgrond', null, null),
  ('nl', 'commercial', 'bedrijfspand', null, null),
  ('nl', 'office', 'kantoor', null, null),
  ('nl', 'garage', 'garage', null, null),
  ('nl', 'property', 'woning', 'nieuwbouwwoning', 'woning-bestaande-bouw'),
  ('nl', 'project', 'nieuwbouw', null, null),
  -- Dutch (Belgium)
  ('nl-be', 'apartment', 'appartement', 'nieuwbouw-appartement', 'appartement-herverkoop'),
  ('nl-be', 'penthouse', 'penthouse', 'nieuwbouw-penthouse', 'penthouse-herverkoop'),
  ('nl-be', 'villa', 'villa', 'nieuwbouw-villa', 'villa-herverkoop'),
  ('nl-be', 'townhouse', 'rijwoning', 'nieuwbouw-rijwoning', 'rijwoning-herverkoop'),
  ('nl-be', 'semi_detached', 'halfopen-woning', 'nieuwbouw-halfopen-woning', 'halfopen-woning-herverkoop'),
  ('nl-be', 'quad', 'koppelwoning', 'nieuwbouw-koppelwoning', 'koppelwoning-herverkoop'),
  ('nl-be', 'bungalow', 'bungalow', 'nieuwbouw-bungalow', 'bungalow-herverkoop'),
  ('nl-be', 'duplex', 'duplex', 'nieuwbouw-duplex', 'duplex-herverkoop'),
  ('nl-be', 'ground_floor', 'gelijkvloers-appartement', 'nieuwbouw-gelijkvloers-appartement', 'gelijkvloers-appartement-herverkoop'),
  ('nl-be', 'studio', 'studio', 'nieuwbouw-studio', 'studio-herverkoop'),
  ('nl-be', 'country_house', 'finca', 'nieuwbouw-finca', 'finca-herverkoop'),
  ('nl-be', 'plot', 'bouwgrond', null, null),
  ('nl-be', 'commercial', 'handelspand', null, null),
  ('nl-be', 'office', 'kantoor', null, null),
  ('nl-be', 'garage', 'garage', null, null),
  ('nl-be', 'property', 'woning', 'nieuwbouwwoning', 'woning-herverkoop'),
  ('nl-be', 'project', 'nieuwbouw', null, null),
  -- English
  ('en', 'apartment', 'apartment', 'new-build-apartment', 'resale-apartment'),
  ('en', 'penthouse', 'penthouse', 'new-build-penthouse', 'resale-penthouse'),
  ('en', 'villa', 'villa', 'new-build-villa', 'resale-villa'),
  ('en', 'townhouse', 'townhouse', 'new-build-townhouse', 'resale-townhouse'),
  ('en', 'semi_detached', 'semi-detached-house', 'new-build-semi-detached-house', 'resale-semi-detached-house'),
  ('en', 'quad', 'quad-house', 'new-build-quad-house', 'resale-quad-house'),
  ('en', 'bungalow', 'bungalow', 'new-build-bungalow', 'resale-bungalow'),
  ('en', 'duplex', 'duplex', 'new-build-duplex', 'resale-duplex'),
  ('en', 'ground_floor', 'ground-floor-apartment', 'new-build-ground-floor-apartment', 'resale-ground-floor-apartment'),
  ('en', 'studio', 'studio', 'new-build-studio', 'resale-studio'),
  ('en', 'country_house', 'country-house', 'new-build-country-house', 'resale-country-house'),
  ('en', 'plot', 'plot', null, null),
  ('en', 'commercial', 'commercial-property', null, null),
  ('en', 'office', 'office', null, null),
  ('en', 'garage', 'garage', null, null),
  ('en', 'property', 'property', 'new-build-property', 'resale-property'),
  ('en', 'project', 'new-build', null, null),
  -- French (also fr-be)
  ('fr', 'apartment', 'appartement', 'appartement-neuf', 'appartement-ancien'),
  ('fr', 'penthouse', 'penthouse', 'penthouse-neuf', 'penthouse-ancien'),
  ('fr', 'villa', 'villa', 'villa-neuve', 'villa-ancienne'),
  ('fr', 'townhouse', 'maison-mitoyenne', 'maison-mitoyenne-neuve', 'maison-mitoyenne-ancienne'),
  ('fr', 'semi_detached', 'maison-jumelee', 'maison-jumelee-neuve', 'maison-jumelee-ancienne'),
  ('fr', 'quad', 'maison-jumelee', 'maison-jumelee-neuve', 'maison-jumelee-ancienne'),
  ('fr', 'bungalow', 'bungalow', 'bungalow-neuf', 'bungalow-ancien'),
  ('fr', 'duplex', 'duplex', 'duplex-neuf', 'duplex-ancien'),
  ('fr', 'ground_floor', 'rez-de-jardin', 'rez-de-jardin-neuf', 'rez-de-jardin-ancien'),
  ('fr', 'studio', 'studio', 'studio-neuf', 'studio-ancien'),
  ('fr', 'country_house', 'maison-de-campagne', 'maison-de-campagne-neuve', 'maison-de-campagne-ancienne'),
  ('fr', 'plot', 'terrain', null, null),
  ('fr', 'commercial', 'local-commercial', null, null),
  ('fr', 'office', 'bureau', null, null),
  ('fr', 'garage', 'garage', null, null),
  ('fr', 'property', 'logement', 'logement-neuf', 'logement-ancien'),
  ('fr', 'project', 'programme-neuf', null, null),
  -- German
  ('de', 'apartment', 'wohnung', 'neubau-wohnung', 'wohnung-wiederverkauf'),
  ('de', 'penthouse', 'penthouse', 'neubau-penthouse', 'penthouse-wiederverkauf'),
  ('de', 'villa', 'villa', 'neubau-villa', 'villa-wiederverkauf'),
  ('de', 'townhouse', 'reihenhaus', 'neubau-reihenhaus', 'reihenhaus-wiederverkauf'),
  ('de', 'semi_detached', 'doppelhaushaelfte', 'neubau-doppelhaushaelfte', 'doppelhaushaelfte-wiederverkauf'),
  ('de', 'quad', 'reihenhaus', 'neubau-reihenhaus', 'reihenhaus-wiederverkauf'),
  ('de', 'bungalow', 'bungalow', 'neubau-bungalow', 'bungalow-wiederverkauf'),
  ('de', 'duplex', 'maisonette', 'neubau-maisonette', 'maisonette-wiederverkauf'),
  ('de', 'ground_floor', 'erdgeschosswohnung', 'neubau-erdgeschosswohnung', 'erdgeschosswohnung-wiederverkauf'),
  ('de', 'studio', 'studio', 'neubau-studio', 'studio-wiederverkauf'),
  ('de', 'country_house', 'finca', 'neubau-finca', 'finca-wiederverkauf'),
  ('de', 'plot', 'grundstueck', null, null),
  ('de', 'commercial', 'gewerbeimmobilie', null, null),
  ('de', 'office', 'buero', null, null),
  ('de', 'garage', 'garage', null, null),
  ('de', 'property', 'immobilie', 'neubau-immobilie', 'immobilie-wiederverkauf'),
  ('de', 'project', 'neubau', null, null),
  -- Spanish
  ('es', 'apartment', 'apartamento', 'apartamento-obra-nueva', 'apartamento-segunda-mano'),
  ('es', 'penthouse', 'atico', 'atico-obra-nueva', 'atico-segunda-mano'),
  ('es', 'villa', 'villa', 'villa-obra-nueva', 'villa-segunda-mano'),
  ('es', 'townhouse', 'adosado', 'adosado-obra-nueva', 'adosado-segunda-mano'),
  ('es', 'semi_detached', 'pareado', 'pareado-obra-nueva', 'pareado-segunda-mano'),
  ('es', 'quad', 'quad', 'quad-obra-nueva', 'quad-segunda-mano'),
  ('es', 'bungalow', 'bungalow', 'bungalow-obra-nueva', 'bungalow-segunda-mano'),
  ('es', 'duplex', 'duplex', 'duplex-obra-nueva', 'duplex-segunda-mano'),
  ('es', 'ground_floor', 'planta-baja', 'planta-baja-obra-nueva', 'planta-baja-segunda-mano'),
  ('es', 'studio', 'estudio', 'estudio-obra-nueva', 'estudio-segunda-mano'),
  ('es', 'country_house', 'finca', 'finca-obra-nueva', 'finca-segunda-mano'),
  ('es', 'plot', 'parcela', null, null),
  ('es', 'commercial', 'local-comercial', null, null),
  ('es', 'office', 'oficina', null, null),
  ('es', 'garage', 'garaje', null, null),
  ('es', 'property', 'vivienda', 'vivienda-obra-nueva', 'vivienda-segunda-mano'),
  ('es', 'project', 'obra-nueva', null, null),
  -- Polish
  ('pl', 'apartment', 'apartament', 'nowy-apartament', 'apartament-z-drugiej-reki'),
  ('pl', 'penthouse', 'penthouse', 'nowy-penthouse', 'penthouse-z-drugiej-reki'),
  ('pl', 'villa', 'willa', 'nowa-willa', 'willa-z-drugiej-reki'),
  ('pl', 'townhouse', 'szeregowiec', 'nowy-szeregowiec', 'szeregowiec-z-drugiej-reki'),
  ('pl', 'semi_detached', 'blizniak', 'nowy-blizniak', 'blizniak-z-drugiej-reki'),
  ('pl', 'quad', 'szeregowiec', 'nowy-szeregowiec', 'szeregowiec-z-drugiej-reki'),
  ('pl', 'bungalow', 'bungalow', 'nowy-bungalow', 'bungalow-z-drugiej-reki'),
  ('pl', 'duplex', 'dupleks', 'nowy-dupleks', 'dupleks-z-drugiej-reki'),
  ('pl', 'ground_floor', 'apartament-na-parterze', 'nowy-apartament-na-parterze', 'apartament-na-parterze-z-drugiej-reki'),
  ('pl', 'studio', 'kawalerka', 'nowa-kawalerka', 'kawalerka-z-drugiej-reki'),
  ('pl', 'country_house', 'dom-wiejski', 'nowy-dom-wiejski', 'dom-wiejski-z-drugiej-reki'),
  ('pl', 'plot', 'dzialka', null, null),
  ('pl', 'commercial', 'lokal-uzytkowy', null, null),
  ('pl', 'office', 'biuro', null, null),
  ('pl', 'garage', 'garaz', null, null),
  ('pl', 'property', 'nieruchomosc', 'nowa-nieruchomosc', 'nieruchomosc-z-drugiej-reki'),
  ('pl', 'project', 'nowa-inwestycja', null, null)
on conflict (locale, kind) do update
  set base = excluded.base, new_build = excluded.new_build, resale = excluded.resale;

-- ---------------------------------------------------------------------------------------------
-- Helpers
-- ---------------------------------------------------------------------------------------------

-- Words for an address: "Cœur de Jávea / Xàbia" → "coeur-de-javea-xabia". Accents off,
-- œ → oe, æ → ae, ß → ss, ł → l, ñ → n; anything else that is not a letter or digit → "-".
create or replace function private.url_text(_s text)
returns text
language sql
stable
set search_path = public, extensions
as $$
  select nullif(trim(both '-' from regexp_replace(lower(extensions.unaccent(
    translate(
      replace(replace(replace(replace(replace(replace(coalesce(_s, ''),
        'œ', 'oe'), 'Œ', 'OE'), 'æ', 'ae'), 'Æ', 'AE'), 'ß', 'ss'), 'ẞ', 'SS'),
      'łŁøØđĐ', 'lLoOdD'))), '[^a-z0-9]+', '-', 'g')), '')
$$;

-- Kind of home from the type code of the feeds (several languages and spellings).
create or replace function private.url_type_kind(_code text)
returns text
language sql
immutable
as $$
  select case
    when c = '' then 'property'
    when c ~ '(penthouse|atico)' then 'penthouse'
    when c ~ '(ground-floor|planta-baja|^bajos?$)' then 'ground_floor'
    when c ~ '(studio|estudio)' then 'studio'
    when c ~ '(duplex)' then 'duplex'
    when c ~ '(quad)' then 'quad'
    when c ~ '(semi-detached|pareado)' then 'semi_detached'
    when c ~ '(town-?house|terraced|adosado)' then 'townhouse'
    when c ~ '(bungalow)' then 'bungalow'
    when c ~ '(apartment|apartamento|appartement|^flats?$|^pisos?$|hotel-apartment)' then 'apartment'
    when c ~ '(country-house|finca|cortijo|rustic)' then 'country_house'
    when c ~ '(villa|chalet|^casas?$|^house$|mansion|detached)' then 'villa'
    when c ~ '(office|oficina)' then 'office'
    when c ~ '(plot|^land$|parcela|terreno|^solar$)' then 'plot'
    when c ~ '(shop|commercial|^locale?s?$|edificio|building|retail|warehouse|nave)' then 'commercial'
    when c ~ '(garage|garaje|parking)' then 'garage'
    else 'property'
  end
  from (select lower(trim(coalesce(_code, ''))) as c) x
$$;

-- Joins the parts and keeps them short (at most _max_words words and _max_chars characters):
-- first the extra place word (island, "dubai") goes, then words at the end of the place, never
-- leaving a loose "de", "la", "al" … at the end.
create or replace function private.url_fit(
  _head text, _place text, _extra text, _max_words int default 6, _max_chars int default 60)
returns text
language plpgsql
immutable
as $$
declare
  p text[] := coalesce(string_to_array(nullif(_place, ''), '-'), '{}');
  x text := nullif(_extra, '');
  h text := nullif(_head, '');
  res text;
begin
  loop
    res := concat_ws('-', h, nullif(array_to_string(p, '-'), ''), x);
    exit when array_length(string_to_array(res, '-'), 1) <= _max_words
      and length(res) <= _max_chars;
    if x is not null then
      x := null;
    elsif coalesce(array_length(p, 1), 0) > 1 then
      p := p[1:array_length(p, 1) - 1];
      while coalesce(array_length(p, 1), 0) > 1
        and p[array_length(p, 1)] in ('de', 'del', 'la', 'las', 'los', 'el', 'al', 'l', 'd', 'y',
                                       'i', 'of', 'the', 'and', 'en', 'sur', 'san', 'santa') loop
        p := p[1:array_length(p, 1) - 1];
      end loop;
    else
      exit;
    end if;
  end loop;
  if length(res) > _max_chars then
    res := regexp_replace(left(res, _max_chars + 1), '-[^-]*$', '');
  end if;
  return trim(both '-' from res);
end;
$$;

-- The keywords of one home in one language, from its facts only.
create or replace function private.property_url_words(
  _locale text, _type_code text, _condition text, _country text,
  _province text, _costa text, _town text, _area text)
returns text
language plpgsql
stable
set search_path = public
as $$
declare
  l text := case _locale when 'fr-be' then 'fr' else _locale end;
  w public.url_words;
  head text;
  place text;
  extra text;
begin
  select * into w from public.url_words
  where locale = l and kind = private.url_type_kind(_type_code);
  if not found then
    select * into w from public.url_words where locale = l and kind = 'property';
  end if;
  head := case _condition
    when 'new_build' then coalesce(w.new_build, w.base)
    when 'resale' then coalesce(w.resale, w.base)
    else w.base
  end;
  if lower(coalesce(_country, '')) = 'ae' or concat_ws(' ', _province, _town) ~* 'dubai' then
    -- Dubai: the district + "dubai" (apartment-dubai-islands-dubai); "Downtown Dubai" once.
    place := coalesce(private.url_text(_area), private.url_text(_town), 'dubai');
    if place !~ '(^|-)dubai$' then extra := 'dubai'; end if;
  elsif concat_ws(' ', _province, _costa, _town, _area) ~* 'tenerife' then
    -- Tenerife: the town + the island (penthouse-callao-salvaje-tenerife).
    place := coalesce(private.url_text(_town), private.url_text(_area), 'tenerife');
    if place !~ '(^|-)tenerife(-|$)' then extra := 'tenerife'; end if;
  else
    place := coalesce(private.url_text(_town), private.url_text(_area),
                      private.url_text(_costa), private.url_text(_province));
  end if;
  return private.url_fit(head, place, extra, 6, 60);
end;
$$;

create or replace function private.url_locales()
returns text[]
language sql
immutable
as $$ select array['nl', 'nl-be', 'en', 'fr', 'fr-be', 'es', 'pl', 'de'] $$;

-- All languages of one home, from the row as it is now.
create or replace function private.property_url_slugs(_property_id bigint)
returns jsonb
language sql
stable
security definer
set search_path = public
as $$
  select jsonb_object_agg(l, private.property_url_words(
    l, t.code, p.condition::text, p.country_code, p.province, p.costa, p.town, p.area))
  from public.properties p
  left join public.property_types t on t.id = p.type_id
  cross join unnest(private.url_locales()) l
  where p.id = _property_id
$$;

-- ---------------------------------------------------------------------------------------------
-- Homes
-- ---------------------------------------------------------------------------------------------
create table if not exists public.property_urls (
  property_id bigint primary key references public.properties (id) on delete cascade,
  -- {"nl": "nieuwbouw-appartement-estepona", "en": "new-build-apartment-estepona", …}
  slugs jsonb not null,
  -- Set when the home is first published: from then on only "URL bijwerken" changes it.
  fixed_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
alter table public.property_urls enable row level security;
drop policy if exists property_urls_staff_read on public.property_urls;
create policy property_urls_staff_read on public.property_urls
  for select to authenticated using ((select private.is_staff((select auth.uid()))));

-- A new home (any import, or by hand): keywords at once, from the facts. Until it is first
-- published they follow its facts; from then on they stay.
create or replace function private.keep_property_url()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  insert into public.property_urls as u (property_id, slugs, fixed_at)
  values (new.id, private.property_url_slugs(new.id), case when new.published then now() end)
  on conflict (property_id) do update
    set slugs = excluded.slugs, fixed_at = excluded.fixed_at, updated_at = now()
    where u.fixed_at is null;
  return null;
end;
$$;

drop trigger if exists properties_url on public.properties;
create trigger properties_url
  after insert or update of type_id, condition, country_code, province, costa, town, area, published
  on public.properties
  for each row execute function private.keep_property_url();

-- One-off: every home that exists now. Homes that are online are fixed at once.
insert into public.property_urls (property_id, slugs, fixed_at)
select p.id, private.property_url_slugs(p.id), case when p.published then now() end
from public.properties p
on conflict (property_id) do nothing;

-- The site: keywords of all online homes in one language, {"GE_APP_MALAG_I7683": "…", …}.
create or replace function public.property_url_slugs(_locale text)
returns jsonb
language sql
stable
security definer
set search_path = public
as $$
  select coalesce(jsonb_object_agg(p.reference, u.slugs ->> _locale), '{}'::jsonb)
  from public.properties p
  join public.property_urls u on u.property_id = p.id
  where p.published and u.slugs ? _locale
$$;

-- The site: all languages of one online home (page, hreflang, old links).
create or replace function public.property_url_slugs_of(_reference text)
returns jsonb
language sql
stable
security definer
set search_path = public
as $$
  select u.slugs
  from public.properties p
  join public.property_urls u on u.property_id = p.id
  where lower(p.reference) = lower(_reference) and p.published
  limit 1
$$;

-- PMS button "URL bijwerken": new keywords from the facts as they are now. The old address
-- keeps working with one 301 (the reference stays the key). Logged in property_changes.
create or replace function public.property_url_refresh(_property_id bigint)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  before jsonb;
  after jsonb;
begin
  if not (auth.role() = 'service_role' or private.is_editor(auth.uid())) then
    raise exception 'not allowed';
  end if;
  select slugs into before from public.property_urls where property_id = _property_id;
  after := private.property_url_slugs(_property_id);
  if after is null then raise exception 'unknown home %', _property_id; end if;
  insert into public.property_urls as u (property_id, slugs, fixed_at)
  values (_property_id, after, now())
  on conflict (property_id) do update set slugs = excluded.slugs, fixed_at = now(), updated_at = now();
  if before is distinct from after then
    insert into public.property_changes (property_id, user_id, action, changes)
    values (_property_id, auth.uid(), 'url_updated', jsonb_build_object('old', before, 'new', after));
  end if;
  return jsonb_build_object('old', before, 'new', after);
end;
$$;

-- ---------------------------------------------------------------------------------------------
-- Projects
-- ---------------------------------------------------------------------------------------------

create table if not exists public.project_urls (
  project_id bigint primary key references public.projects (id) on delete cascade,
  url_key text not null unique,
  slugs jsonb not null,
  fixed_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
alter table public.project_urls enable row level security;
drop policy if exists project_urls_staff_read on public.project_urls;
create policy project_urls_staff_read on public.project_urls
  for select to authenticated using ((select private.is_staff((select auth.uid()))));

-- Fixed key of a project: our unit numbering when the units have one (GE-ICO_3 → ge-ico-3,
-- GE-PS → ge-ps, GE-BLR → ge-blr), else gp-<id>. Never the same key for two projects.
create or replace function private.project_url_key(_project_id bigint)
returns text
language sql
stable
security definer
set search_path = public
as $$
  with code as (
    select lower(regexp_replace(m[1], '[^A-Za-z0-9]+', '-', 'g')) as k
    from (
      select regexp_match(trim(legacy_reference), '^(GE-[A-Z]+(?:_[0-9]+)?(?: [IVX]+)?)(?:[ -]|$)') as m
      from public.properties
      where project_id = _project_id and legacy_reference is not null
    ) x
    where m is not null
    group by 1
    order by count(*) desc, 1
    limit 1
  )
  select coalesce(
    (select k from code
     where not exists (
       select 1 from public.project_urls o where o.url_key = code.k and o.project_id <> _project_id)),
    'gp-' || _project_id)
$$;

-- Keywords of a project: name + new build + town (blue-line-residence-nieuwbouw-benidorm).
create or replace function private.project_url_words(_locale text, _name text, _town text)
returns text
language plpgsql
stable
set search_path = public
as $$
declare
  l text := case _locale when 'fr-be' then 'fr' else _locale end;
  n text := private.url_text(_name);
  t text := private.url_text(_town);
  nw text;
  res text;
begin
  select base into nw from public.url_words where locale = l and kind = 'project';
  -- The town only once: "Pure Sea Villajoyosa" + Villajoyosa.
  if t is not null and n is not null and ('-' || n || '-') like ('%-' || t || '-%') then
    t := null;
  end if;
  res := concat_ws('-', n, nw, t);
  if array_length(string_to_array(res, '-'), 1) > 7 or length(res) > 60 then
    res := concat_ws('-', n, nw);
  end if;
  if length(res) > 60 then
    res := regexp_replace(left(res, 61), '-[^-]*$', '');
  end if;
  return trim(both '-' from res);
end;
$$;

create or replace function private.project_url_slugs(_project_id bigint)
returns jsonb
language sql
stable
security definer
set search_path = public
as $$
  select jsonb_object_agg(l, private.project_url_words(l, p.name, p.town))
  from public.projects p
  cross join unnest(private.url_locales()) l
  where p.id = _project_id
$$;

create or replace function private.keep_project_url()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  insert into public.project_urls as u (project_id, url_key, slugs, fixed_at)
  values (new.id, private.project_url_key(new.id), private.project_url_slugs(new.id),
          case when new.published then now() end)
  on conflict (project_id) do update
    set url_key = excluded.url_key, slugs = excluded.slugs, fixed_at = excluded.fixed_at,
        updated_at = now()
    where u.fixed_at is null;
  return null;
end;
$$;

drop trigger if exists projects_url on public.projects;
create trigger projects_url
  after insert or update of name, town, published
  on public.projects
  for each row execute function private.keep_project_url();

-- One-off: every project that exists now (one by one, so the keys stay unique).
do $$
declare
  r record;
begin
  for r in select id, published from public.projects order by id loop
    insert into public.project_urls (project_id, url_key, slugs, fixed_at)
    values (r.id, private.project_url_key(r.id), private.project_url_slugs(r.id),
            case when r.published then now() end)
    on conflict (project_id) do nothing;
  end loop;
end;
$$;

-- The site: key and keywords of every online project.
create or replace function public.site_project_urls()
returns jsonb
language sql
stable
security definer
set search_path = public
as $$
  select coalesce(jsonb_agg(jsonb_build_object('id', p.id, 'key', u.url_key, 'slugs', u.slugs)
                            order by p.id), '[]'::jsonb)
  from public.projects p
  join public.project_urls u on u.project_id = p.id
  where p.published
$$;

-- PMS button "URL bijwerken" on a project: new keywords from its name and town (the key stays).
create or replace function public.project_url_refresh(_project_id bigint)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  before jsonb;
  after jsonb;
begin
  if not (auth.role() = 'service_role' or private.is_editor(auth.uid())) then
    raise exception 'not allowed';
  end if;
  select slugs into before from public.project_urls where project_id = _project_id;
  after := private.project_url_slugs(_project_id);
  if after is null then raise exception 'unknown project %', _project_id; end if;
  insert into public.project_urls as u (project_id, url_key, slugs, fixed_at)
  values (_project_id, private.project_url_key(_project_id), after, now())
  on conflict (project_id) do update set slugs = excluded.slugs, fixed_at = now(), updated_at = now();
  return jsonb_build_object('old', before, 'new', after);
end;
$$;

revoke all on function private.url_text(text) from public, anon;
revoke all on function private.property_url_slugs(bigint) from public, anon, authenticated;
revoke all on function private.project_url_slugs(bigint) from public, anon, authenticated;
revoke all on function private.project_url_key(bigint) from public, anon, authenticated;
revoke all on function public.property_url_refresh(bigint) from public, anon;
revoke all on function public.project_url_refresh(bigint) from public, anon;
grant execute on function public.property_url_slugs(text) to anon, authenticated, service_role;
grant execute on function public.property_url_slugs_of(text) to anon, authenticated, service_role;
grant execute on function public.site_project_urls() to anon, authenticated, service_role;
grant execute on function public.property_url_refresh(bigint) to authenticated, service_role;
grant execute on function public.project_url_refresh(bigint) to authenticated, service_role;

notify pgrst, 'reload schema';
