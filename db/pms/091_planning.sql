-- 091: PMS → Planning (docs/planning.md). The nightly tasks are started on the minute by
-- cron-job.org (free plan: 100 API calls per day), which calls GitHub's workflow_dispatch.
-- planning_state keeps what the PMS fetched from cron-job.org and GitHub (so the screen does
-- not spend API calls on every visit) and planning_api_calls counts the cron-job.org calls per
-- day, so the PMS stops well before the daily limit. Server only (service role); no personal
-- data. Safe to run more than once.

create table if not exists public.planning_state (
  key text primary key,
  data jsonb not null,
  updated_at timestamptz not null default now()
);
alter table public.planning_state enable row level security;
revoke all on public.planning_state from anon, authenticated;

create table if not exists public.planning_api_calls (
  day date primary key,
  calls int not null default 0
);
alter table public.planning_api_calls enable row level security;
revoke all on public.planning_api_calls from anon, authenticated;

-- Counts one cron-job.org API call for today (UTC). Returns the new count, or -1 (and counts
-- nothing) when today's count already reached _max.
create or replace function public.planning_count_call(_max int)
returns int
language plpgsql
security definer
set search_path = public
as $$
declare
  n int;
begin
  insert into public.planning_api_calls as c (day, calls)
  values ((now() at time zone 'utc')::date, 1)
  on conflict (day) do update set calls = c.calls + 1
    where c.calls < _max
  returning c.calls into n;
  return coalesce(n, -1);
end;
$$;
revoke all on function public.planning_count_call(int) from public, anon, authenticated;
grant execute on function public.planning_count_call(int) to service_role;
