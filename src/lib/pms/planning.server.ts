/**
 * PMS → Planning (docs/planning.md): the nightly tasks are started on the minute by
 * cron-job.org, which calls GitHub's workflow_dispatch API with a fine-grained token. GitHub's
 * own schedule starts runs hours late; it stays as a fallback behind the night gate
 * (.github/workflows/night-gate.yml).
 *
 * - cron-job.org's free plan allows 100 API calls per day. Every call is counted in the
 *   database (planning_count_call) and the PMS stops at CALL_LIMIT, keeping a reserve. The job
 *   list is fetched at most once per CACHE_MS and kept in planning_state; history is never
 *   fetched (the real result comes from GitHub).
 * - The result shown is the real GitHub Actions run (success/failure, link), not only whether
 *   cron-job.org could start it.
 * - Secrets (Cloud → Secrets): CRONJOB_API_KEY (cron-job.org → Settings → API) and
 *   CRONJOB_GITHUB_TOKEN (fine-grained: this repository only, Actions read and write, with an
 *   expiry date). Neither is ever sent to the browser.
 */

export const REPO = "Gold-Estates-International-Investments/gold-estate-starter";
const CRON_API = "https://api.cron-job.org";
const TZ = "Europe/Brussels";
/** The job list is fetched from cron-job.org at most once per 20 minutes (asked: at least 15). */
export const CACHE_MS = 20 * 60_000;
/** GitHub results are fetched at most once per 3 minutes (GitHub allows 5,000 calls an hour). */
const RUNS_CACHE_MS = 3 * 60_000;
/** Stop at 80 of the 100 daily cron-job.org calls: the rest is a reserve. */
export const CALL_LIMIT = 80;
const TITLE_PREFIX = "Gold Estates: ";

export interface PlannedTask {
  key: string;
  label: string;
  workflow: string;
  hour: number;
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
];
export const TEST_WORKFLOW = "clock-test.yml";
/** Warn this many days before the GitHub token expires (only when it has an expiry date). */
export const TOKEN_WARN_DAYS = 31;

/**
 * The token's expiry as an ISO date, from the header GitHub sends with every call
 * ("2027-12-08 00:00:00 +0100" or "… UTC"). null: the token does not expire (Bruno's choice,
 * 7 Dec 2026) or GitHub did not say.
 */
export function tokenExpiry(header: string | null): string | null {
  const m = header?.match(/^(\d{4}-\d\d-\d\d) (\d\d:\d\d:\d\d) ?(UTC|[+-]\d{4})?$/);
  if (!m) return null;
  const zone = !m[3] || m[3] === "UTC" ? "Z" : `${m[3].slice(0, 3)}:${m[3].slice(3)}`;
  const iso = `${m[1]}T${m[2]}${zone}`;
  return Number.isNaN(Date.parse(iso)) ? null : iso;
}

export function tokenDaysLeft(iso: string, now = Date.now()): number {
  return Math.floor((Date.parse(iso) - now) / 86_400_000);
}

/** Heavy work only between 22:00 and 06:59 Brussels (AGENTS.md). */
export const isNightHour = (h: number) => h >= 22 || h < 7;

export function dispatchUrl(workflow: string) {
  return `https://api.github.com/repos/${REPO}/actions/workflows/${workflow}/dispatches`;
}

export interface CronJob {
  jobId: number;
  enabled: boolean;
  title: string;
  url: string;
  lastStatus: number;
  lastExecution: number;
  nextExecution: number | null;
  schedule: {
    timezone: string;
    hours: number[];
    minutes: number[];
    wdays: number[];
    mdays: number[];
    months?: number[];
  };
}

export interface RunInfo {
  status: string;
  conclusion: string | null;
  event: string;
  createdAt: string;
  url: string;
}

interface Cached<T> {
  at: number;
  value: T;
}

function env(name: string): string | null {
  const v = process.env[name]?.trim();
  return v ? v : null;
}

export function settings() {
  return { cronKey: env("CRONJOB_API_KEY"), ghToken: env("CRONJOB_GITHUB_TOKEN") };
}

async function admin() {
  const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
  return supabaseAdmin;
}

async function readState<T>(key: string): Promise<Cached<T> | null> {
  const db = await admin();
  const r = await db
    .from("planning_state" as never)
    .select("data")
    .eq("key" as never, key as never)
    .maybeSingle();
  const row = r.data as { data: Cached<T> } | null;
  return row?.data ?? null;
}

async function writeState<T>(key: string, value: T): Promise<void> {
  const db = await admin();
  const data: Cached<T> = { at: Date.now(), value };
  await db
    .from("planning_state" as never)
    .upsert({ key, data, updated_at: new Date().toISOString() } as never);
}

export async function callsToday(): Promise<number> {
  const db = await admin();
  const day = new Date().toISOString().slice(0, 10);
  const r = await db
    .from("planning_api_calls" as never)
    .select("calls")
    .eq("day" as never, day as never)
    .maybeSingle();
  return (r.data as { calls: number } | null)?.calls ?? 0;
}

/** One cron-job.org API call, counted against the daily limit. */
async function cronApi<T>(method: string, path: string, body?: unknown): Promise<T> {
  const { cronKey } = settings();
  if (!cronKey) throw new Error("De Cloud-secret CRONJOB_API_KEY ontbreekt.");
  const db = await admin();
  const n = await db.rpc("planning_count_call" as never, { _max: CALL_LIMIT } as never);
  if (n.error)
    throw new Error(`Teller niet beschikbaar: ${n.error.message} (is db/pms/091 uitgevoerd?)`);
  if ((n.data as unknown as number) < 0) {
    throw new Error(
      `Daglimiet bereikt: vandaag al ${CALL_LIMIT} oproepen naar cron-job.org. Morgen kan het weer; de taken zelf lopen gewoon door.`,
    );
  }
  const res = await fetch(`${CRON_API}${path}`, {
    method,
    headers: { Authorization: `Bearer ${cronKey}`, "Content-Type": "application/json" },
    ...(body === undefined ? {} : { body: JSON.stringify(body) }),
  });
  if (res.status === 401) throw new Error("cron-job.org weigert de API-sleutel (CRONJOB_API_KEY).");
  if (res.status === 429)
    throw new Error("cron-job.org: te veel oproepen. Probeer het over een minuut opnieuw.");
  if (!res.ok) throw new Error(`cron-job.org gaf een fout (${res.status}).`);
  const text = await res.text();
  return (text ? JSON.parse(text) : {}) as T;
}

/** The cron-job.org jobs, from the cache unless it is older than CACHE_MS. */
export async function cronJobs(): Promise<{ jobs: CronJob[]; fetchedAt: number }> {
  const cached = await readState<CronJob[]>("cron_jobs");
  if (cached && Date.now() - cached.at < CACHE_MS)
    return { jobs: cached.value, fetchedAt: cached.at };
  const r = await cronApi<{ jobs: CronJob[] }>("GET", "/jobs");
  const jobs = (r.jobs ?? []).map((j) => ({
    jobId: j.jobId,
    enabled: j.enabled,
    title: j.title,
    url: j.url,
    lastStatus: j.lastStatus,
    lastExecution: j.lastExecution,
    nextExecution: j.nextExecution,
    schedule: j.schedule,
  }));
  await writeState("cron_jobs", jobs);
  return { jobs, fetchedAt: Date.now() };
}

/** Changes the cached job list after an edit, so the screen is right without a new GET. */
async function patchCache(change: (jobs: CronJob[]) => CronJob[]) {
  const cached = await readState<CronJob[]>("cron_jobs");
  if (!cached) return;
  const db = await admin();
  await db
    .from("planning_state" as never)
    .upsert({ key: "cron_jobs", data: { at: cached.at, value: change(cached.value) } } as never);
}

/** The dispatch inputs for a workflow file (only the planned tasks have any). */
const inputsFor = (workflow: string) => TASKS.find((t) => t.workflow === workflow)?.inputs;

function jobBody(
  workflow: string,
  title: string,
  token: string,
  schedule: Record<string, unknown>,
) {
  const inputs = inputsFor(workflow);
  return {
    job: {
      url: dispatchUrl(workflow),
      enabled: true,
      title,
      saveResponses: false,
      requestMethod: 1, // POST
      requestTimeout: 30,
      schedule,
      notification: { onFailure: true, onFailureCount: 1, onSuccess: true, onDisable: true },
      extendedData: {
        headers: {
          Authorization: `Bearer ${token}`,
          Accept: "application/vnd.github+json",
          "X-GitHub-Api-Version": "2022-11-28",
          "User-Agent": "gold-estates-planning",
          "Content-Type": "application/json",
        },
        body: JSON.stringify(inputs ? { ref: "main", inputs } : { ref: "main" }),
      },
    },
  };
}

const taskSchedule = (t: Pick<PlannedTask, "hour" | "minute" | "wdays" | "mdays">) => ({
  timezone: TZ,
  expiresAt: 0,
  hours: [t.hour],
  minutes: [t.minute],
  wdays: t.wdays,
  mdays: t.mdays,
  months: [-1],
});

export const jobForTask = (jobs: CronJob[], t: PlannedTask) =>
  jobs.find((j) => j.url === dispatchUrl(t.workflow) && j.title.startsWith(TITLE_PREFIX));

/** Creates the missing jobs, at most 4 per click (cron-job.org: 5 creations per minute). */
export async function createMissing(): Promise<{ created: string[]; left: number }> {
  const { ghToken } = settings();
  if (!ghToken) throw new Error("De Cloud-secret CRONJOB_GITHUB_TOKEN ontbreekt.");
  const { jobs } = await cronJobs();
  const missing = TASKS.filter((t) => !jobForTask(jobs, t));
  const now = missing.slice(0, 4);
  const created: string[] = [];
  const added: CronJob[] = [];
  for (const t of now) {
    const title = `${TITLE_PREFIX}${t.label}`;
    const r = await cronApi<{ jobId: number }>(
      "PUT",
      "/jobs",
      jobBody(t.workflow, title, ghToken, taskSchedule(t)),
    );
    created.push(t.label);
    added.push({
      jobId: r.jobId,
      enabled: true,
      title,
      url: dispatchUrl(t.workflow),
      lastStatus: 0,
      lastExecution: 0,
      nextExecution: null,
      schedule: {
        timezone: TZ,
        hours: [t.hour],
        minutes: [t.minute],
        wdays: t.wdays,
        mdays: t.mdays,
      },
    });
    await new Promise((r) => setTimeout(r, 1100)); // max. 1 creation per second
  }
  await patchCache((list) => [...list, ...added]);
  return { created, left: missing.length - now.length };
}

/** Changes the time or the on/off state of one job. Heavy tasks only at night. */
export async function updateJob(
  jobId: number,
  change: { enabled?: boolean | undefined; hour?: number | undefined; minute?: number | undefined },
) {
  if (change.hour !== undefined && !isNightHour(change.hour)) {
    const jobs = (await cronJobs()).jobs;
    const day = TASKS.some((t) => t.daytime && jobForTask(jobs, t)?.jobId === jobId);
    if (!day) throw new Error("Zware taken alleen 's nachts: kies een uur tussen 22:00 en 06:59.");
  }
  const job: { enabled?: boolean; schedule?: Record<string, unknown> } = {};
  if (change.enabled !== undefined) job.enabled = change.enabled;
  if (change.hour !== undefined && change.minute !== undefined) {
    // Send the whole schedule (days kept from the stored job), not only the changed fields.
    const current = (await cronJobs()).jobs.find((j) => j.jobId === jobId);
    if (!current) throw new Error("Taak niet gevonden in cron-job.org.");
    job.schedule = {
      ...taskSchedule({
        hour: change.hour,
        minute: change.minute,
        wdays: current.schedule.wdays,
        mdays: current.schedule.mdays,
      }),
    };
  }
  await cronApi("PATCH", `/jobs/${jobId}`, { job });
  await patchCache((list) =>
    list.map((j) =>
      j.jobId !== jobId
        ? j
        : {
            ...j,
            enabled: change.enabled ?? j.enabled,
            nextExecution: change.hour !== undefined ? null : j.nextExecution,
            schedule:
              change.hour !== undefined && change.minute !== undefined
                ? { ...j.schedule, hours: [change.hour], minutes: [change.minute] }
                : j.schedule,
          },
    ),
  );
}

/** Puts the current GitHub token in every job (after the token was renewed). */
export async function renewToken(): Promise<number> {
  const { ghToken } = settings();
  if (!ghToken) throw new Error("De Cloud-secret CRONJOB_GITHUB_TOKEN ontbreekt.");
  const { jobs } = await cronJobs();
  const ours = jobs.filter((j) => j.title.startsWith(TITLE_PREFIX));
  for (const j of ours) {
    const workflow = j.url.split("/workflows/")[1]?.split("/")[0] ?? "";
    const body = jobBody(workflow, j.title, ghToken, {});
    await cronApi("PATCH", `/jobs/${j.jobId}`, { job: { extendedData: body.job.extendedData } });
  }
  return ours.length;
}

/** Brussels date/time parts of a moment. */
function brussels(d: Date) {
  const p = Object.fromEntries(
    new Intl.DateTimeFormat("en-GB", {
      timeZone: TZ,
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
      hour: "2-digit",
      minute: "2-digit",
      second: "2-digit",
      hourCycle: "h23",
    })
      .formatToParts(d)
      .map((x) => [x.type, x.value]),
  );
  return {
    y: +p["year"]!,
    mo: +p["month"]!,
    d: +p["day"]!,
    h: +p["hour"]!,
    mi: +p["minute"]!,
    s: +p["second"]!,
  };
}

/** UTC milliseconds of a wall-clock time in Brussels (handles summer and winter time). */
function brusselsToUtc(y: number, mo: number, d: number, h: number, mi: number): number {
  let t = Date.UTC(y, mo - 1, d, h, mi);
  for (let i = 0; i < 2; i++) {
    const b = brussels(new Date(t));
    const shown = Date.UTC(b.y, b.mo - 1, b.d, b.h, b.mi);
    t += Date.UTC(y, mo - 1, d, h, mi) - shown;
  }
  return t;
}

/**
 * The next start of a job, worked out from its schedule (Brussels time), as a Unix timestamp
 * in seconds. Costs no cron-job.org call: the job list often has no nextExecution, and a job
 * that was just made or changed has none in the cache yet. null: nothing within 400 days.
 */
export function nextRun(
  schedule: Pick<CronJob["schedule"], "hours" | "minutes" | "wdays" | "mdays"> & {
    months?: number[];
  },
  now = Date.now(),
): number | null {
  const any = (list: number[] | undefined, v: number) =>
    !list?.length || list.includes(-1) || list.includes(v);
  const hours = schedule.hours.includes(-1)
    ? [...Array(24).keys()]
    : [...schedule.hours].sort((a, b) => a - b);
  const minutes = schedule.minutes.includes(-1)
    ? [...Array(60).keys()]
    : [...schedule.minutes].sort((a, b) => a - b);
  const today = brussels(new Date(now));
  for (let i = 0; i < 400; i++) {
    // Noon of the day i days ahead, read back in Brussels, gives that day's date.
    const day = brussels(new Date(Date.UTC(today.y, today.mo - 1, today.d + i, 12)));
    const wday = new Date(Date.UTC(day.y, day.mo - 1, day.d)).getUTCDay();
    // cron-job.org, like cron: when both days of month and days of week are set, either matches.
    const mdaySet = !schedule.mdays.includes(-1) && schedule.mdays.length > 0;
    const wdaySet = !schedule.wdays.includes(-1) && schedule.wdays.length > 0;
    const dayOk =
      mdaySet && wdaySet
        ? schedule.mdays.includes(day.d) || schedule.wdays.includes(wday)
        : any(schedule.mdays, day.d) && any(schedule.wdays, wday);
    if (!dayOk || !any(schedule.months, day.mo)) continue;
    for (const h of hours) {
      for (const m of minutes) {
        const t = brusselsToUtc(day.y, day.mo, day.d, h, m);
        if (t > now) return Math.floor(t / 1000);
      }
    }
  }
  return null;
}

/** cron-job.org's own prediction when it is still in the future, else our own. */
export function nextStart(job: CronJob, now = Date.now()): number | null {
  if (job.nextExecution && job.nextExecution * 1000 > now) return job.nextExecution;
  return nextRun(job.schedule, now);
}

/**
 * Test: cron-job.org starts the harmless workflow clock-test.yml once, 2 minutes from now.
 * A run of it in GitHub proves the Authorization header reaches GitHub.
 */
export async function startTest(): Promise<{ at: string }> {
  const { ghToken } = settings();
  if (!ghToken) throw new Error("De Cloud-secret CRONJOB_GITHUB_TOKEN ontbreekt.");
  const start = brussels(new Date(Date.now() + 2 * 60_000));
  const end = brussels(new Date(Date.now() + 10 * 60_000));
  const pad = (n: number) => String(n).padStart(2, "0");
  const expires = Number(
    `${end.y}${pad(end.mo)}${pad(end.d)}${pad(end.h)}${pad(end.mi)}${pad(end.s)}`,
  );
  const title = `${TITLE_PREFIX}Proef (sleuteltest)`;
  const r = await cronApi<{ jobId: number }>(
    "PUT",
    "/jobs",
    jobBody(TEST_WORKFLOW, title, ghToken, {
      timezone: TZ,
      expiresAt: expires,
      hours: [start.h],
      minutes: [start.mi],
      mdays: [start.d],
      months: [start.mo],
      wdays: [-1],
    }),
  );
  const at = `${pad(start.h)}:${pad(start.mi)}`;
  await writeState("test", { jobId: r.jobId, createdAt: new Date().toISOString(), at });
  return { at };
}

/** The test expires on cron-job.org after 10 minutes; after a day it is only clutter. */
const TEST_KEEP_MS = 24 * 3600_000;

async function clearTestState(): Promise<void> {
  const db = await admin();
  await db
    .from("planning_state" as never)
    .delete()
    .eq("key" as never, "test" as never);
}

export async function testState() {
  const t =
    (await readState<{ jobId: number; createdAt: string; at: string }>("test"))?.value ?? null;
  if (t && Date.now() - Date.parse(t.createdAt) > TEST_KEEP_MS) {
    await clearTestState();
    return null;
  }
  return t;
}

/** Removes the test job from cron-job.org (it expires by itself, this only tidies up). */
export async function deleteTest(): Promise<void> {
  const t = await testState();
  if (!t) return;
  try {
    await cronApi("DELETE", `/jobs/${t.jobId}`);
  } catch (e) {
    // The job expires by itself after 10 minutes: a 404 means it is already gone.
    if (!(e instanceof Error && e.message.includes("(404)"))) throw e;
  }
  await clearTestState();
  await patchCache((list) => list.filter((j) => j.jobId !== t.jobId));
}

async function github(path: string) {
  const { ghToken } = settings();
  if (!ghToken) throw new Error("De Cloud-secret CRONJOB_GITHUB_TOKEN ontbreekt.");
  const res = await fetch(`https://api.github.com/repos/${REPO}${path}`, {
    headers: {
      Authorization: `Bearer ${ghToken}`,
      Accept: "application/vnd.github+json",
      "X-GitHub-Api-Version": "2022-11-28",
      "User-Agent": "gold-estates-planning",
    },
  });
  if (res.status === 401)
    throw new Error("GitHub weigert de sleutel (CRONJOB_GITHUB_TOKEN): verlopen of ingetrokken?");
  if (!res.ok) throw new Error(`GitHub gaf een fout (${res.status}).`);
  return {
    body: await res.json(),
    expires: res.headers.get("github-authentication-token-expiration"),
  };
}

/**
 * The latest runs started through workflow_dispatch (by cron-job.org or by hand) per workflow,
 * with their real outcome. Scheduled runs are left out: the night gate may have skipped them.
 */
export async function latestRuns(force = false): Promise<{
  runs: Record<string, RunInfo[]>;
  tokenExpires: string | null;
  fetchedAt: number;
}> {
  type Value = { runs: Record<string, RunInfo[]>; tokenExpires: string | null };
  const cached = await readState<Value>("gh_runs");
  if (!force && cached && Date.now() - cached.at < RUNS_CACHE_MS) {
    return { ...cached.value, fetchedAt: cached.at };
  }
  const runs: Record<string, RunInfo[]> = {};
  let tokenExpires: string | null = null;
  for (const w of [...TASKS.map((t) => t.workflow), TEST_WORKFLOW]) {
    const r = await github(`/actions/workflows/${w}/runs?event=workflow_dispatch&per_page=3`);
    tokenExpires = r.expires ?? tokenExpires;
    const list = (r.body as { workflow_runs?: Record<string, unknown>[] }).workflow_runs ?? [];
    runs[w] = list.map((x) => ({
      status: String(x["status"]),
      conclusion: (x["conclusion"] as string | null) ?? null,
      event: String(x["event"]),
      createdAt: String(x["created_at"]),
      url: String(x["html_url"]),
    }));
  }
  await writeState<Value>("gh_runs", { runs, tokenExpires });
  return { runs, tokenExpires, fetchedAt: Date.now() };
}
