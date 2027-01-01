# PMS database schema

SQL for the Gold Estates PMS (`/pms-admin`).

Cloud does **not** run SQL files that arrive through Git Sync. Each file here
must be applied once, in order, through the Cloud migration tool (ask the
AI Studio builder to apply it) or via **More → Cloud → SQL**. After that, Cloud
records it under `supabase/migrations/` and regenerates
`src/integrations/supabase/types.ts`.

| File | Contents | Applied |
| --- | --- | --- |
| `001_pms_core.sql` | Users and roles, properties, translations, images, features, locations, projects, feeds, import runs, audit log, RLS, `property-images` bucket | yes (2026-11-10) |
| `002_backfill_and_hardening.sql` | Profiles/admin role for users that existed before 001; first round of Cloud linter fixes (search_path, function privileges) | yes (2026-11-10) |
| `003_private_helpers.sql` | Moves the SECURITY DEFINER role helpers to the non-exposed `private` schema; clears the remaining 7 linter warnings | yes (2026-11-10) |
| `004_avatars.sql` | `profiles.avatar_url` and the public `avatars` bucket (users write only in their own folder) | yes (2026-11-10) |
| `005_feeds_import.sql` | Feed counts/status columns, property fingerprint for the import, all partner feeds from Mediaelx (inactive ones keep their URL) | yes (2026-11-10) |
| `006_own_ids_projects.sql` | Own property IDs (from 100000) with `mediaelx_id` kept only for redirects; `show_in_listing`; project fields (texts/SEO/slugs per language, cover, location, price from, status) | yes (2026-11-10) |
| `007_reference_codes.sql` | Reference codes `GE_{TYPE}_{REGION}_I{number}` (from 7274), assigned once by the database; old references kept in `legacy_reference` | yes (2026-11-10) |
| `008_text_pipeline.sql` | Feed texts kept as source only (`property_source_texts`); rewrite status per property; text origin (feed/ai/manual/mediaelx) | yes (2026-11-10) |
| `009_settings.sql` | PMS settings (e.g. automatic rewriting on/off, one-off pilot request) | yes (2026-11-10) |
| `010_rewrite_own_projects.sql` | Own project texts kept as source; own project properties queued for the AI rewrite | yes (2026-11-10) |
| `011_nearby.sql` | `properties.nearby` (places near the home, block with icons); photo order and hidden photos kept by hand (`images_custom`, `property_images.hidden`); `sold_at` | yes (2026-11-10) |
| `012_rls_performance.sql` | Faster row level security (same rules): role checks once per query instead of per row; edit rules no longer run on reads | yes (2026-11-10) |
| `013_website_search.sql` | Website search: `properties.region` derived from costa/province/town (trigger), `search_properties()` and `region_counts()` for the website | yes (2026-11-10) |
| `014_property_detail.sql` | `property_detail()`: one home for the website detail page (published only) | yes (2026-11-11) |
| `015_form_rate_limit.sql` | Rate limit for website forms (hashed visitor IP, server only) | yes (2026-11-11) |
| `016_fix_pure_sea_coordinates.sql` | Correct location of GE_APP_ALICA_I7475 and the Pure Sea units without coordinates | yes (2026-11-11) |
| `017_blog.sql` | Blog module: authors, articles with status (draft → published), texts per language, photo bucket `blog-images`, the four team members as authors | yes (2026-11-11) |
| `018_leads.sql` | Safety net for website leads: stored before HighLevel, retried nightly | yes (2026-11-11) |
| `019_blue_line_coordinates.sql` | Location of the Blue Line Residence units without coordinates | yes (2026-11-12) |
| `020_feed_format_website.sql` | Feed type `website` (projects read from developer websites) | yes (2026-11-12) |
| `021_dubai.sql` | One feed per Dubai developer (Emaar, Ellington active); search and region counts per country | yes (2026-11-12) |
| `022_text_fallback.sql` | Homes not rewritten yet (new Dubai projects) show the source name and text until Claude's text is saved | yes (2026-11-12) |
| `023_dubai_more_developers.sql` | Switches on the Dubai imports of DAMAC, Binghatti, Samana, Imtiaz, Danube and Beyond | yes (2026-11-12) |
| `024_form_blocks.sql` | Records which protection layer stopped a form submission (PMS → Aanvragen & beveiliging) | yes (2026-11-12) |
| `025_blog_missing_photos.sql` | Removes the 51 blog photos that no longer existed on the old site; new cover where needed | yes (2026-11-12) |
| `026_dubai_sobha.sql` | Sobha Realty projects (kept by hand); they arrive offline until photos are added | yes (2026-11-12) |
| `027_legacy_property.sql` | Looks up an old Mediaelx home number for the redirects from the old website | yes (2026-11-12) |
| `028_sitemap.sql` | Homes online with their titles, for the sitemap search engines read | yes (2026-11-12) |
| `029_legacy_property_map.sql` | 1,089 old-site homes matched to new homes, so their old addresses lead to the home itself | yes (2026-11-12) |
| `030_not_found_log.sql` | Addresses that gave "not found" on the website (PMS → Aanvragen), to catch missing redirects | no |
| `031` | (not used: company documents page removed before it was applied) | — |
| `032_penthouse_307_back_on_market.sql` | Pure Sea penthouse 3.07 for sale again: bespoke interior, garage for 5–7 cars, new texts (locked) | no |
| `033_penthouse_307_from_mediaelx.sql` | Penthouse 3.07: title, text (7 languages) and 10 photos as updated in Mediaelx; replaces 032 | no |
| `034_penthouse_307_price.sql` | Penthouse 3.07: asking price € 2,200,000 | no |
| `035_projects_on_website.sql` | Own projects on the website: photo series per project (PMS), overview and project pages with units | yes (2026-11-16) |
| `036_legacy_property_sold.sql` | Old-website redirects know whether a home was sold (message on the similar homes page) | yes (2026-11-16) |
| `037_alnair.sql` | Dubai from Alnair: feed DXB-ALN, developers with "show on website", projects online per developer | yes (2026-11-16) |
| `038_dubai_old_feeds_off.sql` | Switches off the old Dubai feeds (developer websites) — run after the first Alnair import | yes (2026-11-16) |
| `039_dubai_highlights.sql` | Selling points of Dubai projects (payment plan, DLD waiver, handover) for labels and payment plan | yes (2026-11-16) |
| `040_sold_homes_keep_their_page.sql` | Sold and withdrawn homes keep their page (message + similar homes); old links lead to that page | yes (2026-11-16) |
| `056_pure_sea_penthouse.sql` | Pure Sea Penthouse 3.07: facts, landing-page photos, featured, locked texts in 7 languages; `property_video()` for the video on property pages | no |
| `057_search_places.sql` | Search by town: `site_places()` (every town and zone) and `search_properties(_towns)` | no |
| `058_pms_speed.sql` | Faster PMS: `pms_dashboard()` (all overview figures in one question) and indexes for the Panden filters, sorting and search | no |
| `059_property_youtube.sql` | YouTube texts per home and language (title, opening sentences, tags, hashtags), written by Claude in PMS → pand → YouTube | no |
| `060_property_plans.sql` | Floor plans and garage block on property pages (`property_plans`); Pure Sea 3.07 plans, aerial photos, garage door 4.2 m wide | no |
| `061_seo_drill.sql` | PMS → SEO & Content: `seo_drill()` (pages per search term, search terms per page); region and town pages as kind "regio" | no |
| `062_seo_content.sql` | PMS → SEO & Content → Nieuwe pagina's: `seo_content()` per region/town page (Google figures, first day shown, leads) | no |
| `063_content_ideas.sql` | Content engine step 1: `content_ideas` (chosen and rejected chances for new pages, status up to online) | no |
| `064_istan.sql` | Three homes of feed 4 with town "Istanbul" are in Istán (the import corrects it from now on) | no |
| `065_lead_checks.sql` | Leads checked in HighLevel (status "found") and GOAT; staff mark leads handled | no |
| `066_link_prospects.sql` | PMS → SEO & Content → Links: sites that could link to us, status, link check | no |
| `067_partner_pages.sql` | Partner pages (/nl/partners/…): concept with a secret preview link, live, text for their site | no |
| `068_link_prospects_seed.sql` | First list of 62 sites for Links (media, expat, clubs, lawyers, developers); needs 066 | no |
| `069_site_traffic.sql` | Own traffic figures per 5 minutes (people, Google, bots; slow, errors), PMS → SEO → Verkeer | no |
| `070_blog_cta.sql` | Blog: the adviser's question per article and language (Claude, mode "blogcta"), country and place for matching homes | no |
| `071_guide_pdfs.sql` | Guide PDFs: private bucket "guide-pdfs" and the list of made PDFs (GitHub "Guide PDFs"); download after the form | no |
| `072_blog_refresh.sql` | Blog articles brought up to date and guides expanded by Claude (GitHub "Blog refresh"), approved in PMS → Blog; site shows the new date as "Bijgewerkt" | no |
| `073_social_posts.sql` | Social planner: posts for Facebook, Instagram, LinkedIn and Google Business via HighLevel (GitHub "Social planner"); PMS → SEO → Social | no |
| `074_social_learning.sql` | Social planner learns: own link code per post, visits (social_clicks) and leads per post (social_stats) | yes |
| `075_social_voices.sql` | Social posts in two voices: Gold Estates pages and the founder's own version; social_stats per voice | yes |
| `076_team_authors.sql` | Every team member can be chosen as author (adds Vanessa Aerens, Sylvia Vandenberghe); approving without a date publishes now | yes |
| `077_scheduled_is_published.sql` | "Gepland" goes online on its date (stored as published with a future date); Marktbarometer online now | yes |
| `078_lead_consent.sql` | Every lead keeps the consent text (version, language, text, time) it agreed to | no |
| `079_blog_targets.sql` | Per blog article: country, places, regions and kind, for the property alert, homes and call to action | no |
| `080_blog_ranking.sql` | Blog articles by Search Console clicks (old addresses included) and the effect of a refresh | no |
| `086_meta_ads.sql` | Meta ads: origin of every lead (campaign, ad set, ad, lead form, fbclid, UTM, home), GOAT stage and viewing/sale per lead, Meta campaigns and daily figures, PMS drafts (always paused), Conversions API log (docs/meta-ads.md) | no |
| `087_meta_whatsapp.sql` | Meta ads: WhatsApp as third destination (drafts with opening message), click ID of a WhatsApp chat on the lead | no |
| `088_assign_authors.sql` | Existing articles and guides without an author get one by title (src/lib/pms/authors.ts) | see docs/stand-van-zaken.md |
| `089_fixed_urls.sql` | Fixed addresses for homes and projects (reference / keywords, project key / keywords): word list `url_words`, keywords per language in `property_urls` and `project_urls`, made on arrival by a trigger and fixed at first publication; one-off fill of all existing ones; "URL bijwerken" (`property_url_refresh`, `project_url_refresh`); docs/vaste-urls.md | no |
| `090_area_texts.sql` | Richer town pages: `area_texts` (editorial blocks per town and language, concept → approved in PMS → Gemeenten) and `area_market()` (live market figures per town: medians per kind of home, sea view, pool, new build/resale) | no |
| `091_planning.sql` | PMS → Planning: `planning_state` (cached cron-job.org jobs and GitHub results) and `planning_api_calls` with `planning_count_call()` (daily budget for the cron-job.org API); docs/planning.md | no |
| `093_partner_places.sql` | Partner pages as places: kind of place (hotel, restaurant, attraction, …), region and town (links to our homes there), address, postcode, phone, video or "video soon", photos with placeholders; `partner_pages()` also returns type and town | yes (2026-12-12) |
| `094_partner_translations.sql` | Partner pages in more languages: `page_translations` ({ "en": { title, intro, body }, … }); `partner_page()` returns them, the page opens at /partners/<slug>, /es/partners/<slug>, … | yes (2026-12-12) |
| `095_partner_texts_h10_benabola.sql` | Data: longer texts for the H10 Estepona Palace and Hotel Benabola pages, with English and Spanish translations (needs 094) | yes (2026-12-12) |
| `096_partner_outreach.sql` | Partner engine: e-mail, coordinates, OpenStreetMap id and outreach status on `link_prospects`, kind `advocaat`, stop list `outreach_stop`, public `guide_places()`, `places_near()`, `guide_towns()` | yes (2026-12-12) |
| `097_guide_photos.sql` | Guide pages ("Hotels in Calpe"): Wikimedia Commons photo, maker and licence on `link_prospects`; `guide_places()` returns them (needs 096) | no |
| `098_place_pages.sql` | A guide page per place (hotel, restaurant, …): `guide_slug`, `guide_status`, `guide_page` on `link_prospects`; `guide_place()`, `guide_pages_live()`, `guide_places()` with the page (needs 097) | no |
| `099_place_photos_google.sql` | Google Places photos on the guide pages: `google_place_id`, `image_source`, `image_fetched_at` on `link_prospects` (refreshed every 25 days; needs 098) | no |
| `100_email_signatures.sql` | E-mail signatures (PMS → E-mailhandtekening): table `email_signatures`, every team member edits their own job title and phone, admins everything; the 16 Workspace users seeded without phone numbers | no |
| `101_lead_test_wider.sql` | Wider test rule for leads: "test" with a number anywhere (test6, paginatest5), goldestates.* and own test domains, made-up phone numbers; existing leads checked again | no |
| `103_team_invites.sql` | Short invitation links gold-estates.com/uitnodiging/<code>: table `team_invites` (service role only), 7 days valid, newest code per person counts, opened date for the Team table | yes (2026-12-14) |
| `104_short_links.sql` | Shortlinks on goldestat.es (PMS → Shortlinks): `short_links` (code, target, UTM, tags, expiry), `short_link_clicks` (country, region, city, device, OS, browser, social app, referrer, language, QR, unique or repeat, bot; no IP), `short_link_history` (Rebrandly clicks per month, country, device, OS, language), right `shortlinks`, `short_link_daily()`, the goldestat.es links from Rebrandly | no |
| `105_iconic_availability_dec_2026.sql` | ICONIC Tenerife availability on 15 Dec 2026: 13 units available as on iconic-tenerife.eu (4.01–4.04, 7.04–7.06, 7.12, 7.15, 7.16, 6.05, 6.06, 7.11), all other ICONIC units sold | no |
| `107_short_links_rebrandly_last_click.sql` | Shortlinks: last Rebrandly click per goldestat.es link in `last_click_at`, test clicks of 18 Dec 2026 (13:10-13:25) removed, own counters recounted | no |
| `108_partner_conversations.sql` | Partner conversations on `link_prospects`: who answered, what they want, Bruno's last mail, drafts and follow-ups (needs 096) | no |
| `109_partner_benefits.sql` | Partner results per month (`link_found_at` on `link_prospects`, set by a trigger) and partner discounts for the Goldcard: `partner_benefits` (needs 108) | no |
| `110_social_comments.sql` | Our own first comment under each social post (PMS → SEO & Content → Social): table `social_comments`, draft by the planner, staff approve or skip, placed by the site; off without the setting `social_comments`; comments of others with a drafted answer: `social_replies` (needs 073) | no |

## Notes

- Properties use our own IDs (from 100000 after 006). The original Mediaelx ID is kept in
  `properties.mediaelx_id`, only to redirect old URLs.
- Users are Cloud auth users. Admins add them in the PMS (Gebruikers) or in
  Cloud → Users. Every user gets a profile but **no role** unless one is given,
  so they see nothing in the PMS until an admin assigns a role.
  `bruno@gold-estates.be` is admin automatically (table `pms_bootstrap_admins`).
- Public sign-up is not offered in the PMS. Also switch off sign-ups in
  Cloud → Users → Auth settings.
- From 003 on, role helpers live in the `private` schema: use
  `private.has_role`, `private.is_staff`, `private.is_editor`,
  `private.can_edit_property` and `private.is_property_public` in new policies.
- Never edit a file here after it has been applied; add a new numbered file.
