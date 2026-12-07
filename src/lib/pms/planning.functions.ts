/**
 * Server functions for PMS → Planning (docs/planning.md). Admins only. The logic and the
 * secrets stay in ./planning.server.ts; this file only declares the RPCs.
 */
import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";

async function assertPlanningAdmin(userId: string) {
  const { userAccess } = await import("./access.server");
  const { roles, active } = await userAccess(userId);
  if (!roles.includes("admin") || !active) throw new Error("Alleen beheerders zien de planning.");
}

export interface PlanningRow {
  key: string;
  label: string;
  workflow: string;
  when: string;
  defaultTime: string;
  job: {
    jobId: number;
    enabled: boolean;
    time: string;
    lastStatus: number;
    lastExecution: number;
    nextExecution: number | null;
  } | null;
  runs: { status: string; conclusion: string | null; createdAt: string; url: string }[];
}

export interface PlanningView {
  configured: { cronKey: boolean; ghToken: boolean };
  rows: PlanningRow[];
  jobsFetchedAt: number | null;
  runsFetchedAt: number | null;
  cacheMinutes: number;
  callsToday: number;
  callLimit: number;
  tokenExpires: string | null;
  tokenDaysLeft: number | null;
  tokenWarning: boolean;
  test: { at: string; createdAt: string; jobId: number } | null;
  testRuns: { status: string; conclusion: string | null; createdAt: string; url: string }[];
  error: string | null;
}

const hm = (h: number, m: number) => `${String(h).padStart(2, "0")}:${String(m).padStart(2, "0")}`;

export const getPlanning = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .validator((data) => z.object({ refreshRuns: z.boolean().optional() }).parse(data ?? {}))
  .handler(async ({ data, context }): Promise<PlanningView> => {
    await assertPlanningAdmin(context.userId);
    const p = await import("./planning.server");
    const s = p.settings();
    const view: PlanningView = {
      configured: { cronKey: !!s.cronKey, ghToken: !!s.ghToken },
      rows: [],
      jobsFetchedAt: null,
      runsFetchedAt: null,
      cacheMinutes: p.CACHE_MS / 60_000,
      callsToday: 0,
      callLimit: p.CALL_LIMIT,
      tokenExpires: null,
      tokenDaysLeft: null,
      tokenWarning: false,
      test: null,
      testRuns: [],
      error: null,
    };
    let jobs: Awaited<ReturnType<typeof p.cronJobs>>["jobs"] = [];
    let runs: Record<string, PlanningRow["runs"]> = {};
    try {
      view.callsToday = await p.callsToday();
      view.test = await p.testState();
      if (s.cronKey) {
        const j = await p.cronJobs();
        jobs = j.jobs;
        view.jobsFetchedAt = j.fetchedAt;
      }
      if (s.ghToken) {
        const r = await p.latestRuns(!!data.refreshRuns);
        runs = r.runs;
        view.runsFetchedAt = r.fetchedAt;
        view.tokenExpires = p.tokenExpiry(r.tokenExpires);
        view.testRuns = r.runs[p.TEST_WORKFLOW] ?? [];
      }
      view.callsToday = await p.callsToday();
    } catch (e) {
      view.error = e instanceof Error ? e.message : String(e);
    }
    view.tokenDaysLeft = view.tokenExpires ? p.tokenDaysLeft(view.tokenExpires) : null;
    view.tokenWarning = view.tokenDaysLeft !== null && view.tokenDaysLeft <= p.TOKEN_WARN_DAYS;
    view.rows = p.TASKS.map((t) => {
      const j = p.jobForTask(jobs, t);
      return {
        key: t.key,
        label: t.label,
        workflow: t.workflow,
        when: t.when,
        defaultTime: hm(t.hour, t.minute),
        job: j
          ? {
              jobId: j.jobId,
              enabled: j.enabled,
              time: hm(j.schedule.hours[0] ?? 0, j.schedule.minutes[0] ?? 0),
              lastStatus: j.lastStatus,
              lastExecution: j.lastExecution,
              nextExecution: j.nextExecution,
            }
          : null,
        runs: runs[t.workflow] ?? [],
      };
    });
    return view;
  });

export const createPlanningJobs = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    await assertPlanningAdmin(context.userId);
    const p = await import("./planning.server");
    return p.createMissing();
  });

export const updatePlanningJob = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .validator((data) =>
    z
      .object({
        jobId: z.number().int().positive(),
        enabled: z.boolean().optional(),
        hour: z.number().int().min(0).max(23).optional(),
        minute: z.number().int().min(0).max(59).optional(),
      })
      .parse(data),
  )
  .handler(async ({ data, context }) => {
    await assertPlanningAdmin(context.userId);
    const p = await import("./planning.server");
    await p.updateJob(data.jobId, data);
    return { ok: true };
  });

export const startPlanningTest = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    await assertPlanningAdmin(context.userId);
    const p = await import("./planning.server");
    return p.startTest();
  });

export const deletePlanningTest = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    await assertPlanningAdmin(context.userId);
    const p = await import("./planning.server");
    await p.deleteTest();
    return { ok: true };
  });

export const renewPlanningToken = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    await assertPlanningAdmin(context.userId);
    const p = await import("./planning.server");
    return { jobs: await p.renewToken() };
  });
