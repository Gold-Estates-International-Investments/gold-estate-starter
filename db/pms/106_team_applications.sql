-- 106: personal application links for new team members (Bruno, 17 Dec 2026).
-- Someone on the team_create list asks Claude for "nieuwe medewerker" (XMS Messenger tool
-- teamlid_uitnodigen). XMS asks the PMS for a link gold-estates.com/aanmelden/<token>, valid
-- 7 days. The candidate fills in the page; every field is saved as they type (draft), so
-- nothing is lost when they close the page. On submit the PMS makes a HighLevel contact (tag
-- teamlid-aanmelding) and mails the person who made the link. Nothing is created yet: someone
-- on the team_create list approves in Claude with a GOAT role and team, then XMS creates the
-- Workspace mailbox, GOAT user and PMS signature login (status 'aangemaakt').
--
-- Only the token's SHA-256 is stored, never the token itself. Only the server (service role)
-- reads or writes this table: RLS is on without policies. Safe to run more than once.

create table if not exists public.team_applications (
  id uuid primary key default gen_random_uuid(),
  token_hash text not null unique check (token_hash ~ '^[0-9a-f]{64}$'),
  -- open → ingediend → aangemaakt, or afgewezen / ingetrokken. Expiry is expires_at.
  status text not null default 'open'
    check (status in ('open', 'ingediend', 'aangemaakt', 'afgewezen', 'ingetrokken')),
  created_by text not null,
  -- First name typed by whoever made the link (only for the greeting and the overview).
  name_hint text,
  draft jsonb not null default '{}'::jsonb,
  data jsonb,
  consent_text text,
  consent_at timestamptz,
  ghl_contact_id text,
  work_email text,
  goat_role text,
  goat_team text,
  decided_by text,
  decided_at timestamptz,
  decision_note text,
  open_count int not null default 0,
  first_opened_at timestamptz,
  last_saved_at timestamptz,
  submitted_at timestamptz,
  notified_at timestamptz,
  created_at timestamptz not null default now(),
  expires_at timestamptz not null default now() + interval '7 days'
);

create index if not exists team_applications_status_idx
  on public.team_applications (status, created_at desc);

alter table public.team_applications enable row level security;
revoke all on public.team_applications from anon, authenticated;
grant all on public.team_applications to service_role;
