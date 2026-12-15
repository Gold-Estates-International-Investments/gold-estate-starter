-- 105: ICONIC Tenerife availability as of 15 Dec 2026 (list from sales, corrected the same day).
-- Available (10): GE-ICO_2 - 4.01, 4.02, 4.03, 4.04 and GE-ICO_3 - 6.05, 6.06, 7.04, 7.05,
-- 7.06, 7.11. Every other ICONIC unit is sold. Prices and surfaces already match the list.
-- Sold units leave "All properties" (show_in_listing false) but keep their page (db/pms/040).
-- Safe to run more than once.

with available(ref) as (
  values ('GE-ICO_2 - 4.01'), ('GE-ICO_2 - 4.02'), ('GE-ICO_2 - 4.03'), ('GE-ICO_2 - 4.04'),
         ('GE-ICO_3 - 6.05'), ('GE-ICO_3 - 6.06'), ('GE-ICO_3 - 7.04'), ('GE-ICO_3 - 7.05'),
         ('GE-ICO_3 - 7.06'), ('GE-ICO_3 - 7.11')
)
update public.properties p
set sold = false,
    reserved = false,
    sold_at = null,
    show_in_listing = true,
    updated_at = now()
where p.legacy_reference in (select ref from available)
  and (p.sold or p.reserved or not p.show_in_listing);

update public.properties p
set sold = true,
    reserved = false,
    sold_at = coalesce(p.sold_at, now()),
    show_in_listing = false,
    updated_at = now()
where p.legacy_reference like 'GE-ICO%'
  and p.legacy_reference not in (
    'GE-ICO_2 - 4.01', 'GE-ICO_2 - 4.02', 'GE-ICO_2 - 4.03', 'GE-ICO_2 - 4.04',
    'GE-ICO_3 - 6.05', 'GE-ICO_3 - 6.06', 'GE-ICO_3 - 7.04', 'GE-ICO_3 - 7.05',
    'GE-ICO_3 - 7.06', 'GE-ICO_3 - 7.11')
  and (not p.sold or p.reserved or p.show_in_listing);

-- 6.06 is offered again at EUR 1,895,000 (already the price in the PMS; set it to be sure).
update public.properties
set price = 1895000, updated_at = now()
where legacy_reference = 'GE-ICO_3 - 6.06' and price is distinct from 1895000;
