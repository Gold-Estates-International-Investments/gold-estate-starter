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
 *
 * Monthly cap (Bruno, 17 Dec 2026): all Claude tasks together may cost at most
 * CLAUDE_MONTH_CAP_USD (default $100, the Max API credit; $439 in Dec 2026) per calendar month (Brussels), counted in PMS -> Kosten.
 * The spend so far is read once when a script starts; a call that would start past the cap
 * stops the script cleanly (exit 0, the work saved so far stays) and raises one alert in the
 * PMS ("Maandplafond Claude bereikt"). The first run of a new month clears it. A one-off big run
 * needs a higher CLAUDE_MONTH_CAP_USD (GitHub variable) on purpose.
 *
 * Own budget (17 Dec 2026, pillar pages): a workflow can set CLAUDE_BUDGET_USD with
 * CLAUDE_BUDGET_TASKS (comma list) and CLAUDE_TASK_NAME. Then this run is checked against that
 * budget for those tasks this month instead of the shared cap (used once, for the eight pillar
 * pages on Sonnet, ~$50, approved by Bruno on top of the $120).
 *
 * Prompt caching: a long system prompt (house style, brain) gets a cache mark, so the many
 * calls of one run (translations) read it at a tenth of the price instead of paying it again.
 */
import {
  SubscriptionAuth,
  SubscriptionLimit,
  batchesSubscription,
  callSubscription,
  streamSubscription,
  subscriptionOn,
} from "./subscription.mjs";

const PRICE = {
  "claude-opus-5-5": { in: 4, out: 20, cache: 0.2, write: 5 },
  "claude-sonnet-5-5": { in: 2, out: 10, cache: 0.1, write: 2.5 },
  "claude-haiku-5-5": { in: 0.1, out: 0.5, cache: 0.01, write: 0.125 },
};
const WEB_SEARCH = 10 / 1000;

const totals = new Map();
let task = "other";
let flushed = false;

const SITE = (process.env.SITE_URL ?? "").replace(/\/$/, "");
const TOKEN = process.env.IMPORT_TOKEN ?? "";
// Default cap (Bruno, 21 Dec 2026): the Max plan's API credit ($100/month) is linked to the org,
// so from January the API may spend that credit and no more. December 2026 had already spent
// ~$339 when the credit came: $439 lets the tasks use this month's $100 credit too.
const BRUSSELS_MONTH = new Date()
  .toLocaleString("sv-SE", { timeZone: "Europe/Brussels" })
  .slice(0, 7);
const MONTH_CAP =
  Number(process.env.CLAUDE_MONTH_CAP_USD) > 0
    ? Number(process.env.CLAUDE_MONTH_CAP_USD)
    : BRUSSELS_MONTH === "2026-12"
      ? 439
      : 100;
const OWN_TASKS = (process.env.CLAUDE_BUDGET_TASKS ?? "")
  .split(",")
  .map((t) => t.trim())
  .filter(Boolean);
const OWN = Number(process.env.CLAUDE_BUDGET_USD) > 0 && OWN_TASKS.length > 0;
const CAP = OWN ? Number(process.env.CLAUDE_BUDGET_USD) : MONTH_CAP;
const CAP_KEY = OWN ? `budget:claude-${OWN_TASKS[0]}` : "budget:claude-month";
const CAP_LABEL = OWN ? `eigen budget ${OWN_TASKS.join(", ")}` : "plafond";

async function pms(body) {
  if (!SITE || TOKEN.length < 24) return null;
  const res = await fetch(`${SITE}/api/pms/import`, {
    method: "POST",
    headers: { Authorization: `Bearer ${TOKEN}`, "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
  if (!res.ok) throw new Error(`${body.action}: ${res.status}`);
  return res.json();
}

/** What all tasks cost this month before this run; null when unknown (then no cap). */
const spentBefore = await pms(
  OWN ? { action: "usage_month", tasks: OWN_TASKS } : { action: "usage_month" },
)
  .then((r) => (r && Number.isFinite(Number(r.spent)) ? Number(r.spent) : null))
  .catch((err) => {
    console.warn(`  monthly cap: spend unknown (${err.message}), no cap this run`);
    return null;
  });
if (spentBefore !== null) {
  console.log(
    `Claude this month${OWN ? ` (${OWN_TASKS.join(", ")})` : ""}: $${spentBefore.toFixed(2)} of the $${CAP} ${OWN ? "budget" : "cap"}.`,
  );
  if (spentBefore < CAP) await pms({ action: "alert_resolve", key: CAP_KEY }).catch(() => {});
}

function runCost() {
  let sum = 0;
  for (const t of totals.values()) sum += t.cost_usd;
  return sum;
}

let stopping = false;
let stopError = null;
/**
 * A planned stop (monthly cap, or the Max subscription's usage limit): raises one PMS alert,
 * saves the usage so far and ends the script with exit 0 shortly after. Every later Claude call
 * throws the same error.
 */
function plannedStop({ key, title, detail, line, error }) {
  if (stopping) throw stopError;
  stopping = true;
  stopError = error;
  stopError.planned = true;
  // The error may end a script that does not catch it: the clean stop still finishes.
  // Reaching a limit is a planned stop, not a failed task (20 Dec: the nightly import was
  // reported as failed because its text step stopped on the cap). The limit has its own PMS
  // alert; the task itself ends green, unless another error happens.
  let otherError = false;
  const quiet = (e) => {
    if (e?.planned || /Monthly Claude cap|Claude subscription limit/.test(String(e?.message ?? e)))
      return;
    otherError = true;
    console.error(e);
    process.exit(1);
  };
  process.on("exit", (code) => {
    if (code !== 0 && !otherError) process.exitCode = 0;
  });
  process.on("uncaughtException", quiet);
  process.on("unhandledRejection", quiet);
  console.log(`\n${line}`);
  void (async () => {
    await pms({ action: "alert_raise", key, title, detail }).catch(() => {});
    await flush();
    process.exit(0);
  })();
  throw stopError;
}

/** Throws (and ends the script shortly after) once the monthly cap or a usage limit is reached. */
export function checkCap() {
  if (stopping) throw stopError;
  if (spentBefore === null) return;
  const spent = spentBefore + runCost();
  if (spent < CAP) return;
  plannedStop({
    key: CAP_KEY,
    title: OWN ? `Budget Claude bereikt (${OWN_TASKS.join(", ")})` : "Maandplafond Claude bereikt",
    detail: `De automatische Claude-taken${OWN ? ` (${OWN_TASKS.join(", ")})` : ""} kostten deze maand $${spent.toFixed(2)}, het ${CAP_LABEL} is $${CAP}. Ze staan stil tot de 1e van de volgende maand (taak ${task} stopte als eerste). Meer nodig? Zet de GitHub-variabele CLAUDE_MONTH_CAP_USD hoger.`,
    line: `Monthly cap reached: $${spent.toFixed(2)} of $${CAP}. Stopping; the rest waits for next month.`,
    error: new Error(`Monthly Claude cap of $${CAP} reached`),
  });
}

/**
 * The subscription token (`claude setup-token`) lasts one year: made 21 Dec 2026. From 14 days
 * before it ends, every run raises one alert (PMS banner, mail and WhatsApp once a day).
 * A new token: set the GitHub variable CLAUDE_TOKEN_EXPIRES to its end date (YYYY-MM-DD).
 */
function tokenExpiryCheck() {
  const end = Date.parse(process.env.CLAUDE_TOKEN_EXPIRES || "2027-12-21");
  if (!Number.isFinite(end)) return;
  const days = Math.ceil((end - Date.now()) / 864e5);
  if (days > 14) {
    pms({ action: "alert_resolve", key: "budget:claude-token-expiry" }).catch(() => {});
    return;
  }
  pms({
    action: "alert_raise",
    key: "budget:claude-token-expiry",
    title: `Token Claude-abonnement vervalt ${days > 0 ? `over ${days} dagen` : "nu"}`,
    detail:
      "Maak op de Mac een nieuwe token met `claude setup-token`, vervang het GitHub-secret CLAUDE_CODE_OAUTH_TOKEN en zet de GitHub-variabele CLAUDE_TOKEN_EXPIRES op de nieuwe einddatum. Anders vallen alle Claude-nachttaken stil.",
  }).catch(() => {});
}

/** The Max subscription's usage limit was hit: stop this run, the rest waits for the next night. */
function subscriptionLimitStop(err) {
  plannedStop({
    key: "budget:claude-subscription",
    title: "Limiet Claude-abonnement bereikt",
    detail: `De nachttaak ${task} stopte omdat de gebruikslimiet van het Claude Max-abonnement bereikt is (${err.message.slice(0, 160)}). Wat klaar was, is bewaard; de rest volgt de volgende nacht. Gebeurt dit vaak, dan loop je overdag sneller tegen je limiet: zeg het aan Claude.`,
    line: `Subscription usage limit reached in ${task}. Stopping; the rest waits for the next night.`,
    error: err,
  });
}

/** Puts a cache mark on a long string system prompt (no effect on short ones). */
function cacheSystem(body) {
  if (!body || typeof body.system !== "string" || body.system.length < 4000) return body;
  return {
    ...body,
    system: [{ type: "text", text: body.system, cache_control: { type: "ephemeral" } }],
  };
}

export function addUsage(name, model, u, { batch = false, cost, inputTokens, outputTokens } = {}) {
  if (!u && cost === undefined) return;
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
  if (String(model).startsWith("subscription:")) {
    // A call on the Claude Max subscription (subscription.mjs): no extra cost, tokens counted.
    cost = 0;
    inputTokens ??= u?.input_tokens ?? 0;
    outputTokens ??= u?.output_tokens ?? 0;
  }
  if (cost !== undefined) {
    // A call priced by its provider (OpenRouter reports the cost itself).
    t.calls += 1;
    t.input_tokens += inputTokens ?? 0;
    t.output_tokens += outputTokens ?? 0;
    t.cost_usd += Number(cost) || 0;
    totals.set(key, t);
    return;
  }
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
  try {
    await pms({ action: "usage_save", rows, run: process.env.GITHUB_RUN_ID ?? null });
  } catch (err) {
    console.warn(`  cost not saved (${err.message})`);
  }
}
process.on("beforeExit", () => {
  if (!flushed && totals.size) void flush();
});

/** Counts every call of this client (create, stream) under `name`. Returns the same client. */
export function trackUsage(anthropic, name) {
  task = process.env.CLAUDE_TASK_NAME || name;
  const m = anthropic.messages;
  if (subscriptionOn()) {
    // Bruno, 21 Dec 2026: every Claude call runs on the Max subscription (subscription.mjs).
    console.log(`Claude for ${task}: via the Max subscription (Claude Code), no API cost.`);
    pms({ action: "alert_resolve", key: "budget:claude-subscription" }).catch(() => {});
    pms({ action: "alert_resolve", key: "budget:claude-api-fallback" }).catch(() => {});
    tokenExpiryCheck();
    const onLimit = (err) => {
      if (err instanceof SubscriptionLimit) subscriptionLimitStop(err);
      if (err instanceof SubscriptionAuth)
        plannedStop({
          key: "budget:claude-token",
          title: "Token Claude-abonnement werkt niet",
          detail: `De nachttaak ${task} kon niet inloggen op het Claude Max-abonnement (${err.message.slice(0, 160)}). Alle Claude-taken staan stil tot er een nieuwe token is: op de Mac \`claude setup-token\`, daarna GitHub-secret CLAUDE_CODE_OAUTH_TOKEN vervangen.`,
          line: `Subscription token not accepted in ${task}. Stopping.`,
          error: err,
        });
      throw err;
    };
    m.create = async (body) => {
      checkCap();
      const msg = await callSubscription(body).catch(onLimit);
      addUsage(task, msg.model, msg.usage);
      return msg;
    };
    m.stream = (body) => {
      checkCap();
      const s = streamSubscription(body, (msg) => addUsage(task, msg.model, msg.usage));
      const final = s.finalMessage().catch(onLimit);
      final.catch(() => {});
      s.finalMessage = () => final;
      return s;
    };
    // Batch results are counted by the script itself (addUsage, free for subscription models).
    m.batches = batchesSubscription(checkCap);
    return anthropic;
  }
  if ((process.env.LLM_BACKEND ?? "").toLowerCase() !== "api")
    // Meant to run on the subscription, but there is no token: this run uses the paid API.
    pms({
      action: "alert_raise",
      key: "budget:claude-api-fallback",
      title: "Claude-taak liep via de betaalde API",
      detail: `De nachttaak ${task} vond geen abonnementstoken (GitHub-secret CLAUDE_CODE_OAUTH_TOKEN) en gebruikte de betaalde API. Dat kost geld (binnen het plafond van $${CAP}). Zet de token terug.`,
    }).catch(() => {});
  const create = m.create.bind(m);
  // Keep the SDK's APIPromise (stream() calls create(...).withResponse()): count on the side.
  // Streamed calls are counted once, in stream() below.
  m.create = (body, opts) => {
    checkCap();
    body = cacheSystem(body);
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
    checkCap();
    body = cacheSystem(body);
    const s = stream(body, opts);
    s.on("finalMessage", (msg) => addUsage(task, msg.model ?? body.model, msg.usage));
    return s;
  };
  // Batches: checked when one is sent (its cost is counted when it is collected).
  const b = m.batches;
  if (b?.create) {
    const bcreate = b.create.bind(b);
    b.create = (body, opts) => {
      checkCap();
      return bcreate(body, opts);
    };
  }
  return anthropic;
}

/** The task name calls are counted under (set by trackUsage). */
export const currentTask = () => task;

/** For scripts that end with process.exit(): save first. */
export const saveUsage = flush;
