-- =====================================================================
-- Gold Estates PMS — 015: rate limit for website forms
--
-- Every accepted form submission (contact, viewing request) leaves one row: which form and a
-- salted hash of the visitor's IP address (never the address itself). The server refuses a
-- submission when the same visitor already sent too many recently, so a bot can never flood
-- the CRM. Only the server (service role) reads or writes this table; RLS without policies
-- keeps everyone else out. Rows older than 2 days are removed on every insert.
-- =====================================================================

create table if not exists public.form_submissions (
  id bigint generated always as identity primary key,
  form text not null,
  ip_hash text not null,
  created_at timestamptz not null default now()
);

create index if not exists form_submissions_ip_idx
  on public.form_submissions (ip_hash, created_at desc);

alter table public.form_submissions enable row level security;
revoke all on public.form_submissions from anon, authenticated;

create or replace function private.prune_form_submissions()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  delete from public.form_submissions where created_at < now() - interval '2 days';
  return null;
end
$$;

drop trigger if exists form_submissions_prune on public.form_submissions;
create trigger form_submissions_prune
  after insert on public.form_submissions
  for each statement execute function private.prune_form_submissions();
