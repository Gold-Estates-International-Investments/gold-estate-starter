-- 035: Own projects on the website (Projecten / Projects / Projets …).
--
-- * project_images: the photo series of a project, managed in PMS → Projecten. The first
--   photo is the featured one; on the website they fade in and out starting with it. A photo
--   is either uploaded (storage_path in the "property-images" bucket, under projects/<id>/)
--   or taken from a unit (source_url / storage_path of that unit photo).
-- * The existing cover photo of each project becomes its first project photo.
-- * site_projects(locale) and site_project(slug, locale): everything the website shows, in
--   one call each, for projects that are online. Sold units keep their place but never
--   show a price. Without own project photos, the units' main photos are used.
-- Safe to run more than once.

create table if not exists public.project_images (
  id bigint generated always as identity primary key,
  project_id bigint not null references public.projects (id) on delete cascade,
  position int not null default 0,
  storage_path text,
  source_url text,
  created_at timestamptz not null default now(),
  check (storage_path is not null or source_url is not null)
);

create index if not exists project_images_project_idx on public.project_images (project_id, position);
create index if not exists project_images_to_copy_idx on public.project_images (id) where storage_path is null;

alter table public.project_images enable row level security;
grant select on public.project_images to anon, authenticated;
grant insert, update, delete on public.project_images to authenticated;

drop policy if exists "Public read project images" on public.project_images;
create policy "Public read project images" on public.project_images
  for select using (
    exists (select 1 from public.projects p where p.id = project_id and p.published)
    or (select private.is_staff((select auth.uid())))
  );

drop policy if exists "Editors manage project images" on public.project_images;
create policy "Editors manage project images" on public.project_images
  for all to authenticated
  using ((select private.is_editor((select auth.uid()))))
  with check ((select private.is_editor((select auth.uid()))));

-- The existing cover photo becomes the first project photo (once).
insert into public.project_images (project_id, position, source_url)
select p.id, 0, p.cover_image_url
from public.projects p
where coalesce(p.cover_image_url, '') <> ''
  and not exists (select 1 from public.project_images i where i.project_id = p.id);

-- Text in the visitor's language, else Belgian Dutch/Dutch, English, any.
create or replace function private.pick_i18n(_texts jsonb, _locale text)
returns text
language sql
immutable
as $$
  select coalesce(
    nullif(_texts ->> _locale, ''),
    nullif(_texts ->> case _locale when 'nl' then 'nl-be' when 'nl-be' then 'nl' else '' end, ''),
    nullif(_texts ->> 'en', ''),
    nullif(_texts ->> 'nl-be', ''),
    nullif(_texts ->> 'nl', ''),
    (select nullif(value, '') from jsonb_each_text(coalesce(_texts, '{}'::jsonb)) limit 1)
  )
$$;

-- Units of a project as the website shows them (online, not archived).
create or replace function private.project_units(_project_id bigint)
returns setof public.properties
language sql
stable
security definer
set search_path = public
as $$
  select p.*
  from public.properties p
  where p.project_id = _project_id and p.published and p.archived_at is null
$$;

-- Photos of a project: its own series, else the main photo of each unit (available first).
create or replace function private.project_photos(_project_id bigint, _max int)
returns jsonb
language sql
stable
security definer
set search_path = public
as $$
  select coalesce(
    (select jsonb_agg(jsonb_build_object('url', i.source_url, 'path', i.storage_path) order by i.position, i.id)
       from (select * from public.project_images where project_id = _project_id
             order by position, id limit _max) i),
    (select jsonb_agg(x.img order by x.ord)
       from (
         select jsonb_build_object('url', im.source_url, 'path', im.storage_path) as img,
                row_number() over (order by (u.sold or u.reserved), u.price desc nulls last, u.id) as ord
         from private.project_units(_project_id) u
         join lateral (
           select source_url, storage_path from public.property_images
           where property_id = u.id and not hidden
           order by position limit 1
         ) im on true
         limit _max
       ) x),
    '[]'::jsonb
  )
$$;

-- All projects that are online, for the overview page.
create or replace function public.site_projects(_locale text default 'en')
returns jsonb
language sql
stable
security definer
set search_path = public
as $$
  select coalesce(jsonb_agg(row_to_json(t)::jsonb order by t.sold_out, t.featured desc, t.sort_order, t.id), '[]'::jsonb)
  from (
    select
      p.id,
      p.name,
      coalesce(nullif(p.slug_i18n ->> _locale, ''), nullif(p.slug_i18n ->> 'en', ''), p.slug) as slug,
      p.slug_i18n,
      coalesce(private.pick_i18n(p.title_i18n, _locale), p.name) as title,
      private.pick_i18n(p.seo_description_i18n, _locale) as excerpt,
      p.town, p.province, p.country_code, p.status, p.featured, p.sort_order,
      c.total, c.available, c.optioned, c.sold,
      (p.status = 'sold_out' or (c.total > 0 and c.available + c.optioned = 0)) as sold_out,
      coalesce(c.price_from, case when p.status <> 'sold_out' then p.price_from end) as price_from,
      private.project_photos(p.id, 6) as images
    from public.projects p
    cross join lateral (
      select count(*)::int as total,
             count(*) filter (where not u.sold and not u.reserved)::int as available,
             count(*) filter (where not u.sold and u.reserved)::int as optioned,
             count(*) filter (where u.sold)::int as sold,
             min(u.price) filter (where not u.sold and not u.reserved and u.price > 0) as price_from
      from private.project_units(p.id) u
    ) c
    where p.published
  ) t
$$;

-- One project with its units, for the project page. _slug may be any language's slug.
create or replace function public.site_project(_slug text, _locale text default 'en')
returns jsonb
language sql
stable
security definer
set search_path = public
as $$
  select jsonb_build_object(
    'id', p.id,
    'slug_i18n', p.slug_i18n,
    'slug', p.slug,
    'title', coalesce(private.pick_i18n(p.title_i18n, _locale), p.name),
    'content', private.pick_i18n(p.content_i18n, _locale),
    'seo_title', private.pick_i18n(p.seo_title_i18n, _locale),
    'seo_description', private.pick_i18n(p.seo_description_i18n, _locale),
    'town', p.town, 'province', p.province, 'country_code', p.country_code,
    'status', p.status,
    'price_from', (select min(u.price) from private.project_units(p.id) u
                   where not u.sold and not u.reserved and u.price > 0),
    'images', private.project_photos(p.id, 24),
    'lat', (select avg(u.lat) from private.project_units(p.id) u where u.lat is not null),
    'lng', (select avg(u.lng) from private.project_units(p.id) u where u.lng is not null),
    'units', coalesce((
      select jsonb_agg(jsonb_build_object(
        'id', u.id,
        'reference', u.reference,
        'title', coalesce(
          (select t.title from public.property_translations t
           where t.property_id = u.id and coalesce(t.title, '') <> ''
           order by (t.locale = _locale) desc, (t.locale = 'en') desc limit 1), u.reference),
        'type_code', (select pt.code from public.property_types pt where pt.id = u.type_id),
        'floor', u.floor,
        'bedrooms', u.bedrooms,
        'bathrooms', u.bathrooms,
        'built_m2', u.built_m2,
        'terrace_m2', u.terrace_m2,
        'solarium_m2', u.solarium_m2,
        'price', case when u.sold then null else u.price end,
        'status', case when u.sold then 'sold' when u.reserved then 'option' else 'available' end,
        'image', (select jsonb_build_object('url', i.source_url, 'path', i.storage_path)
                  from public.property_images i
                  where i.property_id = u.id and not i.hidden order by i.position limit 1)
      ) order by u.sold, u.reserved, u.floor nulls last, u.reference)
      from private.project_units(p.id) u
    ), '[]'::jsonb)
  )
  from public.projects p
  where p.published
    and (p.slug = _slug
         or exists (select 1 from jsonb_each_text(p.slug_i18n) s where s.value = _slug)
         or p.id::text = _slug)
  limit 1
$$;

revoke all on function public.site_projects(text) from public;
revoke all on function public.site_project(text, text) from public;
grant execute on function public.site_projects(text) to anon, authenticated;
grant execute on function public.site_project(text, text) to anon, authenticated;
