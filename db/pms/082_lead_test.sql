-- 082: test requests (PMS → Aanvragen): a lead can be marked "test"; tests are hidden in the
-- list and left out of the figures. Obvious tests are marked automatically: addresses of
-- the team (gold-estates.*, xms-marketing.com), test addresses and names with "test".
-- Safe to run more than once.

alter table public.leads add column if not exists is_test boolean not null default false;

grant update (is_test) on public.leads to authenticated;

create or replace function private.lead_is_test(_name text, _email text)
returns boolean language sql immutable set search_path = '' as $$
  select coalesce(_email, '') ~* '(@test\.|^test|@example\.|@gold-estates\.|@xms-marketing\.com$|^gidsdownload@)'
      or coalesce(_name, '') ~* '(^|\s)test(\s|$)|gids downloaden';
$$;

create or replace function private.leads_mark_test()
returns trigger language plpgsql set search_path = '' as $$
begin
  if private.lead_is_test(new.name, new.email) then new.is_test := true; end if;
  return new;
end $$;
drop trigger if exists leads_mark_test on public.leads;
create trigger leads_mark_test before insert on public.leads
  for each row execute function private.leads_mark_test();

update public.leads set is_test = true
where not is_test and private.lead_is_test(name, email);

notify pgrst, 'reload schema';
