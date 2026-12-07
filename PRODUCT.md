# Product

<!-- impeccable:product-schema 1 -->

## Platform

web

## Users
- **Bruno De Troch** (owner, Gold Estates) uses it on a laptop and on his phone. On the laptop he steers leads, SEO, ads, costs and planning. On the phone he does quick checks on the go.
- **Staff** (e.g. Vanessa, Nicolas, Bruno VDD) work on properties, texts and enquiries.
- **External partners** (developers, partners) have limited access.

## Product Purpose
The Gold Estates PMS (`/pms-admin`) is the internal back office of gold-estates.com, a Belgian-run real-estate company selling homes on the Spanish coasts and off-plan projects in Dubai. It manages properties, projects, blog, town texts, enquiries, Meta ads, e-mail, feeds, costs, users and the nightly automation (Planning). Success means **50 leads per month**, with as little manual work as possible.

## Positioning
A single cockpit where a small team can see the business number (leads against the target of 50 per month) and act on it. Behind it, automation does the heavy lifting: nightly imports, AI texts that publish automatically after a quality check, SEO/AIO/GEO data and ad drafts.

## Operating Context
- In 10 seconds, the user must be able to see or do four things:
  - leads against the target of 50 per month, and where they came from;
  - what to do now: a short list of problems and opportunities, each actionable in one click;
  - costs and budget this month (AI, ads, tools);
  - new enquiries and the status of properties and projects.
- Heavy jobs run at night (22:00–06:59 Brussels), started by PMS → Planning via cron-job.org.
- Auto-generated content goes live without human approval when it passes the automatic quality check. Ads with budget stay paused drafts until Bruno says "ja".
- Data sources: Search Console, GA4, Bing, SE Ranking/SE Visible, UptimeRobot, PageSpeed/CrUX, GOAT CRM (leads), HighLevel, Meta.

## Capabilities and Constraints
- Stack: TanStack Start/React + Tailwind on AI Studio (GHL vibe), Supabase (RLS, staff-only functions); `main` syncs to AI Studio, then Publish.
- Interface language: Dutch (Belgian usage). It must work well on phone and laptop.
- Current sections: Overzicht, Panden (+ Teksten), Projecten, Blog, SEO & Content, Gemeenten, Aanvragen, Meta-advertenties, E-mail, Ontwikkelaars, Feeds, Kosten, Planning, Gebruikers, Mijn profiel.
- Roles: owner, staff and external partners need different access and different default views.

## Brand Commitments
- Name: Gold Estates International Investments. Logo in `public/assets/logo-positive.svg`.
- The PMS may get its **own refreshed visual look, separate from the public website** (Bruno, 7 Dec 2026).

## Evidence on Hand
Real data in the database: leads, GSC/GA4/Bing/SE Ranking figures, costs and runs. No invented figures, testimonials or benchmarks.

## Product Principles
1. The business number first: leads against 50 per month on every entry screen.
2. Act, don't read: every insight carries its action, one click away.
3. Less scrolling and fewer clicks. Group by job, not by data source.
4. Hands-off by default: automation runs, the PMS shows only exceptions.
5. Honest numbers: show the source, the freshness and the uncertainty of every figure.
