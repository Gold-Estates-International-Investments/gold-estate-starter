-- 076: approving without a date publishes now (see the end); every team member of the site (homepage "Gold Estates Team", src/data/gold-estates.ts) can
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

-- Approved without a publication date: the site only shows articles whose date has passed, so an
-- approved article or guide without a date stayed invisible. From now on approving (status
-- "published") without a date sets the date to now; and every approved one without a date
-- gets it now.
create or replace function public.blog_posts_publish_date()
returns trigger language plpgsql as $$
begin
  if new.status = 'published' and new.published_at is null then
    new.published_at := now();
  end if;
  return new;
end;
$$;
drop trigger if exists blog_posts_publish_date on public.blog_posts;
create trigger blog_posts_publish_date before insert or update on public.blog_posts
  for each row execute function public.blog_posts_publish_date();

update public.blog_posts set published_at = now()
where status = 'published' and published_at is null;

notify pgrst, 'reload schema';