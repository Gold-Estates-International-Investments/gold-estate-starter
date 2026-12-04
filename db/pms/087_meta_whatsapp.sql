-- 087: Meta ads with WhatsApp as destination (docs/meta-ads.md §1): the visitor taps and is in a
-- chat with the XMS Messenger bot, no form. Drafts may now have destination 'whatsapp' with the
-- opening message (it carries the home's reference). Leads from such a chat keep the click ID
-- Meta gives the chat (ctwa_clid), for the Conversions API later.
-- Safe to run more than once.

alter table public.meta_drafts drop constraint if exists meta_drafts_destination_check;
alter table public.meta_drafts add constraint meta_drafts_destination_check
  check (destination in ('website', 'form', 'whatsapp'));
alter table public.meta_drafts add column if not exists whatsapp_text text;

alter table public.leads add column if not exists ctwa_clid text;

notify pgrst, 'reload schema';
