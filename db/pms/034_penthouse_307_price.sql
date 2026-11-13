-- 034: Pure Sea penthouse 3.07 (GE_PEN_ALICA_I7383) – new asking price € 2,200,000
-- (bespoke interior, sauna and garage for 5 to 7 cars). The old price of the standard
-- penthouse (€ 695,000) is not shown as a "previous price". Safe to run more than once.

update public.properties
set price = 2200000,
    price_previous = null
where reference = 'GE_PEN_ALICA_I7383';
