-- 081: "Top 3" (PMS → SEO & Content → Top 3). Every week Claude looks at the searches for which
-- Google already shows a page at positions 4–20 (Search Console, db/pms/051) and writes an
-- addition for that page: a section with the answers searchers want, a short FAQ and internal
-- links (scripts/pms-import/page-boost.mjs). It only adds, unless it explains why a rewrite is
-- better. Everything starts as a concept; online only after approval in the PMS.
--
-- page_boosts               one addition per page (path without the domain), its target
--                           searches and the figures before; status concept | live | rejected.
-- page_boost_candidates()   pages with searches at positions 4–20 and enough impressions, not
--                           touched in the last 28 days (the server and staff only).
-- page_boost_effect()       per live addition: clicks, impressions and position for the page
--                           and for its target searches, _days before and after going live.
-- Safe to run more than once.

create table if not exists public.page_boosts (
  id bigint generated always as identity primary key,
  path text not null,
  locale text not null default 'nl',
  kind text not null default 'other',
  queries jsonb not null default '[]',
  mode text not null default 'append' check (mode in ('append', 'rewrite')),
  reason text,
  content jsonb not null default '{}',
  status text not null default 'concept' check (status in ('concept', 'live', 'rejected')),
  before jsonb,
  created_at timestamptz not null default now(),
  approved_at timestamptz,
  approved_by uuid references auth.users (id) on delete set null,
  updated_at timestamptz not null default now()
);
create index if not exists page_boosts_path_idx on public.page_boosts (path, status);

alter table public.page_boosts enable row level security;
drop policy if exists page_boosts_public on public.page_boosts;
create policy page_boosts_public on public.page_boosts
  for select to anon, authenticated using (status = 'live');
drop policy if exists page_boosts_staff on public.page_boosts;
create policy page_boosts_staff on public.page_boosts
  for all to authenticated
  using ((select private.is_staff((select auth.uid()))))
  with check ((select private.is_staff((select auth.uid()))));

-- Approving sets the date (the effect is measured from it); one live addition per page.
create or replace function private.page_boosts_touch()
returns trigger language plpgsql set search_path = '' as $$
begin
  new.updated_at := now();
  if new.status = 'live' and (tg_op = 'INSERT' or old.status is distinct from 'live') then
    new.approved_at := coalesce(new.approved_at, now());
    new.approved_by := coalesce(new.approved_by, auth.uid());
    update public.page_boosts set status = 'rejected', updated_at = now()
      where path = new.path and status = 'live' and id <> new.id;
  end if;
  return new;
end $$;
drop trigger if exists page_boosts_touch on public.page_boosts;
create trigger page_boosts_touch before insert or update on public.page_boosts
  for each row execute function private.page_boosts_touch();

create or replace function public.page_boost_candidates(_days int default 28, _limit int default 40)
returns table (
  path text, kind text, lang text, clicks bigint, impressions bigint, avg_position real,
  queries jsonb
)
language sql stable security definer set search_path = public as $$
  with q as (
    select private.seo_path(r.page) as p, r.query,
           sum(r.clicks) as c, sum(r.impressions) as i,
           sum(r.position * r.impressions) / nullif(sum(r.impressions), 0) as pos
    from public.gsc_rows r
    where r.date >= current_date - least(greatest(_days, 7), 180)
      and (auth.role() = 'service_role' or private.is_staff(auth.uid()))
    group by 1, 2
  ), t as (
    select * from q where pos between 4 and 20 and i >= 5
  ), page as (
    select t.p, sum(t.c)::bigint as c, sum(t.i)::bigint as i,
           (sum(t.pos * t.i) / nullif(sum(t.i), 0))::real as pos,
           jsonb_agg(jsonb_build_object('query', t.query, 'clicks', t.c, 'impressions', t.i,
                     'position', round(t.pos::numeric, 1)) order by t.i desc) as qs
    from t group by t.p
  )
  select page.p, private.seo_kind(page.p), private.seo_lang(page.p), page.c, page.i, page.pos,
         (select jsonb_agg(x) from (select x from jsonb_array_elements(page.qs) x limit 12) s)
  from page
  where page.p !~ '^/pms-admin'
    and not exists (
      select 1 from public.page_boosts b
      where b.path = page.p and b.status <> 'rejected' and b.created_at > now() - interval '28 days'
    )
  order by page.i desc
  limit least(greatest(_limit, 1), 200)
$$;
revoke all on function public.page_boost_candidates(int, int) from public, anon;
grant execute on function public.page_boost_candidates(int, int) to authenticated, service_role;

create or replace function public.page_boost_effect(_days int default 28)
returns table (
  id bigint, path text, approved_at timestamptz,
  clicks_before bigint, clicks_after bigint, impressions_before bigint, impressions_after bigint,
  position_before real, position_after real,
  target_position_before real, target_position_after real
)
language sql stable security definer set search_path = public as $$
  with b as (
    select pb.id, pb.path, pb.approved_at,
           array(select lower(x ->> 'query') from jsonb_array_elements(pb.queries) x) as qs
    from public.page_boosts pb
    where pb.status = 'live' and pb.approved_at is not null
      and (auth.role() = 'service_role' or private.is_staff(auth.uid()))
  ), g as (
    select b.id,
      sum(r.clicks) filter (where r.date < b.approved_at::date) as cb,
      sum(r.clicks) filter (where r.date >= b.approved_at::date) as ca,
      sum(r.impressions) filter (where r.date < b.approved_at::date) as ib,
      sum(r.impressions) filter (where r.date >= b.approved_at::date) as ia,
      sum(r.position * r.impressions) filter (where r.date < b.approved_at::date) as pb,
      sum(r.position * r.impressions) filter (where r.date >= b.approved_at::date) as pa,
      sum(r.impressions) filter (where r.date < b.approved_at::date and lower(r.query) = any (b.qs)) as tib,
      sum(r.impressions) filter (where r.date >= b.approved_at::date and lower(r.query) = any (b.qs)) as tia,
      sum(r.position * r.impressions) filter (where r.date < b.approved_at::date and lower(r.query) = any (b.qs)) as tpb,
      sum(r.position * r.impressions) filter (where r.date >= b.approved_at::date and lower(r.query) = any (b.qs)) as tpa
    from b join public.gsc_rows r
      on private.seo_path(r.page) = b.path
     and r.date between b.approved_at::date - _days and b.approved_at::date + _days
    group by b.id
  )
  select b.id, b.path, b.approved_at,
    coalesce(g.cb, 0)::bigint, coalesce(g.ca, 0)::bigint, coalesce(g.ib, 0)::bigint, coalesce(g.ia, 0)::bigint,
    (g.pb / nullif(g.ib, 0))::real, (g.pa / nullif(g.ia, 0))::real,
    (g.tpb / nullif(g.tib, 0))::real, (g.tpa / nullif(g.tia, 0))::real
  from b left join g on g.id = b.id
  order by b.approved_at desc
$$;
revoke all on function public.page_boost_effect(int) from public, anon;
grant execute on function public.page_boost_effect(int) to authenticated, service_role;

notify pgrst, 'reload schema';
