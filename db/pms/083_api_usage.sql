-- 083: what the automatic tasks cost (PMS → Kosten). Every script that uses Claude saves, at
-- the end of a run, its tokens per model and the list price in dollars (scripts/pms-import/
-- usage.mjs, import action usage_save). api_usage_daily() sums per day and task.
-- Staff read; the server writes. Safe to run more than once.

create table if not exists public.api_usage (
  id bigint generated always as identity primary key,
  at timestamptz not null default now(),
  task text not null,
  model text not null,
  calls int not null default 0,
  input_tokens bigint not null default 0,
  output_tokens bigint not null default 0,
  cache_read_tokens bigint not null default 0,
  web_searches int not null default 0,
  cost_usd numeric(12, 4) not null default 0,
  run_id text
);
create index if not exists api_usage_at_idx on public.api_usage (at desc);

alter table public.api_usage enable row level security;
revoke all on public.api_usage from anon;
grant select on public.api_usage to authenticated;
drop policy if exists api_usage_staff on public.api_usage;
create policy api_usage_staff on public.api_usage
  for select to authenticated using ((select private.is_staff((select auth.uid()))));

create or replace function public.api_usage_daily(_days int default 31)
returns table (day date, task text, model text, calls bigint, input_tokens bigint,
               output_tokens bigint, web_searches bigint, cost_usd numeric)
language sql stable security definer set search_path = public as $$
  select (u.at at time zone 'Europe/Brussels')::date, u.task, u.model, sum(u.calls)::bigint,
         sum(u.input_tokens)::bigint, sum(u.output_tokens)::bigint, sum(u.web_searches)::bigint,
         sum(u.cost_usd)
  from public.api_usage u
  where u.at >= now() - make_interval(days => least(greatest(_days, 1), 400))
    and (auth.role() = 'service_role' or private.is_staff(auth.uid()))
  group by 1, 2, 3
  order by 1 desc, 8 desc
$$;
revoke all on function public.api_usage_daily(int) from public, anon;
grant execute on function public.api_usage_daily(int) to authenticated, service_role;

notify pgrst, 'reload schema';
