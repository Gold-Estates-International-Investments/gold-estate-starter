-- =====================================================================
-- Gold Estates PMS — 010: rewrite Gold Estates' own project properties too
--
-- Own project properties (source = 'mediaelx') also get new, richer AI copy.
-- Their current texts are kept as source material in property_source_texts
-- (the AI uses the Dutch text as its main source), and they are queued.
-- =====================================================================

insert into public.property_source_texts (property_id, locale, title, description, updated_at)
select t.property_id, t.locale, t.title, t.description, now()
from public.property_translations t
join public.properties p on p.id = t.property_id
where p.source = 'mediaelx' and t.origin = 'mediaelx'
on conflict (property_id, locale) do update
  set title = excluded.title, description = excluded.description, updated_at = now();

update public.properties
set text_status = 'pending',
    text_batch_id = null,
    text_source_hash = coalesce(text_source_hash, md5('own:' || id::text))
where source = 'mediaelx' and text_status = 'done';
