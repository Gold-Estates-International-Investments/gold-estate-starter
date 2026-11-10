-- =====================================================================
-- Gold Estates PMS — 007: Gold Estates reference codes
--
-- Every property gets a readable, unique reference, created once and never
-- changed afterwards:
--     GE_{TYPE}_{REGION}_I{number}      e.g. GE_APP_MURCI_I7274
--   TYPE    3 letters, fixed per property type (APP, PEN, VIL, TOW, ...)
--   REGION  first 5 letters of the province, without accents (MURCI, ALICA, ...)
--   number  running number from 7274
-- The reference a property came with (feed or Mediaelx, e.g. GE-47502 or
-- "GE-ICO_3 - 7.16") is kept in legacy_reference, so it stays searchable.
-- The internal ID (properties.id) stays a plain number.
-- =====================================================================

alter table public.properties add column if not exists legacy_reference text;
create index if not exists properties_legacy_reference_idx on public.properties (legacy_reference);

create sequence if not exists private.property_ref_seq start with 7274;
grant usage on sequence private.property_ref_seq to authenticated, service_role;

-- 3-letter code per property type (type codes come from the feeds, in several languages).
create or replace function private.ref_type_code(_type_id bigint)
returns text
language sql
stable
security definer
set search_path = public
as $$
  select case
    when t.code is null then 'XXX'
    when t.code in ('apartment', 'apartments', 'apartamento', 'apartamentos', 'appartement', 'flat', 'flats', 'piso', 'pisos') then 'APP'
    when t.code in ('penthouse', 'penthouses', 'atico', 'aticos') then 'PEN'
    when t.code in ('villa', 'villas', 'chalet', 'detached-chalet', 'detached-villa', 'casas', 'casa', 'house') then 'VIL'
    when t.code in ('townhouse', 'town-house', 'terraced-house', 'terraced-houses', 'adosado', 'adosados') then 'TOW'
    when t.code in ('bungalow', 'bungalows') then 'BUN'
    when t.code in ('duplex', 'duplexes') then 'DUP'
    when t.code in ('quad-house', 'quad-houses') then 'QUA'
    when t.code in ('plot', 'land', 'parcela', 'terreno', 'solar') then 'PLO'
    when t.code in ('shop', 'commercial', 'commercial-premises', 'local', 'locales', 'edificios', 'building') then 'COM'
    when t.code in ('country-house', 'finca', 'cortijo', 'rustic') then 'FIN'
    when t.code in ('garage', 'garaje', 'parking') then 'GAR'
    when t.code in ('ground-floor', 'ground-floors', 'planta-baja', 'bajo', 'bajos') then 'GRO'
    when t.code in ('studio', 'estudio') then 'STU'
    else coalesce(nullif(upper(left(regexp_replace(t.code, '[^a-z]', '', 'g'), 3)), ''), 'XXX')
  end
  from (select (select code from public.property_types where id = _type_id) as code) t
$$;

-- 5-letter region code from the province (falls back to the town).
create or replace function private.ref_region_code(_province text, _town text)
returns text
language sql
immutable
set search_path = public
as $$
  with src as (
    select lower(translate(coalesce(nullif(trim(_province), ''), nullif(trim(_town), ''), ''),
      'áàâäãéèêëíìîïóòôöõúùûüñçÁÀÂÄÃÉÈÊËÍÌÎÏÓÒÔÖÕÚÙÛÜÑÇ',
      'aaaaaeeeeiiiiooooouuuuncAAAAAEEEEIIIIOOOOOUUUUNC')) as p
  )
  select case
    when p = '' then 'SPAIN'
    when p like '%santa cruz de tenerife%' or p like '%tenerife%' then 'TENER'
    when p like '%las palmas%' or p like '%gran canaria%' then 'GRANC'
    when p like '%balear%' then 'BALEA'
    when p like '%alacant%' then 'ALICA'
    when p like '%castello%' then 'CASTE'
    else rpad(upper(left(regexp_replace(p, '[^a-z]', '', 'g'), 5)), 5, 'X')
  end
  from src
$$;

-- New properties: keep the incoming reference as legacy_reference and assign the GE code.
-- Existing properties: the GE code never changes.
create or replace function private.set_property_reference()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if tg_op = 'INSERT' then
    if new.reference is not null and new.reference !~ '^GE_[A-Z]{3}_[A-Z]{5}_I[0-9]+$' then
      new.legacy_reference := coalesce(new.legacy_reference, new.reference);
    end if;
    new.reference := 'GE_' || private.ref_type_code(new.type_id) || '_'
      || private.ref_region_code(new.province, new.town) || '_I'
      || nextval('private.property_ref_seq');
  else
    new.reference := old.reference;
    new.legacy_reference := coalesce(new.legacy_reference, old.legacy_reference);
  end if;
  return new;
end;
$$;

revoke all on function private.set_property_reference() from public, anon, authenticated;
revoke all on function private.ref_type_code(bigint) from public, anon;
grant execute on function private.ref_type_code(bigint) to authenticated, service_role;
grant execute on function private.ref_region_code(text, text) to authenticated, service_role;

drop trigger if exists properties_reference on public.properties;
create trigger properties_reference
  before insert or update on public.properties
  for each row execute function private.set_property_reference();

-- Note: NOT NULL on properties.reference is checked after this BEFORE trigger,
-- so inserts may leave reference out.
