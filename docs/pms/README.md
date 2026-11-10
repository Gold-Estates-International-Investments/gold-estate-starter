# Gold Estates PMS — project notes

Decisions and facts to keep across sessions. Keep this file short and current.

## Domains

| What | Address |
| --- | --- |
| Current public site (Mediaelx, until the migration) | https://gold-estates.com |
| New site on AI Studio (now) | https://gold-estate-starter.vibepreview.app |
| New site on AI Studio (after the migration) | **https://gold-estates.com** — the domain moves from Mediaelx to AI Studio |

Never hard-code the site address. Scripts and the import read it from configuration
(`SITE_URL`), so switching to gold-estates.com after the migration is one setting.

## Platform

- Site and PMS run on AI Studio (TanStack Start on Cloudflare Workers: 128 MB memory,
  short CPU time per request, no built-in scheduler).
- Database, auth and storage: AI Studio Cloud (Supabase). SQL lives in `db/pms/` and is
  applied through the AI Studio migration tool; see `db/pms/README.md`.
- PMS: `/pms-admin`. Users are Cloud auth users; roles are admin, employee, agent.

## Property import (step 2)

- Heavy work (download and parse XML feeds) runs in a scheduled GitHub Action; the site
  only receives small batches on a protected import URL.
- Properties keep their original Mediaelx ID, so old URLs (`/woning/{id}/…`) can be
  redirected. The Mediaelx ID ↔ partner reference map was exported on 2026-11-10.

### Partner feeds (from Mediaelx, 2026-11-10)

All feeds use the Kyero XML format (REDSP adds extra fields such as titles per language).

| Feed | Prefix | URL | Status in Mediaelx | Properties in feed (2026-11-10) |
| --- | --- | --- | --- | --- |
| REDSP Costa Blanca | GE | https://xml.redsp.net/file/315/23b970z0551/general-zone-1.xml | active | 1,061 |
| REDSP Costa Blanca Especial | GEE | https://xml.redsp.net/file/315/23b970z0551/special-zone-1.xml | active | 0 (empty) |
| RedSP Costa del Sol | CL | https://xml.redsp.net/file/315/23b970z0551/general-zone-2.xml | active | 223 |
| RedSP Costa del Sol Especial | CLE | https://xml.redsp.net/file/315/23b970z0551/special-zone-2.xml | active | 0 (empty) |
| REDSP+ | GE2 | https://www.redsp.net/220/47618pmh27r/export.xml | active | 0 (empty) |
| MetaInmo Alicante | MI | https://spain.metainmo.com/storage/feeds/kyero/d1b73d57-5fcb-4c31-8296-737a37490e0c.xml | active | 1,546 |
| MetaInmo Málaga | MI | https://spain.metainmo.com/storage/feeds/kyero/476329ca-da88-492f-a4fa-48d39bf0713a.xml | active | 4,147 |
| MetaInmo Murcia | MI | https://spain.metainmo.com/storage/feeds/kyero/588a62ce-97dc-4c55-bf3e-2f8a7d94beb4.xml | active | 349 |
| Habihub Costa Blanca | GEH1 | https://medianewbuild.com/file/hh-media-bucket/agencies/feed.xml | inactive | 968 |

### How the import runs

1. `.github/workflows/pms-import.yml` runs every night at 02:17 UTC (and on demand:
   GitHub → Actions → "PMS import" → "Run workflow").
2. `scripts/pms-import/import.mjs` downloads every feed configured in the PMS, parses it
   and compares a fingerprint per property with the database.
3. Only new/changed properties go to `POST /api/pms/import` in batches of 25; unchanged
   ones are only marked as seen; properties that left their feed are archived.
4. Overlapping feeds (MetaInmo Málaga also carries Alicante/Murcia stock): each property
   is imported once, by the feed where Mediaelx knew it, otherwise by the smallest feed.
5. Inactive feeds are only counted (shown in the PMS), never imported.

Settings: Cloud secret `IMPORT_TOKEN`; GitHub secret `IMPORT_TOKEN` (same value);
GitHub variables `SITE_URL_DEV` (vibepreview) and `SITE_URL_PROD` (gold-estates.com).
The nightly run feeds DEV until the GitHub variable `IMPORT_TARGET` is set to `prod`
(do that only after the domain has moved to AI Studio).

## Unique texts (AI rewrite)

Feed texts are on every agency's site, so the website never shows them. They are stored in
`property_source_texts` as source material. `scripts/pms-import/rewrite.mjs` asks Claude Opus 5.5
(Message Batches API, 50% cheaper) for new commercial copy in en, nl, nl-BE (Flemish), fr, es, pl
and de, following `scripts/pms-import/prompts/style-guide.md` (editable). Rules include: never
name competitors (e.g. HIP / Hip Estates) or feed providers, no prices or contact details, short
commercial titles. Homes sharing a source description share one rewritten description and get
their own titles/SEO. Only new homes or changed source texts are rewritten; texts edited in the
PMS (locked) are never overwritten. Gold Estates' own project texts are kept as they are.

Rewriting is controlled in the PMS (`/pms-admin/teksten`): start a pilot (e.g. 20 homes), read
the results, then switch on "automatic rewriting". The nightly run asks the PMS first. "Start now"
needs the Cloud secret `GITHUB_DISPATCH_TOKEN` (fine-grained token for this repository with
"Actions: read and write"); without it, requested runs start at night.

## Sold and withdrawn properties on the website (agreed 2026-11-10)

- Never shown in the regular listings ("aanbod"); only through a filter
  ("Toon ook verkochte panden", off by default) and as their own indexable pages
  (search engines and AI search keep finding them).
- Property page of a sold home: clear "Verkocht" notice, 3 similar available homes
  (same town/region, type, price ±20%, bedrooms), and a lead form
  ("Zoek je iets gelijkaardigs? We sturen je nieuwe panden").
- Subtle urgency copy, always based on real data only, e.g. "Verkocht binnen 6 weken"
  (from listing and sale dates) or "Al 59 van de 61 woningen in Blue Line verkocht".
  Never invented numbers or time pressure that is not true.
- Structured data: `availability: SoldOut`.
- Own projects: sold homes stay permanently. Feed homes that leave their feed:
  "niet meer beschikbaar" page with similar homes for 6 months, then a redirect to a
  matching search page.
- To support "sold within X weeks", the PMS should record the sale date (`sold_at`)
  when a property is marked sold.
