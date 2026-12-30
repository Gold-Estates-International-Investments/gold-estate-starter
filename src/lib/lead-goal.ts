/**
 * Bruno's goal for ORGANIC website leads (organic = the visitor came from Google, Bing or an AI
 * assistant; ads do not count). 30 Dec 2026 he set it as a staircase: 20 in January 2027, 30-35 in
 * February, 50 in March and 60+ from April, then keep scaling. One place for the PMS home, the
 * SEO dashboard, the daily report and the weekly SEO actions.
 */
export const LEAD_GOAL_STEPS: ReadonlyArray<readonly [month: string, target: number]> = [
  ["2027-01", 20],
  ["2027-02", 35],
  ["2027-03", 50],
  ["2027-04", 60],
];

/** The final step (60 a month) and the month it should be reached. */
export const LEAD_GOAL = 60;
export const LEAD_GOAL_DEADLINE = "2027-04-30";
export const ORGANIC_TAGS = ["source-google", "source-bing", "source-ai"];

/** The organic-lead target for the month of `date` (yyyy-mm-dd or a Date); before January the first step. */
export function goalFor(date: string | Date = new Date()): number {
  const ym = (typeof date === "string" ? date : date.toISOString()).slice(0, 7);
  let target = LEAD_GOAL_STEPS[0]?.[1] ?? LEAD_GOAL;
  for (const [m, t] of LEAD_GOAL_STEPS) if (ym >= m) target = t;
  return target;
}

/** "jan 20 · feb 35 · mrt 50 · apr 60+" for labels. */
export const LEAD_GOAL_LADDER = "jan 20 · feb 35 · mrt 50 · apr 60+";
