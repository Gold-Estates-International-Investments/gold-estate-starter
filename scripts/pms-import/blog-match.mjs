/**
 * Blog articles: one job, old and new together (scripts blog-refresh.mjs and write-blog.mjs).
 *
 *  - Budget: both scripts share one monthly budget (BLOG_BUDGET_USD, default $30; while the
 *    Search Console top 50 is not yet refreshed BLOG_BUDGET_TOP50_USD, also $30 since the cost
 *    plan of 17 Dec 2026, within the $120 cap for all Claude tasks in usage.mjs). Costs
 *    come from PMS → Kosten (api_usage, tasks blog-refresh and write-blog).
 *  - Refresh first: a search opportunity (Google position 8–15) that an existing article is
 *    already found with goes to that article (it gets refreshed with that search in mind);
 *    only searches no article covers can become a new article.
 */
export const BLOG_TASKS = ["blog-refresh", "write-blog"];
/** Measured list prices (PMS → Kosten, Dec 2026): a refresh in 7 languages, a new article. */
export const COST_REFRESH = 2.5; // Sonnet since 17 Dec 2026 (was 4.5 on Opus)
export const COST_NEW = 3.5;

export function budgetFor(top50Left) {
  const n = (v, d) => (Number.isFinite(Number(v)) && Number(v) > 0 ? Number(v) : d);
  return top50Left > 0
    ? n(process.env.BLOG_BUDGET_TOP50_USD, 30)
    : n(process.env.BLOG_BUDGET_USD, 30);
}

/** Dollars left this month for the blog; never below 0. */
export async function budgetLeft(api, top50Left) {
  const cap = budgetFor(top50Left);
  const { spent } = await api({ action: "usage_month", tasks: BLOG_TASKS }).catch(() => ({
    spent: 0,
  }));
  return { cap, spent, left: Math.max(0, cap - spent) };
}

const norm = (q) =>
  String(q ?? "")
    .toLowerCase()
    .normalize("NFKD")
    .replace(/[̀-ͯ]/g, "")
    .replace(/[^a-z0-9]+/g, " ")
    .trim();

/**
 * Opportunities (guide_brief: { es: [{q, impressions, position}], ae: [...] }) that an online
 * article already gets impressions for. Returns Map(normalized query → { id, title, q }).
 * Only articles Google shows (impressions in the last 28 days) are looked up, at most `max`.
 */
export async function coveredOpportunities(api, opportunities, articles, max = 80) {
  const wanted = new Map();
  for (const m of Object.keys(opportunities ?? {}))
    for (const o of opportunities[m] ?? []) if (o?.q) wanted.set(norm(o.q), o.q);
  const out = new Map();
  if (!wanted.size) return out;
  const shown = articles
    .filter((a) => a.impressions > 0)
    .sort((a, b) => b.impressions - a.impressions)
    .slice(0, max);
  for (const a of shown) {
    const queries = await api({ action: "blog_gsc_queries", post_id: a.id }).catch(() => []);
    for (const q of queries) {
      const k = norm(q);
      if (wanted.has(k) && !out.has(k)) out.set(k, { id: a.id, title: a.title, q: wanted.get(k) });
    }
  }
  return out;
}
