-- 053: Ready-made main photos (fast cards and property pages).
-- Every published home's main photo (the first visible photo, as in the search) is made once
-- as an 800 px WebP of about 60 KB by the nightly GitHub Action (scripts/pms-import/
-- main-photos.mjs) and kept in the public storage bucket "photo-main" (served through the
-- storage CDN). photo_main links the original photo address to the ready-made file; the site
-- shows the ready-made file whenever there is one, otherwise the resized original as before.

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('photo-main', 'photo-main', true, 1048576, array['image/webp'])
on conflict (id) do nothing;

create table if not exists public.photo_main (
  src text primary key,            -- original photo address (as the site builds it)
  file text not null,              -- path in the bucket "photo-main"
  bytes int,
  created_at timestamptz not null default now()
);
alter table public.photo_main enable row level security;
grant select on public.photo_main to anon, authenticated;
drop policy if exists "Anyone reads main photos" on public.photo_main;
create policy "Anyone reads main photos" on public.photo_main
  for select to anon, authenticated using (true);

-- The main photo of every published home (server only).
create or replace function public.photo_main_sources()
returns table (property_id bigint, storage_path text, source_url text)
language sql stable security definer set search_path = public as $$
  select p.id, img.storage_path, img.source_url
  from public.properties p
  join lateral (
    select i.source_url, i.storage_path
    from public.property_images i
    where i.property_id = p.id and not i.hidden
    order by i.position, i.id
    limit 1
  ) img on true
  where p.published and p.archived_at is null
$$;
revoke all on function public.photo_main_sources() from public, anon, authenticated;
grant execute on function public.photo_main_sources() to service_role;
