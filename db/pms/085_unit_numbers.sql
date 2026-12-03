-- 085: one way of writing our unit numbering (shown on the project pages, the unit pages and
-- the partner XML feeds): "GE-ICO_2 - 5.07" (space, dash, space between the project and the
-- unit), never "GE-ICO_2- 5.07" or double spaces. The own-project import writes it the same
-- way (src/lib/pms/import.server.ts). Safe to run more than once.

update public.properties
set legacy_reference = regexp_replace(
      regexp_replace(trim(legacy_reference), '\s+', ' ', 'g'),
      '^(GE-[A-Z]+(?:_[0-9]+)?(?: [IVX]+)?)\s*-\s*', '\1 - ')
where project_id is not null
  and legacy_reference ~ '^GE-[A-Z]+(_[0-9]+)?( [IVX]+)?\s*-\s*'
  and legacy_reference <> regexp_replace(
      regexp_replace(trim(legacy_reference), '\s+', ' ', 'g'),
      '^(GE-[A-Z]+(?:_[0-9]+)?(?: [IVX]+)?)\s*-\s*', '\1 - ');
