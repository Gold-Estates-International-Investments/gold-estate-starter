-- 054: Departure airports (homepage departure board) and the airport of a lead.
--
-- flight_routes          per departure airport × destination (AGP, ALC, RMU, LEI, TFS, DXB):
--                        direct or with a connection, block time in minutes. Managed in
--                        PMS → Instellingen; kept up to date by the GitHub Action
--                        "Vluchten bijwerken" (source 'api'). Values changed by hand
--                        (manual = true) are never overwritten; when the flight data says
--                        something else it is noted in api_direct / api_minutes (flagged).
--                        uncertain = an estimate that still has to be confirmed.
-- flight_route_changes   what changed, when, old → new (PMS → Instellingen).
-- leads.airport          the departure airport shown to (or chosen by) the visitor;
--                        leads.airport_chosen = chosen by the visitor themselves.
-- lead_airports()        leads per departure airport and country (SEO & Content dashboard).

create table if not exists public.flight_routes (
  origin text not null,
  dest text not null check (dest in ('AGP', 'ALC', 'RMU', 'LEI', 'TFS', 'DXB')),
  direct boolean not null default false,
  minutes int check (minutes is null or minutes between 30 and 900),
  uncertain boolean not null default true,
  manual boolean not null default false,
  source text not null default 'seed' check (source in ('seed', 'api', 'manual')),
  api_direct boolean,
  api_minutes int,
  api_checked_at timestamptz,
  updated_at timestamptz not null default now(),
  primary key (origin, dest)
);

create table if not exists public.flight_route_changes (
  id bigint generated always as identity primary key,
  origin text not null,
  dest text not null,
  field text not null,
  old_value text,
  new_value text,
  source text not null,
  note text,
  changed_at timestamptz not null default now()
);
create index if not exists flight_route_changes_at_idx on public.flight_route_changes (changed_at desc);

alter table public.flight_routes enable row level security;
alter table public.flight_route_changes enable row level security;
revoke all on public.flight_routes, public.flight_route_changes from anon;
grant select on public.flight_routes to anon, authenticated;
grant update (direct, minutes, uncertain, manual, source, updated_at) on public.flight_routes to authenticated;
grant select, insert on public.flight_route_changes to authenticated;

drop policy if exists "Anyone reads flight routes" on public.flight_routes;
create policy "Anyone reads flight routes" on public.flight_routes
  for select to anon, authenticated using (true);
drop policy if exists "Editors change flight routes" on public.flight_routes;
create policy "Editors change flight routes" on public.flight_routes
  for update to authenticated
  using ((select private.is_editor((select auth.uid()))))
  with check ((select private.is_editor((select auth.uid()))));
drop policy if exists "Staff read flight changes" on public.flight_route_changes;
create policy "Staff read flight changes" on public.flight_route_changes
  for select to authenticated using ((select private.is_staff((select auth.uid()))));
drop policy if exists "Editors log flight changes" on public.flight_route_changes;
create policy "Editors log flight changes" on public.flight_route_changes
  for insert to authenticated
  with check ((select private.is_editor((select auth.uid()))));

-- Starting values: realistic, rounded block times estimated from the distance; routes not
-- confirmed (seasonal, unsure) are marked uncertain. The monthly update replaces them.
insert into public.flight_routes (origin, dest, direct, minutes, uncertain) values
  ('BRU', 'AGP', true, 165, false),
  ('BRU', 'ALC', true, 145, false),
  ('BRU', 'RMU', true, 150, true),
  ('BRU', 'LEI', false, null, false),
  ('BRU', 'TFS', true, 275, false),
  ('BRU', 'DXB', true, 435, false),
  ('CRL', 'AGP', true, 165, false),
  ('CRL', 'ALC', true, 140, false),
  ('CRL', 'RMU', true, 145, true),
  ('CRL', 'LEI', false, null, false),
  ('CRL', 'TFS', true, 270, false),
  ('CRL', 'DXB', false, null, false),
  ('ANR', 'AGP', true, 170, true),
  ('ANR', 'ALC', true, 150, true),
  ('ANR', 'RMU', false, null, false),
  ('ANR', 'LEI', false, null, false),
  ('ANR', 'TFS', false, null, true),
  ('ANR', 'DXB', false, null, false),
  ('LGG', 'AGP', true, 170, true),
  ('LGG', 'ALC', true, 145, true),
  ('LGG', 'RMU', false, null, false),
  ('LGG', 'LEI', false, null, false),
  ('LGG', 'TFS', true, 275, true),
  ('LGG', 'DXB', false, null, false),
  ('OST', 'AGP', true, 165, true),
  ('OST', 'ALC', true, 145, true),
  ('OST', 'RMU', false, null, false),
  ('OST', 'LEI', false, null, false),
  ('OST', 'TFS', true, 270, true),
  ('OST', 'DXB', false, null, false),
  ('AMS', 'AGP', true, 180, false),
  ('AMS', 'ALC', true, 155, false),
  ('AMS', 'RMU', false, null, true),
  ('AMS', 'LEI', false, null, false),
  ('AMS', 'TFS', true, 285, false),
  ('AMS', 'DXB', true, 440, false),
  ('EIN', 'AGP', true, 175, false),
  ('EIN', 'ALC', true, 150, false),
  ('EIN', 'RMU', true, 155, true),
  ('EIN', 'LEI', false, null, false),
  ('EIN', 'TFS', true, 280, true),
  ('EIN', 'DXB', false, null, false),
  ('RTM', 'AGP', true, 175, false),
  ('RTM', 'ALC', true, 155, false),
  ('RTM', 'RMU', false, null, true),
  ('RTM', 'LEI', false, null, false),
  ('RTM', 'TFS', true, 280, true),
  ('RTM', 'DXB', false, null, false),
  ('MST', 'AGP', false, null, true),
  ('MST', 'ALC', true, 150, true),
  ('MST', 'RMU', false, null, false),
  ('MST', 'LEI', false, null, false),
  ('MST', 'TFS', false, null, true),
  ('MST', 'DXB', false, null, false),
  ('GRQ', 'AGP', false, null, true),
  ('GRQ', 'ALC', false, null, true),
  ('GRQ', 'RMU', false, null, false),
  ('GRQ', 'LEI', false, null, false),
  ('GRQ', 'TFS', false, null, true),
  ('GRQ', 'DXB', false, null, false),
  ('CDG', 'AGP', true, 145, false),
  ('CDG', 'ALC', true, 125, false),
  ('CDG', 'RMU', false, null, false),
  ('CDG', 'LEI', false, null, false),
  ('CDG', 'TFS', false, null, true),
  ('CDG', 'DXB', true, 445, false),
  ('ORY', 'AGP', true, 145, false),
  ('ORY', 'ALC', true, 125, false),
  ('ORY', 'RMU', false, null, true),
  ('ORY', 'LEI', false, null, false),
  ('ORY', 'TFS', true, 250, true),
  ('ORY', 'DXB', false, null, false),
  ('LYS', 'AGP', true, 130, true),
  ('LYS', 'ALC', true, 105, true),
  ('LYS', 'RMU', false, null, false),
  ('LYS', 'LEI', false, null, false),
  ('LYS', 'TFS', false, null, true),
  ('LYS', 'DXB', true, 425, true),
  ('NCE', 'AGP', true, 130, true),
  ('NCE', 'ALC', false, null, true),
  ('NCE', 'RMU', false, null, false),
  ('NCE', 'LEI', false, null, false),
  ('NCE', 'TFS', false, null, true),
  ('NCE', 'DXB', true, 410, false),
  ('MRS', 'AGP', true, 120, true),
  ('MRS', 'ALC', false, null, true),
  ('MRS', 'RMU', false, null, false),
  ('MRS', 'LEI', false, null, false),
  ('MRS', 'TFS', false, null, true),
  ('MRS', 'DXB', false, null, true),
  ('LIL', 'AGP', true, 160, true),
  ('LIL', 'ALC', true, 140, true),
  ('LIL', 'RMU', false, null, false),
  ('LIL', 'LEI', false, null, false),
  ('LIL', 'TFS', false, null, true),
  ('LIL', 'DXB', false, null, false),
  ('FRA', 'AGP', true, 175, false),
  ('FRA', 'ALC', true, 150, false),
  ('FRA', 'RMU', false, null, true),
  ('FRA', 'LEI', false, null, false),
  ('FRA', 'TFS', true, 285, false),
  ('FRA', 'DXB', true, 415, false),
  ('DUS', 'AGP', true, 175, false),
  ('DUS', 'ALC', true, 155, false),
  ('DUS', 'RMU', false, null, true),
  ('DUS', 'LEI', false, null, false),
  ('DUS', 'TFS', true, 285, false),
  ('DUS', 'DXB', true, 425, false),
  ('MUC', 'AGP', true, 175, false),
  ('MUC', 'ALC', true, 150, false),
  ('MUC', 'RMU', false, null, false),
  ('MUC', 'LEI', false, null, false),
  ('MUC', 'TFS', true, 290, false),
  ('MUC', 'DXB', true, 390, false),
  ('CGN', 'AGP', true, 175, false),
  ('CGN', 'ALC', true, 150, false),
  ('CGN', 'RMU', false, null, true),
  ('CGN', 'LEI', false, null, false),
  ('CGN', 'TFS', true, 285, false),
  ('CGN', 'DXB', false, null, true),
  ('BER', 'AGP', true, 205, false),
  ('BER', 'ALC', true, 180, false),
  ('BER', 'RMU', false, null, false),
  ('BER', 'LEI', false, null, false),
  ('BER', 'TFS', true, 320, true),
  ('BER', 'DXB', false, null, true),
  ('HAM', 'AGP', true, 205, false),
  ('HAM', 'ALC', true, 180, false),
  ('HAM', 'RMU', false, null, false),
  ('HAM', 'LEI', false, null, false),
  ('HAM', 'TFS', true, 310, false),
  ('HAM', 'DXB', true, 415, false),
  ('WAW', 'AGP', true, 240, true),
  ('WAW', 'ALC', true, 210, true),
  ('WAW', 'RMU', false, null, false),
  ('WAW', 'LEI', false, null, false),
  ('WAW', 'TFS', true, 355, true),
  ('WAW', 'DXB', true, 360, false),
  ('KRK', 'AGP', true, 225, true),
  ('KRK', 'ALC', true, 195, true),
  ('KRK', 'RMU', false, null, false),
  ('KRK', 'LEI', false, null, false),
  ('KRK', 'TFS', true, 340, true),
  ('KRK', 'DXB', true, 355, true),
  ('KTW', 'AGP', true, 220, true),
  ('KTW', 'ALC', true, 190, true),
  ('KTW', 'RMU', false, null, false),
  ('KTW', 'LEI', false, null, false),
  ('KTW', 'TFS', true, 340, true),
  ('KTW', 'DXB', true, 360, true),
  ('GDN', 'AGP', true, 240, true),
  ('GDN', 'ALC', true, 210, true),
  ('GDN', 'RMU', false, null, false),
  ('GDN', 'LEI', false, null, false),
  ('GDN', 'TFS', false, null, true),
  ('GDN', 'DXB', false, null, false),
  ('WRO', 'AGP', true, 215, true),
  ('WRO', 'ALC', true, 185, true),
  ('WRO', 'RMU', false, null, false),
  ('WRO', 'LEI', false, null, false),
  ('WRO', 'TFS', false, null, true),
  ('WRO', 'DXB', false, null, false),
  ('LHR', 'AGP', true, 160, false),
  ('LHR', 'ALC', false, null, true),
  ('LHR', 'RMU', false, null, false),
  ('LHR', 'LEI', false, null, false),
  ('LHR', 'TFS', false, null, false),
  ('LHR', 'DXB', true, 465, false),
  ('LGW', 'AGP', true, 160, false),
  ('LGW', 'ALC', true, 145, false),
  ('LGW', 'RMU', true, 145, true),
  ('LGW', 'LEI', true, 155, true),
  ('LGW', 'TFS', true, 260, false),
  ('LGW', 'DXB', true, 465, false),
  ('STN', 'AGP', true, 165, false),
  ('STN', 'ALC', true, 150, false),
  ('STN', 'RMU', true, 155, false),
  ('STN', 'LEI', true, 165, true),
  ('STN', 'TFS', true, 265, false),
  ('STN', 'DXB', false, null, false),
  ('MAN', 'AGP', true, 175, false),
  ('MAN', 'ALC', true, 165, false),
  ('MAN', 'RMU', true, 165, false),
  ('MAN', 'LEI', true, 175, true),
  ('MAN', 'TFS', true, 270, false),
  ('MAN', 'DXB', true, 475, false),
  ('BHX', 'AGP', true, 170, false),
  ('BHX', 'ALC', true, 155, false),
  ('BHX', 'RMU', true, 160, true),
  ('BHX', 'LEI', false, null, false),
  ('BHX', 'TFS', true, 265, false),
  ('BHX', 'DXB', true, 475, false),
  ('BRS', 'AGP', true, 160, false),
  ('BRS', 'ALC', true, 145, false),
  ('BRS', 'RMU', true, 150, true),
  ('BRS', 'LEI', false, null, false),
  ('BRS', 'TFS', true, 255, false),
  ('BRS', 'DXB', false, null, false),
  ('EDI', 'AGP', true, 200, false),
  ('EDI', 'ALC', true, 185, false),
  ('EDI', 'RMU', true, 190, true),
  ('EDI', 'LEI', false, null, false),
  ('EDI', 'TFS', true, 290, false),
  ('EDI', 'DXB', true, 485, false),
  ('MAD', 'AGP', true, 65, false),
  ('MAD', 'ALC', true, 60, false),
  ('MAD', 'RMU', false, null, true),
  ('MAD', 'LEI', true, 65, false),
  ('MAD', 'TFS', true, 175, false),
  ('MAD', 'DXB', true, 475, false),
  ('BCN', 'AGP', true, 90, false),
  ('BCN', 'ALC', true, 60, true),
  ('BCN', 'RMU', false, null, false),
  ('BCN', 'LEI', true, 80, true),
  ('BCN', 'TFS', true, 205, false),
  ('BCN', 'DXB', true, 440, false)
on conflict (origin, dest) do nothing;

alter table public.leads
  add column if not exists airport text,
  add column if not exists airport_chosen boolean;
create index if not exists leads_airport_idx on public.leads (airport, created_at desc);

create or replace function public.lead_airports(_from date, _to date)
returns table (airport text, country text, leads bigint, chosen bigint)
language sql stable security definer set search_path = public as $$
  select l.airport,
         upper(coalesce(substring(t.tag from '^country-(.+)$'), '?')) as country,
         count(*) as leads,
         count(*) filter (where l.airport_chosen) as chosen
  from public.leads l
  left join lateral (select tag from unnest(l.tags) tag where tag like 'country-%' limit 1) t on true
  where private.is_staff(auth.uid())
    and l.airport is not null
    and l.created_at >= _from and l.created_at < _to + 1
  group by 1, 2
  order by leads desc
$$;
revoke all on function public.lead_airports(date, date) from public, anon;
grant execute on function public.lead_airports(date, date) to authenticated;
