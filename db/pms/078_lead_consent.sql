-- 078: every lead keeps the consent it agreed to: the version of the text, the language, the
-- exact text (one box in every form: terms, privacy policy, contact by mail, phone or WhatsApp,
-- weekly property suggestions, unsubscribe at any time) and the time. Shown in PMS → Aanvragen.
-- Safe to run more than once.

alter table public.leads add column if not exists consent_version text;
alter table public.leads add column if not exists consent_locale text;
alter table public.leads add column if not exists consent_text text;
alter table public.leads add column if not exists consent_at timestamptz;

notify pgrst, 'reload schema';
