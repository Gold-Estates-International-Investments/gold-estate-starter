-- 101: wider test rule for leads (PMS → Aanvragen, dashboard figures, GA4). Besides 082:
-- "test" with a number anywhere in the name or address (test6, paginatest5, favostest5),
-- goldestates.* and Bruno's own test domains (brosjkie.*, brunointeresse.*), and made-up
-- phone numbers (123456789, seven equal digits, the UK drama range 07700 900).
-- Same rule as src/lib/lead-test.ts. Existing leads are checked again.
-- Safe to run more than once.

create or replace function private.lead_is_test(_name text, _email text, _phone text)
returns boolean language sql immutable set search_path = '' as $$
  select coalesce(_email, '') ~* '(@test\.|^test|test[0-9]|[._+-]test@|@example\.|@gold-estates\.|@goldestates\.|@xms-marketing\.com$|@brosjkie\.|@brunointeresse\.|^gidsdownload@)'
      or coalesce(_name, '') ~* '(^|\s)test[0-9]*(\s|$)|test[0-9]|gids downloaden'
      or regexp_replace(coalesce(_phone, ''), '[^0-9]', '', 'g') ~ '(123456789|0000000|1111111|2222222|3333333|4444444|5555555|6666666|7777777|8888888|9999999|447700900)';
$$;

-- The two-argument version (082) stays for callers without a phone number.
create or replace function private.lead_is_test(_name text, _email text)
returns boolean language sql immutable set search_path = '' as $$
  select private.lead_is_test(_name, _email, null);
$$;

create or replace function private.leads_mark_test()
returns trigger language plpgsql set search_path = '' as $$
begin
  if private.lead_is_test(new.name, new.email, new.phone) then new.is_test := true; end if;
  return new;
end $$;

update public.leads set is_test = true
where not is_test and private.lead_is_test(name, email, phone);

notify pgrst, 'reload schema';
