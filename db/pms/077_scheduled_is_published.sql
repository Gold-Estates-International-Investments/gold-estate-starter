-- 077: "Gepland" (status scheduled) works as promised in the PMS: the article or guide goes
-- online by itself on its date. Before, the site only showed status "published", so a planned
-- one never appeared. Now status "scheduled" is stored as "published" with its date in the
-- future (the site shows it from that date on), and the planned ones are moved over.
-- Also: the market reports (Marktbarometer) go online now when their date was set later.
-- Safe to run more than once.

create or replace function public.blog_posts_publish_date()
returns trigger language plpgsql as $$
begin
  if new.status = 'scheduled' then
    new.status := 'published';
  end if;
  if new.status = 'published' and new.published_at is null then
    new.published_at := now();
  end if;
  return new;
end;
$$;
drop trigger if exists blog_posts_publish_date on public.blog_posts;
create trigger blog_posts_publish_date before insert or update on public.blog_posts
  for each row execute function public.blog_posts_publish_date();

update public.blog_posts set status = 'published', published_at = coalesce(published_at, now())
where status = 'scheduled';

update public.blog_posts set published_at = now()
where status = 'published' and published_at > now()
  and legacy_urls && array['guide:marktbarometer-dubai', 'guide:marktbarometer-spanje'];

notify pgrst, 'reload schema';
