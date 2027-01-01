/**
 * The planned tasks of PMS → Planning (./planning.server.ts, docs/planning.md). In a file of its
 * own: AI Studio cannot add lines to a source file that is already at its size limit.
 */
export interface PlannedTask {
  key: string;
  label: string;
  workflow: string;
  hour: number;
  /** Light daytime task that runs several times a day; `hour` is the first one. */
  hours?: number[] | undefined;
  minute: number;
  /** cron-job.org week days (0 = Sunday … 6 = Saturday); [-1] = every day. */
  wdays: number[];
  /** Days of the month; [-1] = every day. */
  mdays: number[];
  when: string;
  /**
   * workflow_dispatch inputs that differ from a scheduled run. A dispatch otherwise uses the
   * inputs' defaults, which are meant for runs by hand (e.g. social-plan defaults to a dry run).
   * Only inputs that exist in the workflow: GitHub refuses unknown ones (422).
   */
  inputs?: Record<string, string>;
  /** Light task that must run during the day (e.g. mails in office hours): no night rule. */
  daytime?: boolean | undefined;
}

/** The heavy nightly tasks and their default times (Brussels), as GitHub's schedule had them. */
export const TASKS: PlannedTask[] = [
  // Priority 1 (Bruno, 17 Dec 2026): the first task of the night.
  {
    key: "pillar-pages",
    label: "Hoofdtermpagina's (prioriteit 1)",
    workflow: "pillar-pages.yml",
    hour: 22,
    minute: 7,
    wdays: [-1],
    mdays: [-1],
    when: "elke nacht, als eerste",
  },
  {
    key: "area-texts",
    label: "Gemeenteteksten",
    workflow: "area-texts.yml",
    hour: 2,
    minute: 41,
    wdays: [-1],
    mdays: [-1],
    when: "elke nacht",
  },
  {
    key: "guide-pdfs",
    label: "Gids-pdf's",
    workflow: "guide-pdfs.yml",
    hour: 2,
    minute: 43,
    wdays: [-1],
    mdays: [-1],
    when: "elke nacht",
  },
  {
    key: "blog-refresh",
    label: "Blogvernieuwing",
    workflow: "blog-refresh.yml",
    hour: 3,
    minute: 37,
    wdays: [1],
    mdays: [-1],
    when: "maandag",
  },
  {
    key: "blog-targets",
    label: "Blogindeling",
    workflow: "blog-targets.yml",
    hour: 3,
    minute: 53,
    wdays: [-1],
    mdays: [-1],
    when: "elke nacht",
  },
  {
    key: "write-blog",
    label: "Blogschrijver",
    workflow: "write-blog.yml",
    hour: 4,
    minute: 13,
    wdays: [1],
    mdays: [-1],
    when: "maandag",
  },
  {
    key: "page-boost",
    label: "Top 3",
    workflow: "page-boost.yml",
    hour: 4,
    minute: 17,
    wdays: [2],
    mdays: [-1],
    when: "dinsdag",
  },
  {
    key: "seo",
    label: "SEO (Search Console, ideeën)",
    workflow: "seo.yml",
    hour: 5,
    minute: 41,
    wdays: [-1],
    mdays: [-1],
    when: "elke nacht",
  },
  {
    key: "seo-data",
    label: "SEO-data (dashboard)",
    workflow: "seo-data.yml",
    hour: 6,
    minute: 13,
    wdays: [-1],
    mdays: [-1],
    when: "elke nacht (maandag ook snelheid en top 10)",
  },
  {
    key: "social-plan",
    label: "Social planner",
    workflow: "social-plan.yml",
    inputs: { dry_run: "no" },
    hour: 5,
    minute: 47,
    wdays: [-1],
    mdays: [-1],
    when: "elke nacht",
  },
  {
    key: "guides-auto",
    label: "Nieuwe gidsen",
    workflow: "guides-auto.yml",
    hour: 23,
    minute: 41,
    wdays: [-1],
    mdays: [1],
    when: "1e van de maand",
  },
  {
    key: "pms-import",
    label: "Woningimport (feeds)",
    workflow: "pms-import.yml",
    hour: 22,
    minute: 17,
    wdays: [-1],
    mdays: [-1],
    when: "elke nacht",
  },
  {
    key: "meta-ads",
    label: "Meta Ads-cijfers",
    workflow: "meta-ads.yml",
    hour: 4,
    minute: 43,
    wdays: [-1],
    mdays: [-1],
    when: "elke nacht",
  },
  {
    key: "auto-publish",
    label: "Automatisch publiceren",
    workflow: "auto-publish.yml",
    hour: 6,
    minute: 47,
    wdays: [-1],
    mdays: [-1],
    when: "elke nacht",
  },
  {
    // Mails to clients: in the morning, when people read them.
    key: "weekly-mail",
    label: "Woningmails aan klanten",
    workflow: "weekly-mail.yml",
    daytime: true,
    hour: 9,
    minute: 13,
    wdays: [-1],
    mdays: [-1],
    when: "elke dag 09:13",
  },
  {
    // Opens every internal link of the articles and guides; broken ones raise an alert.
    key: "link-audit",
    label: "Linkcontrole",
    workflow: "link-audit.yml",
    hour: 2,
    minute: 37,
    wdays: [-1],
    mdays: [-1],
    when: "elke nacht 02:37",
  },
  {
    // WhatsApp to Bruno (src/lib/pms/notify.server.ts): light, at the end of the working day.
    key: "daily-report",
    label: "Dagrapport (WhatsApp)",
    workflow: "daily-report.yml",
    daytime: true,
    hour: 18,
    minute: 0,
    wdays: [-1],
    mdays: [-1],
    when: "elke dag 18:00",
  },
  {
    // Guide pages per place (db/pms/098): a few per night, from each place's own website.
    key: "place-pages",
    label: "Bedrijfspagina's",
    workflow: "place-pages.yml",
    hour: 3,
    minute: 17,
    wdays: [-1],
    mdays: [-1],
    when: "elke nacht 03:17",
  },
  {
    key: "partner-discovery",
    label: "Partners zoeken",
    workflow: "partner-discovery.yml",
    hour: 5,
    minute: 20,
    wdays: [1],
    mdays: [-1],
    when: "maandag",
  },
  {
    // Light: a few mails with pauses, in office hours so replies come in while people work.
    key: "partner-outreach",
    label: "Partner-mails",
    workflow: "partner-outreach.yml",
    daytime: true,
    hour: 9,
    minute: 40,
    wdays: [1, 2, 3, 4, 5],
    mdays: [-1],
    when: "werkdagen 09:40",
  },
  {
    // On the clock since 29 Dec 2026: GitHub's own schedule started it hours late every day, so
    // the night gate skipped it from 23 to 28 December. Done well before Auto publish (06:47).
    key: "translation-fix",
    label: "Slechte vertalingen herschrijven",
    workflow: "translation-fix.yml",
    hour: 1,
    minute: 27,
    wdays: [-1],
    mdays: [-1],
    when: "elke nacht",
  },
  {
    // Light: places the approved first comments under our posts (off unless set in the PMS).
    key: "social-comments",
    label: "Eigen reacties onder posts",
    workflow: "social-comments.yml",
    daytime: true,
    hour: 8,
    hours: [8, 9, 10, 11, 12, 13, 14, 15, 16, 17, 18, 19, 20, 21],
    minute: 52,
    wdays: [-1],
    mdays: [-1],
    when: "elk uur van 08:52 tot 21:52",
  },
];
