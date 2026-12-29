#!/usr/bin/env node
/**
 * Blog writer: Claude writes new blog articles ("weetjes", practical articles) from what buyers
 * ask (Search Console, website leads, GOAT, HighLevel: the anonymous briefing of guide_brief),
 * checks the facts on official sources, writes the Dutch text and translates it into the other
 * six site languages. Every article is stored as a concept ("review") with a planned date and a
 * cover photo; an editor approves in PMS → Blog and it goes online by itself on its date.
 *
 *   MODE=regular   (weekly) fills the plan 3 weeks ahead: Monday, Wednesday and Friday 09:00
 *                  Brussels, never two articles on one day, at most MAX_PER_RUN (6) per run.
 *                  Spain or Dubai per article by the mix in PMS → Blog (default 60/40, counted
 *                  over 4 weeks with what is online or planned; src/lib/content-mix.ts).
 *   MODE=batch     a hand-made series of COUNT articles, one per free day from today
 *                  (LIVE_NOW > 0) or tomorrow; MARKET=ae / es, or mix (by the setting).
 *   DRY_RUN=1      only plans the topics (one Claude call) and prints the plan for 4 weeks:
 *                  per day the topic and market, with the Spain/Dubai share per week. Saves nothing.
 * Refresh first (blog-match.mjs): search opportunities an online article is already found with
 * are left to that article (blog-refresh.mjs refreshes it); only the others can become a new
 * article. Old and new articles share one monthly budget (BLOG_BUDGET_USD); MODE=batch is not
 * limited.
 * Env: SITE_URL, IMPORT_TOKEN, ANTHROPIC_API_KEY (opt. ANTHROPIC_WORKSPACE_ID).
 */
import { appendFileSync, mkdirSync, writeFileSync } from "node:fs";
import { HOUSE_STYLE } from "./house-style.mjs";
import Anthropic from "@anthropic-ai/sdk";
import { trackUsage } from "./usage.mjs";
import { budgetLeft, COST_NEW, coveredOpportunities } from "./blog-match.mjs";
import { subscriptionOn } from "./subscription.mjs";
import {
  blogSlots,
  brusselsDay,
  planMarkets,
  seriesSlots,
  shareOf,
  weekOf,
  windowCounts,
} from "../../src/lib/content-mix.ts";

const SITE_URL = (process.env.SITE_URL ?? "").replace(/\/$/, "");
const TOKEN = process.env.IMPORT_TOKEN ?? "";
if (!SITE_URL || TOKEN.length < 24) throw new Error("SITE_URL and IMPORT_TOKEN are required.");
const MODEL = "claude-opus-5-5";
const MODE = process.env.MODE === "batch" ? "batch" : "regular";
const DRY = process.env.DRY_RUN === "1";
const MAX_PER_RUN = Math.max(1, Math.min(12, Number(process.env.MAX_PER_RUN ?? 6)));
let COUNT = Math.max(1, Math.min(25, Number(process.env.COUNT ?? (MODE === "batch" ? 18 : 1))));
const LIVE_NOW = Math.max(0, Number(process.env.LIVE_NOW ?? 0));
const PARALLEL = 3;

const anthropic = trackUsage(
  new Anthropic({
    maxRetries: 6,
    ...(process.env.ANTHROPIC_WORKSPACE_ID
      ? { defaultHeaders: { "anthropic-workspace-id": process.env.ANTHROPIC_WORKSPACE_ID } }
      : {}),
  }),
  "write-blog",
);

async function api(body) {
  const res = await fetch(`${SITE_URL}/api/pms/import`, {
    method: "POST",
    headers: { Authorization: `Bearer ${TOKEN}`, "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
  const text = await res.text();
  if (!res.ok) throw new Error(`${body.action} failed (${res.status}): ${text.slice(0, 300)}`);
  return JSON.parse(text);
}
/** Saving an article: retried (the site may be restarting after a Publish); kept as a file on failure. */
async function saveArticle(body) {
  let last;
  for (let i = 0; i < 6; i++) {
    try {
      return await api(body);
    } catch (err) {
      last = err;
      await new Promise((r) => setTimeout(r, 30_000 * (i + 1)));
    }
  }
  mkdirSync("unsaved", { recursive: true });
  writeFileSync(`unsaved/${body.key}.json`, JSON.stringify(body));
  throw last;
}

const text = (msg) =>
  msg.content
    .filter((b) => b.type === "text")
    .map((b) => b.text)
    .join("");
function check(msg) {
  if (msg.stop_reason === "refusal") throw new Error("refusal");
  if (msg.stop_reason === "max_tokens") throw new Error("max_tokens");
  return msg;
}
const slugify = (s) =>
  s
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/ł/g, "l")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "")
    .slice(0, 80);

const today = new Date().toISOString().slice(0, 10);
const MONTH = new Date().toLocaleDateString("nl-NL", { month: "long", year: "numeric" });

const RULES = `You write for gold-estates.com. Gold Estates is a Belgian-run real estate company with offices in La Vila Joiosa (Spain) and Dubai (licensed with RERA). It helps buyers from Belgium and the Netherlands buy homes in Spain (Costa Blanca, Costa del Sol, Costa Cálida, Almería, Tenerife) and Dubai.
Rules for every text:
- Neutral Dutch that reads well in Flanders and the Netherlands; address the reader with "je". Friendly, expert, concrete; short paragraphs; useful examples.
- Use a figure (fee, percentage, threshold, amount, date, rule) only when an official or reputable source confirms it. If not verified, describe it without the number.
- Taxes at home (Belgium, Netherlands): general terms only and always advise a tax adviser.
- No promises of rental yield, price growth or visas; no "tax-free" marketing tone.
- Never mention commission rates of Gold Estates, promotions, other agencies, portals or competitors.${HOUSE_STYLE}`;

const MARKET = {
  ae: {
    name: "Dubai (United Arab Emirates)",
    topics: ["dubai"],
    sources:
      "Dubai Land Department (dubailand.gov.ae), RERA, Department of Economy and Tourism, u.ae, Federal Tax Authority, Dubai Statistics Center",
  },
  es: {
    name: "Spain (Costa Blanca, Costa del Sol, Costa Cálida, Almería, Tenerife)",
    topics: ["buying", "invest", "living", "regions"],
    sources:
      "Agencia Tributaria, registradores.org, notariado.org, INE, regional governments, town halls, Banco de España",
  },
};

// ── 1. plan the topics ───────────────────────────────────────────────────────────────────

const planSchema = {
  type: "object",
  properties: {
    articles: {
      type: "array",
      items: {
        type: "object",
        properties: {
          key: { type: "string" },
          market: { type: "string", enum: ["ae", "es"] },
          topic: { type: "string", enum: ["dubai", "buying", "invest", "living", "regions"] },
          title_nl: { type: "string" },
          angle: { type: "string" },
          outline: { type: "array", items: { type: "string" } },
          research: { type: "array", items: { type: "string" } },
          coverQuery: { type: "string" },
        },
        required: [
          "key",
          "market",
          "topic",
          "title_nl",
          "angle",
          "outline",
          "research",
          "coverQuery",
        ],
        additionalProperties: false,
      },
    },
  },
  required: ["articles"],
  additionalProperties: false,
};

async function plan(brief, markets, need, extra) {
  const data = Object.fromEntries(
    markets.map((m) => [
      m,
      {
        searchQuestions: brief.questions[m],
        searchOpportunities_pos8to15: brief.opportunities[m],
        topSearchQueries: brief.topQueries[m],
        buyerMessages: brief.messages[m],
      },
    ]),
  );
  const msg = check(
    await anthropic.messages
      .stream({
        model: MODEL,
        max_tokens: 16000,
        thinking: { type: "adaptive" },
        output_config: { effort: "high", format: { type: "json_schema", schema: planSchema } },
        system: `${RULES}\n\nYou are the editor who plans new blog articles.`,
        messages: [
          {
            role: "user",
            content: `${process.env.TOPICS ? `Plan exactly these ${COUNT} articles, with these Dutch titles (keep the titles):\n${process.env.TOPICS}\n\n` : ""}Plan ${COUNT} new blog article(s) for our buyers: ${markets.map((m) => `exactly ${need[m]} about ${MARKET[m].name} (market "${m}")`).join(" and ")}. Today is ${today}.
Blog articles are shorter and lighter than our guides (900-1400 words): practical "weetjes", one clear question answered well, a neighbourhood or town portrait, a cost example, a comparison, a common mistake, a process step explained, life on the spot. Base the choice on what people really ask (the briefing below) and on what Belgian and Dutch buyers search for.
Each must be clearly different from every existing blog title and guide (no overlap in main subject: when an existing article already answers the question, leave it, that article gets refreshed instead) and from each other; mix the kinds of article and the places.
key: English lowercase-words-with-hyphens, unique. topic: "dubai" for Dubai, else buying/invest/living/regions. research: the facts to verify. coverQuery: 3-5 English words for a stock photo.

BRIEFING (JSON):
${JSON.stringify(data, null, 1)}

EXISTING BLOG TITLES:
${brief.blogTitles.join("\n")}

EXISTING GUIDES:
${brief.existingGuides.map((g) => g.title).join("\n")}${extra}`,
          },
        ],
      })
      .finalMessage(),
  );
  return JSON.parse(text(msg)).articles.slice(0, COUNT);
}

// ── 2. research ──────────────────────────────────────────────────────────────────────────

async function research(a) {
  const messages = [
    {
      role: "user",
      content: `We are writing a Dutch blog article "${a.title_nl}" (${MARKET[a.market].name}).
Angle: ${a.angle}
Sections: ${a.outline.join(" | ")}
Research these points on current official or reputable sources (prefer: ${MARKET[a.market].sources}; Belgian and Dutch tax: FOD Financiën, Belastingdienst):
${a.research.map((r) => `- ${r}`).join("\n")}
Write research notes in English: per point the verified facts and figures with source title and full URL. Say plainly what you could NOT verify. Today is ${today}.`,
    },
  ];
  const tools = [
    { type: "web_search_20260209", name: "web_search", max_uses: 8 },
    { type: "web_fetch_20260209", name: "web_fetch", max_uses: 8 },
  ];
  const parts = [];
  let msg;
  for (let i = 0; i < 6; i++) {
    msg = await anthropic.messages
      .stream({
        model: MODEL,
        max_tokens: 24000,
        thinking: { type: "adaptive" },
        output_config: { effort: "high" },
        system: "You are a careful researcher. Only report what the sources say.",
        tools,
        messages,
      })
      .finalMessage();
    parts.push(...msg.content);
    if (msg.stop_reason !== "pause_turn") break;
    if (messages.at(-1).role === "assistant") messages.pop();
    messages.push({ role: "assistant", content: [...parts] });
  }
  check(msg);
  if (msg.stop_reason === "pause_turn") throw new Error("research did not finish");
  return text({ content: parts }).trim();
}

// ── 3. write the Dutch article ───────────────────────────────────────────────────────────

const articleSchema = {
  type: "object",
  properties: {
    title: { type: "string" },
    excerpt: { type: "string" },
    html: { type: "string" },
  },
  required: ["title", "excerpt", "html"],
  additionalProperties: false,
};

async function write(a, notes) {
  const msg = check(
    await anthropic.messages
      .stream({
        model: MODEL,
        max_tokens: 24000,
        thinking: { type: "adaptive" },
        output_config: { effort: "high", format: { type: "json_schema", schema: articleSchema } },
        system: RULES,
        messages: [
          {
            role: "user",
            content: `Write the Dutch blog article "${a.title_nl}".
Angle: ${a.angle}
Planned sections: ${a.outline.join(" | ")}
- html: an engaging intro <p> (the answer or the point in the first two sentences), then <h2> sections with <p>, <ul><li>, <strong>; 900-1400 words. Concrete: examples, small calculations with verified figures, what a Belgian or Dutch buyer should do.
- Use ONLY the facts and figures in the research notes; leave out what could not be verified.
- Where useful, one sentence referring to our guides (e.g. "Lees ook onze gids over kosten en belastingen in Dubai"), without links.
- If you used figures: end with <h2>Bronnen</h2> and a <ul> of sources (<a href="URL">title</a>), and <p>Stand: ${MONTH}.</p>
- title: clear and searchable, max 70 characters; excerpt: 1-2 sentences.

RESEARCH NOTES:
${notes}`,
          },
        ],
      })
      .finalMessage(),
  );
  const out = JSON.parse(text(msg));
  if (out.html.replace(/<[^>]+>/g, " ").split(/\s+/).length < 600)
    throw new Error("article too short");
  return out;
}

// ── 4. translate ─────────────────────────────────────────────────────────────────────────

const LANGS = {
  "nl-be":
    "Belgian Dutch (Flemish). Stay close to the Dutch source; use Flemish word choice where it differs (gsm, raadgever, appartement).",
  en: "English (international, British spelling)",
  fr: "French (for Belgian and French readers)",
  es: "Spanish (Spain)",
  de: "German",
  pl: "Polish",
};

async function translate(src, lang) {
  const msg = check(
    await anthropic.messages
      .stream({
        model: MODEL,
        max_tokens: 24000,
        output_config: { effort: "medium", format: { type: "json_schema", schema: articleSchema } },
        system: `You translate blog articles of Gold Estates faithfully and naturally. Keep every fact, number, name and the HTML exactly (translate only text; keep href unchanged). Spanish and Emirati legal terms (NIE, escritura, arras, nota simple, ITP, IVA, AJD, IBI, plusvalía, DLD, RERA, Oqood, Ejari) stay as they are. Title max 70 characters. Never mention competitors, commissions or promotions.`,
        messages: [
          {
            role: "user",
            content: `Translate from Dutch into ${LANGS[lang]}.\n\n${JSON.stringify(src)}`,
          },
        ],
      })
      .finalMessage(),
  );
  return JSON.parse(text(msg));
}

// ── when and which market ────────────────────────────────────────────────────────────

const brief = await api({ action: "guide_brief" });
// Refresh first: searches an online article is already found with are left to that article
// (blog-refresh.mjs refreshes it for them); only the other searches can become a new article.
const signal = await api({ action: "blog_signal_candidates" }).catch(() => ({ articles: [] }));
const covered = await coveredOpportunities(api, brief.opportunities, signal.articles ?? []);
if (covered.size) {
  const key = (q) =>
    String(q ?? "")
      .toLowerCase()
      .normalize("NFKD")
      .replace(/[\u0300-\u036f]/g, "")
      .replace(/[^a-z0-9]+/g, " ")
      .trim();
  for (const m of Object.keys(brief.opportunities ?? {}))
    brief.opportunities[m] = (brief.opportunities[m] ?? []).filter((o) => !covered.has(key(o.q)));
  console.log(
    `${covered.size} search opportunit(y/ies) already covered by an article: left to the refresh.`,
  );
}
const coveredNote = covered.size
  ? `

ALREADY COVERED (an existing article is found with these searches and will be refreshed for them; do NOT plan a new article on these subjects):
${[...covered.values()].map((c) => `- "${c.q}" → ${c.title}`).join("\n")}`
  : "";
// Never two articles on one day: older plans may still have them (moved before planning).
if (!DRY) {
  const fix = await api({ action: "blog_fix_doubles" }).catch((err) => {
    console.warn(`blog_fix_doubles not available (${err.message.slice(0, 120)})`);
    return { moves: [] };
  });
  for (const m of fix.moves)
    console.log(`  article ${m.id}: ${m.from} → ${m.to} (was a second article that day)`);
}
const cp = await api({ action: "content_plan" });
const articlesNow = cp.posts.filter((p) => p.kind === "article");
const takenDays = articlesNow.map((p) => brusselsDay(p.at));

let slots;
if (MODE === "batch") {
  const start = brusselsDay(new Date(Date.now() + (LIVE_NOW > 0 ? 0 : 864e5)).toISOString());
  slots = seriesSlots(start, COUNT, takenDays);
} else {
  // Regular: the free Monday/Wednesday/Friday in the coming 3 weeks (4 weeks in a test).
  slots = blogSlots(cp.now, takenDays, DRY ? 28 : 21);
  if (!DRY) slots = slots.slice(0, MAX_PER_RUN);
}
const fixed = MODE === "batch" && ["ae", "es"].includes(process.env.MARKET);
const slotMarkets = fixed
  ? slots.map(() => process.env.MARKET)
  : planMarkets(articlesNow, slots, cp.esPct);
// One monthly budget for old and new articles together (blog-match.mjs); a hand-made batch
// (MODE=batch) is Bruno's own choice and is not limited.
const refreshTodo = await api({ action: "blog_refresh_candidates" }).catch(() => ({ list: [] }));
const top50Left = (refreshTodo.list ?? []).filter((c) => c.rank && c.rank <= 50).length;
const budget = await budgetLeft(api, top50Left);
console.log(
  `Blog budget this month: $${budget.spent.toFixed(2)} of $${budget.cap} used (old and new articles together).`,
);
// On the Max subscription an article costs nothing extra (as in blog-refresh.mjs): no budget
// stop (29 Dec 2026, Bruno: the content machine may never stand still).
if (MODE !== "batch" && !DRY && !subscriptionOn()) {
  const affordable = Math.floor(budget.left / COST_NEW);
  if (affordable < slots.length) {
    console.log(`Budget: ${affordable} of ${slots.length} free day(s) get an article this week.`);
    slots = slots.slice(0, affordable);
    slotMarkets.splice(affordable);
  }
}
COUNT = slots.length;
if (!COUNT) {
  console.log(
    "The plan is filled 3 weeks ahead (or the monthly blog budget is used): nothing to write.",
  );
  process.exit(0);
}
const need = { es: 0, ae: 0 };
for (const m of slotMarkets) need[m] += 1;
const markets = ["es", "ae"].filter((m) => need[m] > 0);

// Spain: spread over the regions where the searches and the homes are; topics first from the
// weekly "Wat maken we?" list (PMS → SEO) and the Search Console queries in the briefing.
const seo = await api({ action: "seo_summary", limit: 10 }).catch(() => null);
const ideas = (seo?.recentIdeas ?? []).flatMap((w) => w.items ?? []).slice(0, 20);
const recentEs = articlesNow
  .filter((p) => p.market === "es")
  .map((p) => p.title)
  .slice(-12);
const extra = `

"WAT MAKEN WE?" (our weekly SEO list; prefer these topics when they fit the market):
${ideas.map((i) => `- ${i.title} (${i.format}, keyword "${i.keyword}", ${i.language})`).join("\n") || "(none)"}
${
  need.es
    ? `
SPAIN: spread the Spanish articles over the regions where people search and where our homes are (Costa Blanca Noord, Costa Blanca Zuid, Costa Cálida, Costa del Sol, Costa de Almería, Tenerife / Canary Islands); never two Spanish articles about the same region in this plan unless there are more articles than regions. Homes per region now: ${JSON.stringify(cp.spainRegions)}. Spanish articles of the last weeks (pick other regions or subjects): ${recentEs.join(" | ") || "none"}.`
    : ""
}`;

const planned = await plan(brief, markets, need, extra + coveredNote);
// Each slot gets an article of its market (in the order Claude gave them).
const pool = {
  es: planned.filter((p) => p.market === "es"),
  ae: planned.filter((p) => p.market === "ae"),
};
const plans = [];
const when = [];
slots.forEach((at, i) => {
  const a = pool[slotMarkets[i]].shift() ?? pool.es.shift() ?? pool.ae.shift();
  if (a) {
    plans.push(a);
    when.push(at);
  }
});
const dateFor = (i) => when[i];
console.log(
  `${plans.length} article(s) planned (Spain ${cp.esPct}% / Dubai ${100 - cp.esPct}%):\n${plans.map((p, i) => `  ${dateFor(i).slice(0, 10)} ${p.market === "ae" ? "Dubai " : "Spanje"} ${p.title_nl}`).join("\n")}`,
);

if (DRY) {
  // The 4-week view: what is online or planned plus this plan, per day and per week.
  const rows = [
    ...articlesNow
      .filter((p) => Date.parse(p.at) > Date.now() - 864e5)
      .map((p) => ({
        at: p.at,
        market: p.market,
        title: p.title,
        note: p.status === "review" ? "wacht op goedkeuring" : "goedgekeurd",
      })),
    ...plans.map((p, i) => ({
      at: dateFor(i),
      market: p.market,
      title: p.title_nl,
      note: "nieuw (proef)",
    })),
  ]
    .filter((r) => Date.parse(r.at) < Date.now() + 29 * 864e5)
    .sort((a, b) => Date.parse(a.at) - Date.parse(b.at));
  const out = [
    `## Blog writer – proefrun (${today}), Spanje ${cp.esPct}% / Dubai ${100 - cp.esPct}%`,
    "",
    "| Dag | Markt | Onderwerp | Status |",
    "|---|---|---|---|",
  ];
  for (const r of rows)
    out.push(
      `| ${brusselsDay(r.at)} | ${r.market === "ae" ? "Dubai" : "Spanje"} | ${r.title} | ${r.note} |`,
    );
  const weeks = [...new Set(rows.map((r) => weekOf(r.at)))];
  out.push("", "| Week van | Spanje | Dubai | Aandeel Spanje |", "|---|---|---|---|");
  for (const w of weeks) {
    const c = { es: 0, ae: 0 };
    for (const r of rows) if (weekOf(r.at) === w) c[r.market] += 1;
    out.push(`| ${w} | ${c.es} | ${c.ae} | ${shareOf(c)}% |`);
  }
  const all = { es: 0, ae: 0 };
  for (const r of rows) all[r.market] += 1;
  out.push(`| **totaal** | ${all.es} | ${all.ae} | ${shareOf(all)}% |`);
  const end = new Date(Date.now() + 28 * 864e5).toISOString();
  const win = windowCounts(
    [...articlesNow, ...plans.map((p, i) => ({ at: dateFor(i), market: p.market }))],
    end,
  );
  out.push(
    "",
    `Lopende 4 weken tot ${end.slice(0, 10)} (met wat online staat): ${shareOf(win)}% Spanje.`,
  );
  const doubles = Object.entries(
    rows.reduce((m, r) => ((m[brusselsDay(r.at)] = (m[brusselsDay(r.at)] ?? 0) + 1), m), {}),
  ).filter(([, n]) => n > 1);
  out.push(
    doubles.length
      ? `Dagen met 2+ artikels: ${doubles.map(([d]) => d).join(", ")}`
      : "Geen dag met 2 nieuwe artikels.",
  );
  console.log(`\n${out.join("\n")}`);
  if (process.env.GITHUB_STEP_SUMMARY)
    appendFileSync(process.env.GITHUB_STEP_SUMMARY, out.join("\n") + "\n");
  process.exit(0);
}

const summary = [`## Blog writer (${today}, ${MODE})`, ""];
let failed = 0;
for (let i = 0; i < plans.length; i += PARALLEL) {
  await Promise.all(
    plans.slice(i, i + PARALLEL).map(async (a, j) => {
      const n = i + j;
      try {
        const notes = await research(a);
        const nl = await write(a, notes);
        const translations = [{ locale: "nl", ...nl, slug: slugify(nl.title) }];
        const done = await Promise.allSettled(Object.keys(LANGS).map((l) => translate(nl, l)));
        done.forEach((r, k) => {
          const l = Object.keys(LANGS)[k];
          if (r.status === "fulfilled")
            translations.push({ locale: l, ...r.value, slug: slugify(r.value.title) });
          else console.warn(`  ${a.key} ${l}: not translated (${r.reason?.message ?? r.reason})`);
        });
        const publishAt = dateFor(n);
        const res = await saveArticle({
          action: "article_upsert",
          key: slugify(a.key).slice(0, 80) || `article-${today}-${n}`,
          // The market decides the topic, so the mix counts it right (Dubai = topic "dubai").
          topic: a.market === "ae" ? "dubai" : a.topic === "dubai" ? "regions" : a.topic,
          coverQuery: a.coverQuery.slice(0, 80),
          publishAt,
          translations,
        });
        console.log(
          `#${res.id} ${nl.title} — ${translations.length} languages, planned ${publishAt.slice(0, 10)}`,
        );
        summary.push(
          `- **${nl.title}** (#${res.id}, ${translations.length} talen, gepland ${publishAt.slice(0, 10)})`,
        );
      } catch (err) {
        failed += 1;
        console.error(`${a.title_nl}: not written (${err.message})`);
        summary.push(`- ${a.title_nl}: niet geschreven (${err.message})`);
      }
    }),
  );
}
summary.push("", "Te keuren in PMS → Blog → Nieuwe artikels klaar (status: review).");
if (process.env.GITHUB_STEP_SUMMARY)
  appendFileSync(process.env.GITHUB_STEP_SUMMARY, summary.join("\n") + "\n");
if (failed === plans.length) process.exitCode = 1;
