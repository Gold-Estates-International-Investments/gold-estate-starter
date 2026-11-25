-- 050: Acumbamail as a second sending service (weekly property mails via SMTP).
-- mail_log.provider: which service sent the mail (resend | acumbamail); provider_id: its id.
-- Status "queued": prepared by the site, being delivered by the GitHub Action over SMTP.
-- mail_subscribers.acumba_state: what the Acumbamail list "Woningmails" knows (active | unsub).

alter table public.mail_log add column if not exists provider text not null default 'resend';
alter table public.mail_log add column if not exists provider_id text;
create index if not exists mail_log_provider_sent_idx on public.mail_log (provider, sent_at desc);
create index if not exists mail_log_to_email_idx on public.mail_log (to_email, sent_at desc);

alter table public.mail_log drop constraint if exists mail_log_status_check;
alter table public.mail_log add constraint mail_log_status_check
  check (status in ('queued', 'sent', 'delivered', 'delivery_delayed', 'bounced', 'complained',
                    'opened', 'clicked', 'replied', 'failed'));

alter table public.mail_subscribers add column if not exists acumba_state text;

-- Country of the subscriber (from the form), synced to the Acumbamail list with the language.
alter table public.mail_subscribers add column if not exists country text;

-- Mails received on contact.gold-estates.com through Resend inbound (e.g. Acumbamail's
-- "verify this sender address" mail), shown in PMS → E-mail with their links.
create table if not exists public.mail_inbound (
  id bigint generated always as identity primary key,
  resend_id text unique,
  from_email text,
  to_email text,
  subject text,
  text text,
  links text[] not null default '{}',
  received_at timestamptz not null default now()
);
create index if not exists mail_inbound_received_idx on public.mail_inbound (received_at desc);
alter table public.mail_inbound enable row level security;
revoke all on public.mail_inbound from anon;
grant select on public.mail_inbound to authenticated;
drop policy if exists "Staff read inbound mail" on public.mail_inbound;
create policy "Staff read inbound mail" on public.mail_inbound
  for select to authenticated using ((select private.is_staff((select auth.uid()))));
