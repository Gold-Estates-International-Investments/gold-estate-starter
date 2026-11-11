-- =====================================================================
-- Gold Estates PMS — 018: leads safety net
--
-- Every enquiry from the website (contact, viewing request, favourites list) is stored here
-- first and only then sent to HighLevel. If HighLevel is down or refuses it, the visitor still
-- gets "thank you", the lead stays here with crm_status 'failed', and the nightly job sends
-- it again. So no lead is ever lost.
--
-- verified: true = Cloudflare Turnstile confirmed a person; false = no confirmation (ad
-- blocker, company network, Cloudflare down). Unverified leads are accepted too (no friction
-- for real people) but get an extra tag in HighLevel and a stricter limit per visitor.
--
-- Only the server (service role) writes; staff can read them in the PMS.
-- =====================================================================

create table if not exists public.leads (
  id bigint generated always as identity primary key,
  created_at timestamptz not null default now(),
  form text not null,
  name text not null,
  email text not null,
  phone text,
  interest text,
  message text,
  language text,
  verified boolean,
  crm_status text not null default 'pending' check (crm_status in ('pending', 'sent', 'failed')),
  crm_contact_id text,
  crm_error text,
  attempts int not null default 0,
  sent_at timestamptz
);

create index if not exists leads_retry_idx on public.leads (crm_status, created_at)
  where crm_status <> 'sent';
create index if not exists leads_recent_idx on public.leads (created_at desc);

alter table public.leads enable row level security;
revoke all on public.leads from anon;
grant select on public.leads to authenticated;

create policy "Staff read leads" on public.leads
  for select to authenticated using ((select private.is_staff((select auth.uid()))));
