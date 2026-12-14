-- 103 follow-up: the file revokes anon/authenticated but the server (service role) needs
-- table privileges to read and write the invitation codes; RLS stays on without policies.
grant all on public.team_invites to service_role;