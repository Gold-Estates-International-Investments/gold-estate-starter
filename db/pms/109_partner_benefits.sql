-- 109: partner results per month and partner discounts (Bruno, 26 Dec 2026). Goal: a link for
-- every 10 to 20 mails, about 5 new links a month. Discounts partners give our clients are kept
-- per partner, so the Goldcard can be extended with them. Needs 108. Safe to run more than once.

alter table public.link_prospects
  add column if not exists link_found_at timestamptz; -- first time our link was seen on their site

create or replace function public.link_prospects_link_found() returns trigger
language plpgsql set search_path = public as $$
begin
  if new.link_ok and new.link_found_at is null then
    new.link_found_at := now();
  end if;
  return new;
end $$;
drop trigger if exists link_prospects_link_found on public.link_prospects;
create trigger link_prospects_link_found before insert or update on public.link_prospects
  for each row execute function public.link_prospects_link_found();

create table if not exists public.partner_benefits (
  id bigint generated always as identity primary key,
  prospect_id bigint not null references public.link_prospects (id) on delete cascade,
  benefit text not null check (length(benefit) between 2 and 200),   -- "15% korting op het geldende tarief"
  conditions text check (length(conditions) <= 500),                 -- "alleen bij rechtstreeks boeken"
  how text check (length(how) <= 500),                               -- how the client gets it
  confirmed_by text check (length(confirmed_by) <= 120),             -- the person at the partner
  confirmed_at date,
  valid_until date,
  promo_ok boolean not null default false,                           -- the partner agreed that we promote it
  on_goldcard boolean not null default false check (not on_goldcard or promo_ok),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists partner_benefits_prospect_idx on public.partner_benefits (prospect_id);

alter table public.partner_benefits enable row level security;
revoke all on public.partner_benefits from anon;
grant select, insert, update, delete on public.partner_benefits to authenticated;
grant all on public.partner_benefits to service_role;
drop policy if exists "Staff read partner benefits" on public.partner_benefits;
create policy "Staff read partner benefits" on public.partner_benefits
  for select to authenticated using ((select private.is_staff((select auth.uid()))));
drop policy if exists "Editors write partner benefits" on public.partner_benefits;
create policy "Editors write partner benefits" on public.partner_benefits
  for all to authenticated
  using ((select private.is_editor((select auth.uid()))))
  with check ((select private.is_editor((select auth.uid()))));
