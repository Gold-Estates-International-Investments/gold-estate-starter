-- 103: short invitation links (Bruno, 14 Dec 2026). The Team table on
-- /pms-admin/email-signatures hands out gold-estates.com/uitnodiging/<code> instead of the long
-- login link. Opening it makes a fresh one-time login link on the server and redirects there,
-- and records that the invitation was opened. A new code for the same person revokes the
-- older ones; a code is valid 7 days. Only the server (service role) reads or writes this
-- table: RLS is on without policies. Safe to run more than once.

create table if not exists public.team_invites (
  code text primary key check (code ~ '^[a-z0-9]{8,32}$'),
  local_part text not null check (local_part ~ '^[a-z0-9._-]+$'),
  created_by uuid references auth.users (id) on delete set null,
  created_at timestamptz not null default now(),
  expires_at timestamptz not null default now() + interval '7 days',
  revoked_at timestamptz,
  first_opened_at timestamptz,
  last_opened_at timestamptz,
  open_count int not null default 0
);

create index if not exists team_invites_local_part_idx
  on public.team_invites (local_part, created_at desc);

alter table public.team_invites enable row level security;
revoke all on public.team_invites from anon, authenticated;
grant all on public.team_invites to service_role;
