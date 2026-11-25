-- 046: E-mail from the website (Resend): a log of every mail and the weekly property mails.
--
-- mail_subscribers  people who ticked "send me new homes every week" (own consent, separate from
--                   the contact consent). No fixed weekday: next_send_at is set 6–8 days (random)
--                   after each mail, so the day moves through the week and the daily limit is
--                   never exceeded (whoever does not fit today goes first tomorrow).
--                   profile = what they looked at / searched for.
--                   unsubscribed_at set by the one-click unsubscribe link, a hard bounce or a spam
--                   complaint: they never get a weekly mail again.
-- mail_log          every mail the site sends (favourites list, weekly mail, …) with its status
--                   from Resend: sent, delivered, delivery_delayed, bounced, complained (marked as
--                   spam), opened, clicked, failed. Shown in PMS → E-mail.
-- mail_sent_properties  which homes a subscriber already received (never twice).
-- Read by staff only; written by the server (service role).
-- Safe to run more than once.

create table if not exists public.mail_subscribers (
  id bigint generated always as identity primary key,
  email text not null unique,
  first_name text,
  last_name text,
  locale text not null default 'nl-be',
  token uuid not null default gen_random_uuid() unique,
  next_send_at timestamptz not null default (now() + interval '1 day'),
  profile jsonb not null default '{}'::jsonb,
  consent_at timestamptz not null default now(),
  consent_source text,
  unsubscribed_at timestamptz,
  unsubscribe_reason text,
  last_sent_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists mail_subscribers_due_idx
  on public.mail_subscribers (next_send_at) where unsubscribed_at is null;

create table if not exists public.mail_log (
  id bigint generated always as identity primary key,
  kind text not null,
  subscriber_id bigint references public.mail_subscribers (id) on delete set null,
  to_email text not null,
  subject text,
  resend_id text unique,
  status text not null default 'sent'
    check (status in ('sent', 'delivered', 'delivery_delayed', 'bounced', 'complained', 'opened', 'clicked', 'failed')),
  error text,
  property_refs text[] not null default '{}',
  events jsonb not null default '[]'::jsonb,
  sent_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists mail_log_sent_idx on public.mail_log (sent_at desc);
create index if not exists mail_log_subscriber_idx on public.mail_log (subscriber_id);

create table if not exists public.mail_sent_properties (
  subscriber_id bigint not null references public.mail_subscribers (id) on delete cascade,
  reference text not null,
  sent_at timestamptz not null default now(),
  primary key (subscriber_id, reference)
);

alter table public.mail_subscribers enable row level security;
alter table public.mail_log enable row level security;
alter table public.mail_sent_properties enable row level security;
revoke all on public.mail_subscribers, public.mail_log, public.mail_sent_properties from anon;
grant select on public.mail_subscribers, public.mail_log, public.mail_sent_properties to authenticated;
grant update (unsubscribed_at, unsubscribe_reason) on public.mail_subscribers to authenticated;

drop policy if exists "Staff read subscribers" on public.mail_subscribers;
create policy "Staff read subscribers" on public.mail_subscribers
  for select to authenticated using ((select private.is_staff((select auth.uid()))));
drop policy if exists "Editors update subscribers" on public.mail_subscribers;
create policy "Editors update subscribers" on public.mail_subscribers
  for update to authenticated
  using ((select private.is_editor((select auth.uid()))))
  with check ((select private.is_editor((select auth.uid()))));
drop policy if exists "Staff read mail log" on public.mail_log;
create policy "Staff read mail log" on public.mail_log
  for select to authenticated using ((select private.is_staff((select auth.uid()))));
drop policy if exists "Staff read sent properties" on public.mail_sent_properties;
create policy "Staff read sent properties" on public.mail_sent_properties
  for select to authenticated using ((select private.is_staff((select auth.uid()))));

-- Links in the weekly mail carry this id (not the unsubscribe token): when the visitor comes
-- back to the site, what they look at updates their profile (/api/mail/track).
alter table public.mail_subscribers
  add column if not exists visitor_id uuid not null default gen_random_uuid();
create unique index if not exists mail_subscribers_visitor_idx
  on public.mail_subscribers (visitor_id);

-- Preferences page (/api/mail/preferences): channels and what the visitor says they look for.
-- Combined with their browsing behaviour (profile) when the weekly homes are picked.
alter table public.mail_subscribers add column if not exists prefs jsonb not null default '{}'::jsonb;
alter table public.mail_subscribers add column if not exists whatsapp boolean not null default false;
alter table public.mail_subscribers add column if not exists phone text;
-- Unsubscribed people who send a new form get one "welcome back, choose what you receive" mail.
alter table public.mail_subscribers add column if not exists welcome_sent_at timestamptz;

-- Replies (Resend inbound, email.received) are logged as status "replied".
alter table public.mail_log drop constraint if exists mail_log_status_check;
alter table public.mail_log add constraint mail_log_status_check
  check (status in ('sent', 'delivered', 'delivery_delayed', 'bounced', 'complained', 'opened', 'clicked', 'replied', 'failed'));

-- Favourites saved on the site, so they come back on any device through a mail link
-- (no login needed: the link in the mail is the key).
alter table public.mail_subscribers add column if not exists favorites jsonb not null default '[]'::jsonb;
