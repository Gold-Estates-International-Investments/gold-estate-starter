-- 100: e-mail signatures (Bruno, 14 Dec 2026). PMS → E-mailhandtekeningen
-- (/pms-admin/email-signatures): every team member fills in their own job title and phone
-- number, sees the signature and copies it into Gmail or Apple Mail. Admins see and edit
-- everyone. A row belongs to the logged-in user whose e-mail starts with its `local_part`
-- (pieter@gold-estates.be and pieter@gold-estates.com are both "pieter").
-- Phone numbers are entered in the PMS, never in this file. Safe to run more than once.

create table if not exists public.email_signatures (
  id uuid primary key default gen_random_uuid(),
  local_part text not null unique check (local_part ~ '^[a-z0-9._-]+$'),
  full_name text not null,
  job_title text,
  phone text,
  board text not null default 'spain-dubai' check (board in ('spain-dubai', 'world')),
  sort int not null default 100,
  active boolean not null default true,
  updated_at timestamptz not null default now(),
  updated_by uuid references auth.users (id) on delete set null
);

-- The part of the logged-in user's e-mail before "@", only for our own domains.
create or replace function private.own_mail_local_part()
returns text
language sql
stable
security definer
set search_path = public
as $$
  select case
    when split_part(lower(u.email), '@', 2) in ('gold-estates.be', 'gold-estates.com')
      then split_part(lower(u.email), '@', 1)
  end
  from auth.users u
  where u.id = auth.uid()
$$;
revoke all on function private.own_mail_local_part() from public, anon;
grant execute on function private.own_mail_local_part() to authenticated;

-- Non-admins may only change their own job title and phone number. Without a logged-in user
-- (this file, server jobs) nothing is restricted.
create or replace function public.email_signatures_guard()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if auth.uid() is not null and not private.has_role(auth.uid(), 'admin') then
    if tg_op = 'UPDATE' then
      new.local_part := old.local_part;
      new.full_name := old.full_name;
      new.board := old.board;
      new.sort := old.sort;
      new.active := old.active;
    else
      new.board := 'spain-dubai';
      new.sort := 100;
      new.active := true;
    end if;
  end if;
  new.job_title := nullif(btrim(coalesce(new.job_title, '')), '');
  new.phone := nullif(btrim(coalesce(new.phone, '')), '');
  new.updated_at := now();
  new.updated_by := auth.uid();
  return new;
end;
$$;
revoke all on function public.email_signatures_guard() from public, anon, authenticated;

drop trigger if exists email_signatures_guard on public.email_signatures;
create trigger email_signatures_guard
  before insert or update on public.email_signatures
  for each row execute function public.email_signatures_guard();

alter table public.email_signatures enable row level security;
revoke all on public.email_signatures from anon;
grant select, insert, update, delete on public.email_signatures to authenticated;
grant all on public.email_signatures to service_role;

drop policy if exists "Own or staff read signatures" on public.email_signatures;
create policy "Own or staff read signatures" on public.email_signatures
  for select to authenticated
  using (
    local_part = (select private.own_mail_local_part())
    or (select private.is_staff((select auth.uid())))
  );

drop policy if exists "Own signature insert" on public.email_signatures;
create policy "Own signature insert" on public.email_signatures
  for insert to authenticated
  with check (
    local_part = (select private.own_mail_local_part())
    or (select private.has_role((select auth.uid()), 'admin'))
  );

drop policy if exists "Own signature update" on public.email_signatures;
create policy "Own signature update" on public.email_signatures
  for update to authenticated
  using (
    local_part = (select private.own_mail_local_part())
    or (select private.has_role((select auth.uid()), 'admin'))
  )
  with check (
    local_part = (select private.own_mail_local_part())
    or (select private.has_role((select auth.uid()), 'admin'))
  );

drop policy if exists "Admins delete signatures" on public.email_signatures;
create policy "Admins delete signatures" on public.email_signatures
  for delete to authenticated
  using ((select private.has_role((select auth.uid()), 'admin')));

-- The 16 Workspace users. Job titles are proposals (not confirmed yet): everyone can change
-- their own. Bruno De Troch keeps his five-country board; the others get SPAIN · DUBAI.
-- Existing rows are left alone, so running this again never overwrites what people typed.
insert into public.email_signatures (local_part, full_name, job_title, board, sort) values
  ('bruno',    'Bruno De Troch',          'Founder',                      'world',        10),
  ('brunovdd', 'Bruno Van Den Driessche', 'Founder',                      'spain-dubai',  20),
  ('vanessa',  'Vanessa Aerens',          'Managing Director',            'spain-dubai',  30),
  ('nicolas',  'Nicolas Devriendt',       'Sales Manager Spain',          'spain-dubai',  40),
  ('pieter',   'Pieter Moyson',           'Sales Manager Dubai',          'spain-dubai',  50),
  ('brigitte', 'Brigitte Van Hoornick',   'Area Specialist Costa Blanca', 'spain-dubai',  60),
  ('sylvia',   'Sylvia Vandenberghe',     null,                           'spain-dubai',  70),
  ('melissa',  'Melissa Van Laethem',     null,                           'spain-dubai',  80),
  ('charlie',  'Charlie Visser',          null,                           'spain-dubai',  90),
  ('rosanna',  'Rosanna Can',             null,                           'spain-dubai', 100),
  ('ivan',     'Ivan Suys',               null,                           'spain-dubai', 110),
  ('jasper',   'Jasper Van de Sluis',     null,                           'spain-dubai', 120),
  ('mireille', 'Mireille Oude Lansink',   null,                           'spain-dubai', 130),
  ('peter',    'Peter Coene',             null,                           'spain-dubai', 140),
  ('thomas',   'Thomas Denoulet',         null,                           'spain-dubai', 150),
  ('tino',     'Tino Teirlinck',          null,                           'spain-dubai', 160)
on conflict (local_part) do nothing;
