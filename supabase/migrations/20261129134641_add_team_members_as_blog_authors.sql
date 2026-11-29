-- 076: every team member of the site (homepage "Gold Estates Team", src/data/gold-estates.ts) can
-- be chosen as the author of an article or guide. Adds who is missing (Vanessa Aerens, Sylvia
-- Vandenberghe) with the role from the team page; existing authors stay as they are.
-- Safe to run more than once.

insert into public.blog_authors (slug, name, role_i18n, expertise, sort_order) values
  ('vanessa-aerens', 'Vanessa Aerens',
   '{"nl-be":"BIV-makelaar, gespecialiseerd in internationaal vastgoed","nl":"BIV-makelaar, gespecialiseerd in internationaal vastgoed","en":"BIV-licensed estate agent, specialised in international property","fr":"Agent immobilier agréé IPI, spécialisé en immobilier international","es":"Agente inmobiliario BIV, especialista en propiedades internacionales","pl":"Pośrednik nieruchomości BIV, specjalizacja: nieruchomości zagraniczne","de":"BIV-Immobilienmakler, spezialisiert auf internationale Immobilien"}',
   '{dubai,spain,investing,buying}', 5),
   ('sylvia-vandenberghe', 'Sylvia Vandenberghe',
    '{"nl-be":"Sales Spanje","nl":"Sales Spanje","en":"Sales Spain","fr":"Ventes Espagne","es":"Ventas España","pl":"Sprzedaż Hiszpania","de":"Vertrieb Spanien"}',
    '{spain,buying,costa-blanca}', 6)
on conflict (slug) do update set active = true;

notify pgrst, 'reload schema';