-- 024: Blocked form submissions, for PMS → Aanvragen & beveiliging.
--
-- The website forms stop bots in layers (src/lib/bot-guard.server.ts). Until now a blocked
-- attempt left no trace; this table records which layer stopped it, so the PMS can show what
-- the protection does. No personal data: only the form, the layer and a one-way hash of the
-- visitor's IP (the same hash as the rate limit). Kept 180 days.
-- Safe to run more than once.

create table if not exists public.form_blocks (
  id bigint generated always as identity primary key,
  created_at timestamptz not null default now(),
  form text not null,
  layer text not null check (layer in ('honeypot', 'too_fast', 'links', 'rate')),
  ip_hash text
);

create index if not exists form_blocks_recent_idx on public.form_blocks (created_at desc);

alter table public.form_blocks enable row level security;
revoke all on public.form_blocks from anon;
revoke insert, update, delete on public.form_blocks from authenticated;
grant select on public.form_blocks to authenticated;

drop policy if exists "Staff read form blocks" on public.form_blocks;
create policy "Staff read form blocks" on public.form_blocks
  for select to authenticated using ((select private.is_staff((select auth.uid()))));

create or replace function private.prune_form_blocks()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  delete from public.form_blocks where created_at < now() - interval '180 days';
  return null;
end
$$;

drop trigger if exists form_blocks_prune on public.form_blocks;
create trigger form_blocks_prune
  after insert on public.form_blocks
  for each statement execute function private.prune_form_blocks();
