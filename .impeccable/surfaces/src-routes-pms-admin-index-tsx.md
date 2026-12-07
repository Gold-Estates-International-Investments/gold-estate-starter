---
version: 1
slug: "src-routes-pms-admin-index-tsx"
primary_target: "src/routes/pms-admin/index.tsx"
related_targets: ["src/routes/pms-admin/seo.tsx","src/components/pms/nav.ts"]
---

Mode: operate

THESIS: The PMS is a cockpit for one number (leads against 50 per month); every screen opens with that number and a short "Nu doen" list where each item carries its one-click action.
OWN-WORLD: Keep the incumbent PMS look (white cards on warm grey #f6f5f2, ink #111214, muted #6a6d72, border #dcd9d1, gold accent #b6a46e / gold-ink #73643a, Open Sans). Chosen by Bruno on 7 Dec 2026 as "0 · De standaard": no new visual world, a new information architecture.
STORY: Group by job, not by data source. Sidebar in 5 groups (Overzicht, Leads & aanvragen, Aanbod, Groei, Beheer) with open-count badges; red badge only for problems.
FIRST VIEWPORT: Laptop: header (eyebrow + greeting + freshness), row of 4 KPI cards (Leads n/50 with progress + forecast ghost, Aanvragen 7 d, Kosten 31 d, Panden online), then "Nu doen" (left) and a context card (right) without scrolling. Phone: same order, KPI 2-up, nav as horizontal chip row showing only items with counts.
FORM: seed:85e98d986fbd8829. Status is spoken in words on tinted pills (Probleem / Let op / Kans), never colour alone. Numbers tabular. One dark primary button per action row. Bars in gold, direct labels, no legends where a label fits.
FINISH: Freshness and source on every figure; empty and loading states written in Dutch; no invented data; 44 px touch targets on phone.
