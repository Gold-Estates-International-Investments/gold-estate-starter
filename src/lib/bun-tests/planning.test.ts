// @ts-nocheck: bun-only test (bun:test and mock.module have no types in this project).
/**
 * PMS → Planning (src/lib/pms/planning.server.ts) against a fake cron-job.org, GitHub and
 * database: the 15+ minute cache, the daily call budget, the Authorization header in every
 * job, night-only times and the test job. Run: bun test src/lib/bun-tests/planning.test.ts
 */
import { beforeEach, describe, expect, mock, test } from "bun:test";

const state = new Map<string, unknown>();
let calls = 0;
const LIMIT_SEEN: number[] = [];

function table(name: string) {
  const q = {
    _key: "",
    select: () => q,
    eq: (_c: string, v: string) => ((q._key = v), q),
    maybeSingle: async () => {
      if (name === "planning_state")
        return { data: state.has(q._key) ? { data: state.get(q._key) } : null };
      return { data: { calls } };
    },
    upsert: async (row: { key: string; data: unknown }) => (
      state.set(row.key, row.data),
      { error: null }
    ),
    delete: () => ({ eq: async (_c: string, v: string) => (state.delete(v), { error: null }) }),
  };
  return q;
}

mock.module("@/integrations/supabase/client.server", () => ({
  supabaseAdmin: {
    from: table,
    rpc: async (_fn: string, args: { _max: number }) => {
      LIMIT_SEEN.push(args._max);
      if (calls >= args._max) return { data: -1, error: null };
      calls += 1;
      return { data: calls, error: null };
    },
  },
}));

type Sent = { url: string; method: string; headers: Record<string, string>; body: unknown };
const sent: Sent[] = [];
let jobs: Record<string, unknown>[] = [];

globalThis.fetch = (async (input: string | URL, init?: RequestInit) => {
  const url = String(input);
  const method = init?.method ?? "GET";
  const headers = Object.fromEntries(new Headers(init?.headers).entries());
  const body = init?.body ? JSON.parse(String(init.body)) : undefined;
  sent.push({ url, method, headers, body });
  if (url.startsWith("https://api.cron-job.org/jobs") && method === "GET") {
    return new Response(JSON.stringify({ jobs, someFailed: false }));
  }
  if (url === "https://api.cron-job.org/jobs" && method === "PUT") {
    const id = 1000 + jobs.length;
    jobs.push({ jobId: id, ...body.job, lastStatus: 0, lastExecution: 0, nextExecution: null });
    return new Response(JSON.stringify({ jobId: id }));
  }
  if (url.startsWith("https://api.cron-job.org/jobs/")) return new Response("{}");
  if (url.startsWith("https://api.github.com/")) {
    return new Response(
      JSON.stringify({
        workflow_runs: [
          {
            status: "completed",
            conclusion: "success",
            event: "workflow_dispatch",
            created_at: "2026-12-08T03:13:05Z",
            html_url: "https://github.com/x/runs/1",
          },
        ],
      }),
      { headers: { "github-authentication-token-expiration": "2027-03-01 12:00:00 UTC" } },
    );
  }
  return new Response("not found", { status: 404 });
}) as typeof fetch;

process.env["CRONJOB_API_KEY"] = "cron-key-test";
process.env["CRONJOB_GITHUB_TOKEN"] = "github_pat_test";

const p = await import("@/lib/pms/planning.server");

beforeEach(() => {
  state.clear();
  sent.length = 0;
  jobs = [];
  calls = 0;
});

describe("planning", () => {
  test("job list is cached: a second view makes no new cron-job.org call", async () => {
    await p.cronJobs();
    await p.cronJobs();
    expect(sent.filter((s) => s.url.startsWith("https://api.cron-job.org")).length).toBe(1);
    expect(p.CACHE_MS).toBeGreaterThanOrEqual(15 * 60_000);
  });

  test("history is never fetched", async () => {
    await p.cronJobs();
    await p.createMissing();
    expect(sent.some((s) => s.url.includes("/history"))).toBe(false);
  });

  test("only tasks marked daytime (mails) run outside the night", () => {
    for (const t of p.TASKS) expect(t.daytime === true || p.isNightHour(t.hour)).toBe(true);
    expect(p.TASKS.filter((t) => t.daytime).map((t) => t.key)).toEqual([
      "weekly-mail",
      "daily-report",
      "partner-outreach",
      "social-comments",
    ]);
  });

  test("creates at most 4 jobs per click, each POSTing to GitHub with the token header", async () => {
    const r = await p.createMissing();
    expect(r.created.length).toBe(4);
    expect(r.left).toBe(p.TASKS.length - 4);
    const puts = sent.filter((s) => s.method === "PUT");
    expect(puts.length).toBe(4);
    for (const put of puts) {
      const job = (put.body as { job: Record<string, any> }).job;
      expect(job.requestMethod).toBe(1);
      expect(job.url).toMatch(
        /^https:\/\/api\.github\.com\/repos\/.+\/actions\/workflows\/.+\.yml\/dispatches$/,
      );
      expect(job.extendedData.headers.Authorization).toBe("Bearer github_pat_test");
      expect(JSON.parse(job.extendedData.body)).toEqual({ ref: "main" });
      expect(job.schedule.timezone).toBe("Europe/Brussels");
      expect(p.isNightHour(job.schedule.hours[0])).toBe(true);
    }
    // The cache now knows the new jobs, so the next click creates the rest without a GET.
    const before = sent.length;
    const r2 = await p.createMissing();
    expect(r2.created.length).toBe(Math.min(4, p.TASKS.length - 4));
    expect(sent.slice(before).some((s) => s.method === "GET")).toBe(false);
  }, 20_000);

  test("stops at the daily budget", async () => {
    calls = p.CALL_LIMIT;
    await expect(p.cronJobs()).rejects.toThrow(/Daglimiet/);
    expect(LIMIT_SEEN.at(-1)).toBe(p.CALL_LIMIT);
    expect(p.CALL_LIMIT).toBeLessThan(100);
  });

  test("refuses a daytime hour, keeps the days when moving the time", async () => {
    await p.createMissing();
    const blog = (await p.cronJobs()).jobs.find((j) => j.title.includes("Blogvernieuwing"))!;
    await expect(p.updateJob(blog.jobId, { hour: 14, minute: 0 })).rejects.toThrow(/nachts/);
    await p.updateJob(blog.jobId, { hour: 1, minute: 5 });
    const patch = sent.at(-1)!;
    expect(patch.method).toBe("PATCH");
    const sched = (patch.body as { job: { schedule: Record<string, unknown> } }).job.schedule;
    expect(sched).toMatchObject({
      hours: [1],
      minutes: [5],
      wdays: [1],
      mdays: [-1],
      months: [-1],
    });
  }, 20_000);

  test("test job: runs once, about 2 minutes ahead, on the harmless workflow", async () => {
    const r = await p.startTest();
    expect(r.at).toMatch(/^\d\d:\d\d$/);
    const put = sent.find((s) => s.method === "PUT")!;
    const job = (put.body as { job: Record<string, any> }).job;
    expect(job.url).toContain("/clock-test.yml/");
    expect(job.extendedData.headers.Authorization).toBe("Bearer github_pat_test");
    expect(job.schedule.expiresAt).toBeGreaterThan(20260000000000);
    expect(job.schedule.mdays.length).toBe(1);
    expect(await p.testState()).toMatchObject({ at: r.at });
  });

  test("GitHub results: real outcome with link, and the token expiry", async () => {
    const r = await p.latestRuns(true);
    expect(r.runs["write-blog.yml"]![0]).toMatchObject({
      conclusion: "success",
      url: "https://github.com/x/runs/1",
    });
    expect(r.tokenExpires).toBe("2027-03-01 12:00:00 UTC");
    expect(
      sent.every(
        (s) =>
          !s.url.startsWith("https://api.github.com") || s.url.includes("event=workflow_dispatch"),
      ),
    ).toBe(true);
  });

  test("token expiry: from GitHub's header; none for a token without expiry; warn a month before", () => {
    expect(p.tokenExpiry("2027-12-08 00:00:00 +0100")).toBe("2027-12-08T00:00:00+01:00");
    expect(p.tokenExpiry("2027-03-01 12:00:00 UTC")).toBe("2027-03-01T12:00:00Z");
    expect(p.tokenExpiry(null)).toBeNull();
    const exp = "2027-12-08T00:00:00+01:00";
    expect(p.tokenDaysLeft(exp, Date.parse("2027-11-01T12:00:00Z"))).toBeGreaterThan(
      p.TOKEN_WARN_DAYS,
    );
    expect(p.tokenDaysLeft(exp, Date.parse("2027-11-08T12:00:00Z"))).toBeLessThanOrEqual(
      p.TOKEN_WARN_DAYS,
    );
  });

  test("social planner is dispatched for real (its manual default is a dry run)", async () => {
    await p.createMissing();
    await p.createMissing();
    await p.createMissing();
    const bodies = sent
      .filter((s) => s.method === "PUT")
      .map((s) => (s.body as { job: { url: string; extendedData: { body: string } } }).job);
    const social = bodies.find((j) => j.url.includes("/social-plan.yml/"))!;
    expect(JSON.parse(social.extendedData.body)).toEqual({
      ref: "main",
      inputs: { dry_run: "no" },
    });
    const blog = bodies.find((j) => j.url.includes("/write-blog.yml/"))!;
    expect(JSON.parse(blog.extendedData.body)).toEqual({ ref: "main" });
  }, 30_000);

  test("next start worked out from the schedule, in Brussels time, without API calls", () => {
    const now = Date.parse("2026-12-07T15:00:00Z"); // Monday 16:00 Brussels
    const iso = (t: number | null) => new Date(t! * 1000).toISOString();
    const daily = { hours: [2], minutes: [41], wdays: [-1], mdays: [-1] };
    expect(iso(p.nextRun(daily, now))).toBe("2026-12-08T01:41:00.000Z");
    expect(iso(p.nextRun({ hours: [3], minutes: [37], wdays: [1], mdays: [-1] }, now))).toBe(
      "2026-12-14T02:37:00.000Z",
    );
    expect(iso(p.nextRun({ hours: [23], minutes: [41], wdays: [-1], mdays: [1, 15] }, now))).toBe(
      "2026-12-15T22:41:00.000Z",
    );
    // Summer time: 02:41 Brussels is 00:41 UTC.
    expect(iso(p.nextRun(daily, Date.parse("2027-07-01T12:00:00Z")))).toBe(
      "2027-07-02T00:41:00.000Z",
    );
    // cron-job.org's own prediction wins while it is in the future; a stale one is replaced.
    const job = {
      jobId: 1,
      enabled: true,
      title: "",
      url: "",
      lastStatus: 0,
      lastExecution: 0,
      schedule: { timezone: "Europe/Brussels", ...daily },
    };
    expect(p.nextStart({ ...job, nextExecution: 1_900_000_000 }, now)).toBe(1_900_000_000);
    expect(iso(p.nextStart({ ...job, nextExecution: 1_000 }, now))).toBe(
      "2026-12-08T01:41:00.000Z",
    );
    expect(iso(p.nextStart({ ...job, nextExecution: null }, now))).toBe("2026-12-08T01:41:00.000Z");
  });
});
