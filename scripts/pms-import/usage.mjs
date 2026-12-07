/**
 * What a run costs (PMS → Kosten, db/pms/083): counts the tokens of every Claude call of a
 * script and, when the script ends, saves the totals per model with the list price in dollars
 * (import action usage_save). Prices per million tokens (input / output / cache read / cache
 * write), web search per search; the Batch API costs half. Never stops a script: a failed save
 * is only logged.
 *
 *   import { trackUsage } from "./usage.mjs";
 *   const anthropic = trackUsage(new Anthropic({ … }), "blog-refresh");
 *   addUsage("property-texts", model, usage, { batch: true }); // for batch results
 */
const PRICE = {
  "claude-opus-5-5": { in: 4, out: 20, cache: 0.2, write: 5 },
  "claude-sonnet-5-5": { in: 2, out: 10, cache: 0.1, write: 2.5 },
  "claude-haiku-5-5": { in: 0.1, out: 0.5, cache: 0.01, write: 0.125 },
};
const WEB_SEARCH = 10 / 1000;

const totals = new Map();
let task = "other";
let flushed = false;

export function addUsage(name, model, u, { batch = false } = {}) {
  if (!u) return;
  const key = `${name}|${model}`;
  const t = totals.get(key) ?? {
    task: name,
    model,
    calls: 0,
    input_tokens: 0,
    output_tokens: 0,
    cache_read_tokens: 0,
    web_searches: 0,
    cost_usd: 0,
  };
  const p = PRICE[String(model).replace(/-\d{8}$/, "")] ?? PRICE["claude-opus-5-5"];
  const inT = u.input_tokens ?? 0;
  const outT = u.output_tokens ?? 0;
  const cacheR = u.cache_read_input_tokens ?? 0;
  const cacheW = u.cache_creation_input_tokens ?? 0;
  const web = u.server_tool_use?.web_search_requests ?? 0;
  const f = batch ? 0.5 : 1;
  t.calls += 1;
  t.input_tokens += inT + cacheW;
  t.output_tokens += outT;
  t.cache_read_tokens += cacheR;
  t.web_searches += web;
  t.cost_usd +=
    (f * (inT * p.in + outT * p.out + cacheR * p.cache + cacheW * p.write)) / 1e6 +
    web * WEB_SEARCH;
  totals.set(key, t);
}

async function flush() {
  if (flushed || !totals.size) return;
  flushed = true;
  const rows = [...totals.values()].map((t) => ({
    ...t,
    cost_usd: Math.round(t.cost_usd * 10000) / 10000,
  }));
  const sum = rows.reduce((s, r) => s + r.cost_usd, 0);
  console.log(
    `\nCost of this run: $${sum.toFixed(2)} (${rows
      .map((r) => `${r.model}: ${r.calls} calls, $${r.cost_usd.toFixed(2)}`)
      .join("; ")})`,
  );
  const site = (process.env.SITE_URL ?? "").replace(/\/$/, "");
  const token = process.env.IMPORT_TOKEN ?? "";
  if (!site || token.length < 24) return;
  try {
    const res = await fetch(`${site}/api/pms/import`, {
      method: "POST",
      headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
      body: JSON.stringify({
        action: "usage_save",
        rows,
        run: process.env.GITHUB_RUN_ID ?? null,
      }),
    });
    if (!res.ok) console.warn(`  cost not saved (${res.status})`);
  } catch (err) {
    console.warn(`  cost not saved (${err.message})`);
  }
}
process.on("beforeExit", () => {
  if (!flushed && totals.size) void flush();
});

/** Counts every call of this client (create, stream) under `name`. Returns the same client. */
export function trackUsage(anthropic, name) {
  task = name;
  const m = anthropic.messages;
  const create = m.create.bind(m);
  // Keep the SDK's APIPromise (stream() calls create(...).withResponse()): count on the side.
  // Streamed calls are counted once, in stream() below.
  m.create = (body, opts) => {
    const p = create(body, opts);
    if (!body?.stream) {
      p.then(
        (r) => {
          if (r && r.usage) addUsage(task, r.model ?? body.model, r.usage);
        },
        () => {},
      );
    }
    return p;
  };
  const stream = m.stream.bind(m);
  m.stream = (body, opts) => {
    const s = stream(body, opts);
    s.on("finalMessage", (msg) => addUsage(task, msg.model ?? body.model, msg.usage));
    return s;
  };
  return anthropic;
}

/** For scripts that end with process.exit(): save first. */
export const saveUsage = flush;
