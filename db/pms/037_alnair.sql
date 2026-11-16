-- 037: Dubai projects from Alnair (alnair.ae), with a choice per developer.
--
-- * Feed "Dubai – Alnair" (prefix DXB-ALN): every Dubai project in Alnair comes into the PMS
--   each night (scripts/dubai-import/alnair.mjs; the API key stays in AI Studio, secret
--   ALNAIR_API_KEY, and is used by the website's import endpoint).
-- * properties.developer: the developer of a project.
-- * developers: one row per developer, with "show on website". A project of the Alnair feed
--   is online exactly when its developer is switched on; switching a developer on or off in
--   PMS → Ontwikkelaars publishes or hides all its projects at once. New developers arrive
--   switched off. The nine Gold Estates works with start switched on.
-- The old per-developer feeds stay as they are until 038 switches them off (after the first
-- Alnair import), so Dubai never disappears from the website in between.
-- Safe to run more than once.

alter table public.properties
  add column if not exists developer text;

create index if not exists properties_developer_idx on public.properties (developer)
  where developer is not null;

create table if not exists public.developers (
  name text primary key,
  show_on_site boolean not null default false,
  created_at timestamptz not null default now()
);

alter table public.developers enable row level security;
revoke all on public.developers from anon;
grant select, update on public.developers to authenticated;

drop policy if exists "Staff read developers" on public.developers;
create policy "Staff read developers" on public.developers
  for select to authenticated using ((select private.is_staff((select auth.uid()))));

drop policy if exists "Editors update developers" on public.developers;
create policy "Editors update developers" on public.developers
  for update to authenticated
  using ((select private.is_editor((select auth.uid()))))
  with check ((select private.is_editor((select auth.uid()))));

insert into public.feeds (name, prefix, format, url, active, auto_publish, mediaelx_partner, source_count, notes)
select 'Dubai – Alnair', 'DXB-ALN', 'website'::public.feed_format, 'https://alnair.ae', true, false, false, 0,
       'All Dubai projects from the Alnair API (nightly). Online per developer: PMS → Ontwikkelaars.'
where not exists (select 1 from public.feeds where prefix = 'DXB-ALN');

insert into public.developers (name, show_on_site)
values ('Emaar Properties', true), ('Damac', true), ('Sobha', true), ('Binghatti', true),
       ('Samana', true), ('Imtiaz', true), ('Danube', true), ('Beyond', true), ('Ellington', true)
on conflict (name) do nothing;

-- An Alnair project is online exactly when its developer is switched on.
create or replace function private.alnair_visibility()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if new.developer is null
     or new.feed_id is distinct from (select id from public.feeds where prefix = 'DXB-ALN') then
    return new;
  end if;
  insert into public.developers (name) values (new.developer) on conflict (name) do nothing;
  new.published := coalesce((select d.show_on_site from public.developers d where d.name = new.developer), false);
  return new;
end
$$;

drop trigger if exists properties_alnair_visibility on public.properties;
create trigger properties_alnair_visibility
  before insert or update of developer on public.properties
  for each row execute function private.alnair_visibility();

-- Switching a developer on or off publishes or hides all its Alnair projects.
create or replace function private.developer_switched()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if new.show_on_site is distinct from old.show_on_site then
    update public.properties
    set published = new.show_on_site
    where developer = new.name
      and feed_id = (select id from public.feeds where prefix = 'DXB-ALN');
  end if;
  return new;
end
$$;

drop trigger if exists developers_switched on public.developers;
create trigger developers_switched
  after update of show_on_site on public.developers
  for each row execute function private.developer_switched();

-- Number of Alnair projects per developer, for PMS → Ontwikkelaars (staff only).
create or replace function public.developer_overview()
returns table (name text, show_on_site boolean, projects bigint, for_sale bigint)
language sql
stable
security definer
set search_path = public
as $$
  select d.name, d.show_on_site,
         count(p.id) as projects,
         count(p.id) filter (where not p.sold) as for_sale
  from public.developers d
  left join public.properties p
    on p.developer = d.name and p.archived_at is null
   and p.feed_id = (select id from public.feeds where prefix = 'DXB-ALN')
  where (select private.is_staff((select auth.uid())))
  group by d.name, d.show_on_site
  order by d.show_on_site desc, count(p.id) desc, d.name
$$;

revoke all on function public.developer_overview() from public, anon;
grant execute on function public.developer_overview() to authenticated;
