-- 090: richer town and community pages (src/components/areas/area-page.tsx).
--
-- area_texts      the editorial blocks of a town page per language (location and atmosphere,
--                 getting there, advantages, points of attention, suited / not suited for,
--                 questions and answers), written at night by scripts/pms-import/area-texts.mjs
--                 (Opus writes Flemish Dutch, Sonnet translates). Everything starts as a
--                 concept; the site only shows status 'approved' (PMS → Gemeenten). Approving a
--                 newer text replaces the older approved one of the same town and language.
-- area_market()   live market figures of a town or community from the homes for sale: number
--                 of homes, median price and median price per m² per kind of home, share with
--                 sea view, near the beach and with a pool, new build against resale. Used by
--                 every town page (no approval needed: only counts of our own listings).
-- Safe to run more than once.

create table if not exists public.area_texts (
  id bigint generated always as identity primary key,
  region text not null,                       -- key in src/lib/areas.ts (costa-blanca-north, dubai …)
  town_slug text not null,                    -- address part of the town ("la-villajoyosa-vila-joiosa")
  town_name text not null,
  locale text not null check (locale in ('nl-be', 'nl', 'en', 'fr', 'es', 'de', 'pl')),
  blocks jsonb not null default '{}',
  status text not null default 'concept'
    check (status in ('concept', 'approved', 'rejected', 'replaced')),
  author text,                                -- "Claude Opus", "Claude Sonnet (vertaling)", or the editor
  model text,
  batch uuid,                                 -- the languages written together in one run
  facts jsonb,                                -- what the writer was given (for the reviewer)
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  edited_by uuid references auth.users (id) on delete set null,
  approved_at timestamptz,
  approved_by uuid references auth.users (id) on delete set null
);
create index if not exists area_texts_town_idx on public.area_texts (region, town_slug, locale, status);
create index if not exists area_texts_batch_idx on public.area_texts (batch);
create unique index if not exists area_texts_one_approved
  on public.area_texts (region, town_slug, locale) where status = 'approved';

alter table public.area_texts enable row level security;
drop policy if exists area_texts_public on public.area_texts;
create policy area_texts_public on public.area_texts
  for select to anon, authenticated using (status = 'approved');
drop policy if exists area_texts_staff on public.area_texts;
create policy area_texts_staff on public.area_texts
  for all to authenticated
  using ((select private.is_staff((select auth.uid()))))
  with check ((select private.is_staff((select auth.uid()))));

-- Approving sets who and when, and retires the previously approved text of that town and
-- language; an edit by an editor is remembered.
create or replace function private.area_texts_touch()
returns trigger language plpgsql set search_path = '' as $$
begin
  new.updated_at := now();
  if tg_op = 'UPDATE' and new.blocks is distinct from old.blocks and auth.uid() is not null then
    new.edited_by := auth.uid();
  end if;
  if new.status = 'approved' and (tg_op = 'INSERT' or old.status is distinct from 'approved') then
    new.approved_at := now();
    new.approved_by := coalesce(auth.uid(), new.approved_by);
    update public.area_texts set status = 'replaced', updated_at = now()
      where region = new.region and town_slug = new.town_slug and locale = new.locale
        and status = 'approved' and id <> new.id;
  end if;
  return new;
end $$;
drop trigger if exists area_texts_touch on public.area_texts;
create trigger area_texts_touch before insert or update on public.area_texts
  for each row execute function private.area_texts_touch();

-- Market figures of one place: the homes for sale (published, not sold, with a price) in any
-- of the given town or zone names, in one country. Plots, shops, garages and buildings are
-- left out. Medians, not averages: one villa of 5 million does not move them.
create or replace function public.area_market(_country text, _towns text[])
returns jsonb
language sql
stable
security definer
set search_path = public
as $$
  with homes as (
    select p.id, p.price::numeric as price, p.built_m2::numeric as m2, p.condition::text as cond,
      case
        when pt.code in ('penthouse', 'atico') then 'penthouse'
        when pt.code = 'apartment' then 'apartment'
        when pt.code = 'bungalow' then 'bungalow'
        when pt.code in ('town-house', 'townhouse', 'quad-house') then 'townhouse'
        when pt.code in ('villa', 'casas', 'country-house') then 'villa'
      end as kind,
      p.distance_beach_m,
      exists (
        select 1 from public.property_features pf join public.features f on f.id = pf.feature_id
        where pf.property_id = p.id
          and f.code in ('vistas-al-mar', 'views-sea', 'sea-views', 'first-line-to-the-sea')
      ) as sea_view,
      (nullif(trim(coalesce(p.pool, '')), '') is not null
        and lower(p.pool) not in ('no', 'none', 'false', '0'))
      or exists (
        select 1 from public.property_features pf join public.features f on f.id = pf.feature_id
        where pf.property_id = p.id
          and f.code in ('communal-pool', 'private-pool', 'swimming-pool', 'community-pool',
                         'indoor-swimming-pool', 'heated-pool')
      ) as pool
    from public.properties p
    left join public.property_types pt on pt.id = p.type_id
    where p.published
      and p.archived_at is null
      and coalesce(p.show_in_listing, true)
      and not p.sold
      and p.operation::text = 'sale'
      and p.price > 0
      and p.country_code = _country
      and (trim(p.town) = any (_towns) or trim(p.area) = any (_towns))
  ),
  h as (select * from homes where kind is not null),
  t as (
    select kind, count(*) as n,
      percentile_cont(0.5) within group (order by price) as med,
      min(price) as low,
      percentile_cont(0.5) within group (order by price / nullif(m2, 0)) filter (where m2 >= 20) as med_m2,
      count(*) filter (where m2 >= 20) as n_m2
    from h group by kind
  )
  select jsonb_build_object(
    'homes', (select count(*) from h),
    'median_price', (select round(percentile_cont(0.5) within group (order by price))::bigint from h),
    'median_m2', (select round(percentile_cont(0.5) within group (order by price / nullif(m2, 0)) filter (where m2 >= 20))::bigint from h),
    'n_m2', (select count(*) filter (where m2 >= 20) from h),
    'sea_view', (select count(*) filter (where sea_view) from h),
    'beach_known', (select count(*) filter (where distance_beach_m > 0) from h),
    'beach_1km', (select count(*) filter (where distance_beach_m > 0 and distance_beach_m <= 1000) from h),
    'pool', (select count(*) filter (where pool) from h),
    'new_build', (select count(*) filter (where cond = 'new_build') from h),
    'resale', (select count(*) filter (where cond = 'resale') from h),
    'types', coalesce((
      select jsonb_agg(jsonb_build_object(
        'type', kind, 'homes', n, 'median_price', round(med)::bigint, 'from_price', round(low)::bigint,
        'median_m2', case when n_m2 >= 3 then round(med_m2)::bigint end
      ) order by n desc)
      from t
    ), '[]'::jsonb)
  )
$$;
revoke all on function public.area_market(text, text[]) from public;
grant execute on function public.area_market(text, text[]) to anon, authenticated, service_role;

notify pgrst, 'reload schema';
