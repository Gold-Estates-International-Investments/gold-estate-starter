-- 084: Dubai projects (Alnair) were written again every night because their source text
-- included the price, the units for sale and the construction progress, which change all the
-- time (fixed in scripts/dubai-import/alnair.mjs: the fingerprint is now the developer's text
-- only). This stops the rewrite of Dubai projects that already have texts written by us: they
-- go back to "done", so no more credit is spent on them. Projects without our texts yet stay
-- in the queue. Safe to run more than once.

update public.properties p
set text_status = 'done', text_batch_id = null, text_error = null
where p.text_status in ('pending', 'failed')
  and p.country_code = 'ae'
  and p.text_generated_at is not null;
