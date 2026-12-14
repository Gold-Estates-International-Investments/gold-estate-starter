-- 102: rights per user (Bruno, 14 Dec 2026). PMS → Gebruikers → "Rechten".
--
-- Roles stay as they are (admin, employee, agent, or no role = only the own e-mail signature).
-- On top of a role an admin can give one person single extra rights, so a task can be handed
-- over without making someone a full admin. An admin has every right.
--
-- Rights (the list with labels lives in src/lib/pms/permissions.ts; a new right = one line
-- there, plus the checks where it is used):
--   costs       – see PMS → Kosten
--   planning    – see and run PMS → Planning
--   signatures  – edit everyone's e-mail signature (PMS → E-mail instellen → Team)
--   team_create – create new team members through Claude / XMS Messenger;
--                 options.goat_roles = the GOAT roles this person may give
--                 (employee, manager, admin; never super_admin)
--
-- Owners (pms_bootstrap_admins, today bruno@gold-estates.be) can never lose their access:
-- the database refuses to remove their admin role, to deactivate them or to delete them,
-- whoever tries (also server jobs). Safe to run more than once.

create table if not exists public.user_permissions (
  user_id uuid not null references auth.users (id) on delete cascade,
  permission text not null check (permission ~ '^[a-z_]+$'),
  options jsonb not null default '{}'::jsonb,
  granted_at timestamptz not null default now(),
  granted_by uuid references auth.users (id) on delete set null,
  primary key (user_id, permission)
);

-- team_create: only known GOAT roles, never super_admin.
alter table public.user_permissions drop constraint if exists user_permissions_goat_roles;
alter table public.user_permissions add constraint user_permissions_goat_roles check (
  permission <> 'team_create'
  or (
    jsonb_typeof(coalesce(options -> 'goat_roles', '[]'::jsonb)) = 'array'
    and not (coalesce(options -> 'goat_roles', '[]'::jsonb) ?| array['super_admin'])
    and coalesce(options -> 'goat_roles', '[]'::jsonb) <@ '["employee","manager","admin"]'::jsonb
  )
);

-- Owner = e-mail on the bootstrap list.
create or replace function private.is_owner(_user_id uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1
    from auth.users u
    join public.pms_bootstrap_admins b on lower(b.email) = lower(u.email)
    where u.id = _user_id
  )
$$;
revoke all on function private.is_owner(uuid) from public, anon;
grant execute on function private.is_owner(uuid) to authenticated, service_role;

-- Active admin, or an active user with this right.
create or replace function private.has_permission(_user_id uuid, _permission text)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1 from public.profiles p
    where p.id = _user_id and p.active
      and (
        exists (select 1 from public.user_roles r where r.user_id = p.id and r.role = 'admin')
        or exists (
          select 1 from public.user_permissions up
          where up.user_id = p.id and up.permission = _permission
        )
      )
  )
$$;
revoke all on function private.has_permission(uuid, text) from public, anon;
grant execute on function private.has_permission(uuid, text) to authenticated, service_role;

create or replace function public.user_permissions_stamp()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  new.granted_at := now();
  new.granted_by := auth.uid();
  return new;
end;
$$;
revoke all on function public.user_permissions_stamp() from public, anon, authenticated;

drop trigger if exists user_permissions_stamp on public.user_permissions;
create trigger user_permissions_stamp
  before insert or update on public.user_permissions
  for each row execute function public.user_permissions_stamp();

alter table public.user_permissions enable row level security;
revoke all on public.user_permissions from anon;
grant select, insert, update, delete on public.user_permissions to authenticated;
grant all on public.user_permissions to service_role;

drop policy if exists "Own or staff read permissions" on public.user_permissions;
create policy "Own or staff read permissions" on public.user_permissions
  for select to authenticated
  using (
    user_id = (select auth.uid())
    or (select private.is_staff((select auth.uid())))
  );

drop policy if exists "Admins manage permissions" on public.user_permissions;
create policy "Admins manage permissions" on public.user_permissions
  for all to authenticated
  using ((select private.has_role((select auth.uid()), 'admin')))
  with check ((select private.has_role((select auth.uid()), 'admin')));

-- ---------------------------------------------------------------------
-- Owners never lose access
-- ---------------------------------------------------------------------
create or replace function public.protect_owner_role()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if old.role = 'admin' and private.is_owner(old.user_id)
     and (tg_op = 'DELETE' or new.role <> 'admin' or new.user_id <> old.user_id) then
    raise exception 'De eigenaar blijft altijd beheerder.';
  end if;
  return case when tg_op = 'DELETE' then old else new end;
end;
$$;
revoke all on function public.protect_owner_role() from public, anon, authenticated;

drop trigger if exists protect_owner_role on public.user_roles;
create trigger protect_owner_role
  before update or delete on public.user_roles
  for each row execute function public.protect_owner_role();

create or replace function public.protect_owner_profile()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if private.is_owner(old.id) then
    if tg_op = 'DELETE' then
      raise exception 'Het account van de eigenaar kan niet verwijderd worden.';
    end if;
    new.active := true;
  end if;
  return case when tg_op = 'DELETE' then old else new end;
end;
$$;
revoke all on function public.protect_owner_profile() from public, anon, authenticated;

drop trigger if exists protect_owner_profile on public.profiles;
create trigger protect_owner_profile
  before update or delete on public.profiles
  for each row execute function public.protect_owner_profile();

-- Deleting an owner's login (Cloud → Users or the PMS) is refused too.
create or replace function public.protect_owner_user()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if exists (select 1 from public.pms_bootstrap_admins b where lower(b.email) = lower(old.email)) then
    raise exception 'Het account van de eigenaar kan niet verwijderd worden.';
  end if;
  return old;
end;
$$;
revoke all on function public.protect_owner_user() from public, anon, authenticated;

drop trigger if exists protect_owner_user on auth.users;
create trigger protect_owner_user
  before delete on auth.users
  for each row execute function public.protect_owner_user();

-- Only admins may change the owner list (already so since 001), and the last owner cannot be
-- taken off it.
create or replace function public.protect_last_owner()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if (select count(*) from public.pms_bootstrap_admins) <= 1 then
    raise exception 'Er moet altijd minstens één eigenaar zijn.';
  end if;
  return old;
end;
$$;
revoke all on function public.protect_last_owner() from public, anon, authenticated;

drop trigger if exists protect_last_owner on public.pms_bootstrap_admins;
create trigger protect_last_owner
  before delete on public.pms_bootstrap_admins
  for each row execute function public.protect_last_owner();

-- Make sure every owner is an active admin today.
insert into public.user_roles (user_id, role)
select u.id, 'admin'::public.app_role
from auth.users u
join public.pms_bootstrap_admins b on lower(b.email) = lower(u.email)
on conflict (user_id, role) do nothing;
update public.profiles p set active = true
where not p.active and private.is_owner(p.id);

-- ---------------------------------------------------------------------
-- E-mail signatures: the "signatures" right may edit everyone's (like an admin)
-- ---------------------------------------------------------------------
create or replace function public.email_signatures_guard()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if auth.uid() is not null and not private.has_permission(auth.uid(), 'signatures') then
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

drop policy if exists "Own or staff read signatures" on public.email_signatures;
create policy "Own or staff read signatures" on public.email_signatures
  for select to authenticated
  using (
    local_part = (select private.own_mail_local_part())
    or (select private.is_staff((select auth.uid())))
    or (select private.has_permission((select auth.uid()), 'signatures'))
  );

drop policy if exists "Own signature insert" on public.email_signatures;
create policy "Own signature insert" on public.email_signatures
  for insert to authenticated
  with check (
    local_part = (select private.own_mail_local_part())
    or (select private.has_permission((select auth.uid()), 'signatures'))
  );

drop policy if exists "Own signature update" on public.email_signatures;
create policy "Own signature update" on public.email_signatures
  for update to authenticated
  using (
    local_part = (select private.own_mail_local_part())
    or (select private.has_permission((select auth.uid()), 'signatures'))
  )
  with check (
    local_part = (select private.own_mail_local_part())
    or (select private.has_permission((select auth.uid()), 'signatures'))
  );

-- ---------------------------------------------------------------------
-- Start list "Teamleden aanmaken" (Bruno, 14 Dec): Nicolas and Thijmen, all GOAT roles except
-- super_admin. Only for people who already have a PMS login; others are added in
-- PMS → Gebruikers once they have one. Existing rights are left alone.
-- ---------------------------------------------------------------------
insert into public.user_permissions (user_id, permission, options)
select u.id, 'team_create', '{"goat_roles":["employee","manager","admin"]}'::jsonb
from auth.users u
where lower(u.email) in (
  'nicolas@gold-estates.be', 'nicolas@gold-estates.com', 'thijmen@goatmarketing.nl'
)
on conflict (user_id, permission) do nothing;
