-- =====================================================================
-- Gold Estates PMS — 002: backfill existing users + security hardening
--
-- 1. Users created in Cloud before 001 was applied have no profile and no
--    role (the on_auth_user_created trigger only fires for new users).
--    Give them a profile, and make bootstrap admins admin.
-- 2. Resolve the Cloud linter warnings from 001:
--    * pin search_path on is_valid_locale / set_updated_at;
--    * stop exposing SECURITY DEFINER functions to everyone. Only the roles
--      whose RLS policies call them may execute them.
-- Safe to run more than once.
-- =====================================================================

-- 1. Backfill ----------------------------------------------------------
insert into public.profiles (id, email, full_name)
select u.id, coalesce(u.email, ''), coalesce(u.raw_user_meta_data ->> 'full_name', '')
from auth.users u
on conflict (id) do nothing;

insert into public.user_roles (user_id, role)
select u.id, 'admin'::public.app_role
from auth.users u
join public.pms_bootstrap_admins b on lower(b.email) = lower(u.email)
on conflict (user_id, role) do nothing;

-- 2. search_path -------------------------------------------------------
alter function public.is_valid_locale(text) set search_path = public;
alter function public.set_updated_at() set search_path = public;

-- 3. Function privileges -----------------------------------------------
-- Trigger function: nobody calls it directly.
revoke all on function public.handle_new_user() from public, anon, authenticated;

-- Role helpers: only logged-in users need them (their policies are "to authenticated").
revoke all on function public.has_role(uuid, public.app_role) from public, anon;
revoke all on function public.is_editor(uuid) from public, anon;
revoke all on function public.can_edit_property(bigint) from public, anon;
grant execute on function public.has_role(uuid, public.app_role) to authenticated, service_role;
grant execute on function public.is_editor(uuid) to authenticated, service_role;
grant execute on function public.can_edit_property(bigint) to authenticated, service_role;

-- Used by public read policies (website visitors), so anon keeps access.
-- They only return true/false and reveal nothing beyond what those policies allow.
revoke all on function public.is_staff(uuid) from public;
revoke all on function public.is_property_public(bigint) from public;
grant execute on function public.is_staff(uuid) to anon, authenticated, service_role;
grant execute on function public.is_property_public(bigint) to anon, authenticated, service_role;
