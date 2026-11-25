-- 047: Own open / click measuring for the website's mails (no Resend tracking needed).
-- Every mail gets a random key: links to our site carry ?gm=<key>, and an invisible image
-- /api/mail/open/<key>.gif counts the opening. Shown in PMS → E-mail.
alter table public.mail_log add column if not exists track_key uuid;
create unique index if not exists mail_log_track_key_idx on public.mail_log (track_key);
