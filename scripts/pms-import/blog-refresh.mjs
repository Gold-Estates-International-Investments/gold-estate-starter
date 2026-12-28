#!/usr/bin/env node
/**
 * Blog articles, the refresh part (db/pms/072, 080; one job with write-blog.mjs, one monthly
 * budget in blog-match.mjs, one line in PMS → Kosten).
 *  - Phase 1: every week the 10 best articles not yet refreshed in the Search Console top 50
 *    (clicks and impressions, old addresses included). Nothing else is added.
 *  - Phase 2, when the top 50 is done: at most SIGNAL_COUNT (4) a week, only with a reason:
 *    the article lost clicks or positions (last 28 days vs the 28 before), a search
 *    opportunity (position 8–15) it is already found with (refresh instead of a new article),
 *    or it was not updated for a year while Google still shows it. Never twice in 90 days.
 *  - Budget: BLOG_BUDGET_USD a month ($60; $180 while the top 50 runs), old and new together.
 * Per article: facts checked against current official sources, an answer at the top, clear
 * headings, 3-5 questions and answers (FAQPage), links to our region pages, guides and homes,
 * the same address, subject and search words; then translated into every language it has. The
 * new versions wait in PMS → Blog ("Bijgewerkte artikels te keuren", with "Waarom nu");
 * nothing changes on the site until an editor approves. GitHub Action "Blog refresh".
 * Env: SITE_URL, IMPORT_TOKEN, ANTHROPIC_API_KEY (opt. ANTHROPIC_WORKSPACE_ID), COUNT (10),
 *      SIGNAL_COUNT (4), BLOG_BUDGET_USD (60), BLOG_BUDGET_TOP50_USD (180).
 */
import { appendFileSync, mkdirSync, writeFileSync } from "node:fs";
import { HOUSE_STYLE } from "./house-style.mjs";
import Anthropic from "@anthropic-ai/sdk";
import { trackUsage } from "./usage.mjs";
import { subscriptionOn } from "./subscription.mjs";
import { translatorFor } from "./translator.mjs";
import { budgetLeft, COST_REFRESH, coveredOpportunities } from "./blog-match.mjs";

const SITE_URL = (process.env.SITE_URL ?? "").replace(/\/$/, "");
const TOKEN = process.env.IMPORT_TOKEN ?? "";
if (!SITE_URL || TOKEN.length < 24) throw new Error("SITE_URL and IMPORT_TOKEN are required.");
const MODEL = "claude-sonnet-5-5"; // Sonnet since 17 Dec 2026 (cost plan; was Opus)
const COUNT = Math.max(1, Math.min(20, Number(process.env.COUNT ?? 10)));
// After the top 50: at most this many refreshes a week (each needs a reason).
const SIGNAL_COUNT = Math.max(1, Math.min(10, Number(process.env.SIGNAL_COUNT ?? 4)));
// Hand-picked articles (e.g. poor old translations, translation-check.mjs): these ids, in this
// order, instead of the weekly choice. 22 Dec 2026.
const FORCED = (process.env.IDS ?? "")
  .split(/[\s,]+/)
  .map(Number)
  .filter((n) => Number.isInteger(n) && n > 0)
  .slice(0, COUNT);
// The texts as they were before the refresh, one JSON file per article (a GitHub artifact), so
// an approved refresh can always be undone.
const BACKUP_DIR = process.env.BACKUP_DIR ?? "";

const anthropic = trackUsage(
  new Anthropic({
    maxRetries: 6,
    ...(process.env.ANTHROPIC_WORKSPACE_ID
      ? { defaultHeaders: { "anthropic-workspace-id": process.env.ANTHROPIC_WORKSPACE_ID } }
      : {}),
  }),
  "blog-refresh",
);
// Translations: OpenRouter when OPENROUTER_API_KEY + LLM_TRANSLATOR are set, else Claude.
const translator = translatorFor(anthropic);

async function api(body) {
  // A database statement timeout means another night task keeps the database busy (28 Dec
  // 2026: blog_signal_candidates at 00:33): wait a minute or two and try again.
  for (let i = 0; ; i++) {
    const res = await fetch(`${SITE_URL}/api/pms/import`, {
      method: "POST",
      headers: { Authorization: `Bearer ${TOKEN}`, "Content-Type": "application/json" },
      body: JSON.stringify(body),
    });
    const text = await res.text();
    if (res.ok) return JSON.parse(text);
    if (i < 2 && /statement timeout/i.test(text)) {
      console.log(`  ${body.action}: database busy, retrying in ${i + 1} min…`);
      await new Promise((r) => setTimeout(r, 60000 * (i + 1)));
      continue;
    }
    throw new Error(`${body.action} failed (${res.status}): ${text.slice(0, 300)}`);
  }
}

const text = (msg) =>
  msg.content
    .filter((b) => b.type === "text")
    .map((b) => b.text)
    .join("");
const plain = (html) =>
  String(html)
    .replace(/<[^>]+>/g, " ")
    .replace(/\s+/g, " ")
    .trim();
function check(msg) {
  if (msg.stop_reason === "refusal") throw new Error("refusal");
  if (msg.stop_reason === "max_tokens") throw new Error("max_tokens");
  return msg;
}

const LANG = {
  nl: "Dutch",
  "nl-be": "Belgian Dutch (Flemish)",
  en: "English (British)",
  fr: "French",
  es: "Spanish (Spain)",
  de: "German",
  pl: "Polish",
};
const MONTHS = {
  nl: "nl-NL",
  "nl-be": "nl-BE",
  en: "en-GB",
  fr: "fr-FR",
  es: "es-ES",
  de: "de-DE",
  pl: "pl-PL",
};
const today = new Date().toISOString().slice(0, 10);

const RULES = `Gold Estates is a Belgian-run real estate company (offices in La Vila Joiosa, Spain, and Dubai) that helps Belgian and Dutch buyers buy homes in Spain (Costa Blanca, Costa del Sol, Costa Cálida, Almería, Tenerife) and Dubai.
Rules: use a figure (tax rate, fee, threshold, price level, date, rule) only when a current official or reputable source confirms it; otherwise leave the number out. No promises of returns or price growth; never mention commission rates, promotions, other agencies, portals or competitors.${HOUSE_STYLE}`;

// ── 2. research what changed ─────────────────────────────────────────────────────────────

async function research(src) {
  const messages = [
    {
      role: "user",
      content: `This blog article was written some time ago. Today is ${today}. Check every fact, figure, rule, tax, fee, procedure, place description and price level in it against current official or reputable sources (Spain: Agencia Tributaria, registradores.org, notariado.org, regional governments, INE, Banco de España; Dubai: Dubai Land Department, RERA, u.ae; Belgium: FOD Financiën; Netherlands: Belastingdienst). Also note what is new since and worth adding for buyers today.
Write research notes in English: per point what the article says, what is correct today (with source title and full URL), and what could not be verified.

ARTICLE: ${src.title}
${plain(src.html).slice(0, 14000)}`,
    },
  ];
  const tools = [
    { type: "web_search_20260209", name: "web_search", max_uses: 10 },
    { type: "web_fetch_20260209", name: "web_fetch", max_uses: 10 },
  ];
  const parts = [];
  let msg;
  for (let i = 0; i < 6; i++) {
    msg = await anthropic.messages
      .stream({
        model: MODEL,
        max_tokens: 32000,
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

// ── 3. rewrite in the source language ────────────────────────────────────────────────────

const articleSchema = {
  type: "object",
  properties: {
    title: { type: "string" },
    excerpt: { type: "string" },
    html: { type: "string" },
    summary: { type: "string" },
    faq: {
      type: "array",
      items: {
        type: "object",
        properties: { q: { type: "string" }, a: { type: "string" } },
        required: ["q", "a"],
        additionalProperties: false,
      },
    },
    checks: {
      type: "array",
      items: { type: "string" },
      description: "IN DUTCH: points the editor must check before publishing (uncertain facts)",
    },
    sources: {
      type: "array",
      items: {
        type: "object",
        properties: { title: { type: "string" }, url: { type: "string" } },
        required: ["title", "url"],
        additionalProperties: false,
      },
    },
  },
  required: ["title", "excerpt", "html", "summary", "faq", "checks", "sources"],
  additionalProperties: false,
};

async function rewrite(src, notes, links, queries) {
  const month = new Date().toLocaleDateString(MONTHS[src.locale] ?? "en-GB", {
    month: "long",
    year: "numeric",
  });
  const msg = check(
    await anthropic.messages
      .stream({
        model: MODEL,
        max_tokens: 32000,
        thinking: { type: "adaptive" },
        output_config: { effort: "high", format: { type: "json_schema", schema: articleSchema } },
        system: RULES,
        messages: [
          {
            role: "user",
            content: `Bring this blog article up to date, written in ${LANG[src.locale] ?? "the same language"} like the original (same voice and form of address).
- Correct every outdated fact using ONLY the research notes; leave out what could not be verified.
- Start with a short introduction (2-3 sentences) that answers the main question of the article at once.
- Use clear <h2> headings (and <h3> where useful); keep what is still right, the images (<img> tags exactly as they are) and the useful links. Add a short section with what is new or important for buyers today (2026-2027) where the notes support it. It may become longer, not shorter.
- Keep the subject and the words people find it with${queries.length ? ` (their searches: ${queries.slice(0, 12).join("; ")})` : ""}.
- Add 2-5 internal links where they really help the reader, only to these pages of our site: ${JSON.stringify(links)}
- No call to action at the end (the site adds it).
- faq: 3-5 short questions buyers ask about this subject, with answers from the notes, in the article's language.
- checks: IN DUTCH, every point you are not sure of (it is not published until someone approves).
- HTML: p, h2, h3, ul, li, strong, em, a, img only. If figures changed, end with <h2> + "Sources" in the article's language and a <ul> of the sources used (<a href>), then a <p> saying the article reflects the situation of ${month}.
- title: keep the original title unless it contains an outdated year or fact; then update it.
- excerpt: 1-2 sentences.
- summary: IN DUTCH, for our editor, 2-5 short lines: what you changed and why (e.g. "ITP Valencia aangepast van 10% naar 9% (bron GVA)").
- sources: the sources you used.

RESEARCH NOTES:
${notes}

ORIGINAL TITLE: ${src.title}
ORIGINAL EXCERPT: ${src.excerpt ?? ""}
ORIGINAL HTML:
${src.html}`,
          },
        ],
      })
      .finalMessage(),
  );
  return JSON.parse(text(msg));
}

// ── 4. translate into the article's other languages ──────────────────────────────────────

const trSchema = {
  type: "object",
  properties: {
    title: { type: "string" },
    excerpt: { type: "string" },
    html: { type: "string" },
    faq: {
      type: "array",
      items: {
        type: "object",
        properties: { q: { type: "string" }, a: { type: "string" } },
        required: ["q", "a"],
        additionalProperties: false,
      },
    },
  },
  required: ["title", "excerpt", "html", "faq"],
  additionalProperties: false,
};

async function translate(a, from, to) {
  const msg = check(
    await translator
      .stream({
        // Translating: Sonnet, like the research and writing (since 17 Dec 2026, cost plan).
        model: "claude-sonnet-5-5",
        max_tokens: 32000,
        output_config: { effort: "medium", format: { type: "json_schema", schema: trSchema } },
        system: `You translate blog articles of Gold Estates faithfully and naturally. Keep every fact, number, name and the HTML exactly (translate only text; keep href and img src unchanged). Spanish and Emirati legal terms (NIE, escritura, arras, nota simple, ITP, IVA, AJD, IBI, plusvalía, DLD, RERA, Oqood) stay as they are. Never mention competitors, commissions or promotions.`,
        messages: [
          {
            role: "user",
            content: `Translate from ${LANG[from]} into ${LANG[to]}. Links to gold-estates.com: replace the language part of the address (/nl/, /en/, …) by the one of ${LANG[to]} only when you are sure the page exists; otherwise keep the link.\n\n${JSON.stringify({ title: a.title, excerpt: a.excerpt, html: a.html, faq: a.faq })}`,
          },
        ],
      })
      .finalMessage(),
  );
  return JSON.parse(text(msg));
}

// ── run ──────────────────────────────────────────────────────────────────────────────────

const { pending, list: candidates } = await api({ action: "blog_refresh_candidates" });
console.log(
  `${candidates.length} articles not yet brought up to date; ${pending} waiting for approval.`,
);
// Too many versions waiting for approval: first review those (no new costs meanwhile).
if (pending >= 20) {
  console.log("20 or more articles are waiting for approval in PMS → Blog: nothing new this week.");
  process.exit(0);
}
// Phase 1: the 50 best articles in Search Console, 10 a week, and nothing else (no filling up
// with other subjects). Phase 2, once they are done: only articles with a reason (see below).
// Old and new articles share one monthly budget (blog-match.mjs).
const top50 = candidates
  .filter((c) => c.rank && c.rank <= 50)
  .sort((a, b) => a.rank - b.rank)
  .map((c) => c.id);
const budget = await budgetLeft(api, top50.length);
// On the Max subscription a refresh costs nothing extra: the dollar budget does not apply, the
// count per run (COUNT) keeps the night within the plan's limits (22 Dec 2026).
const affordable = subscriptionOn() ? COUNT : Math.floor(budget.left / COST_REFRESH);
console.log(
  `Blog budget this month: $${budget.spent.toFixed(2)} of $${budget.cap} used (old and new articles together).`,
);
if (!FORCED.length && affordable < 1) {
  console.log("The monthly blog budget is used up: nothing this week.");
  process.exit(0);
}
const titles = new Map(candidates.map((c) => [c.id, c.title]));
const focus = new Map(); // id → searches the refresh must answer (opportunities)
const why = new Map(); // id → reason, for the log and the editor's note
let ids = [];
// Hand-picked by title (a part of it, any case): the number in a blog address is often the old
// (legacy) number, not the article's id.
for (const part of (process.env.TITLES ?? "").split("|").map((x) => x.trim().toLowerCase())) {
  if (!part) continue;
  const hit = candidates.find((c) =>
    String(c.title ?? "")
      .toLowerCase()
      .includes(part),
  );
  if (hit && !FORCED.includes(hit.id)) FORCED.push(hit.id);
  else if (!hit) console.warn(`No article never refreshed with "${part}" in its title.`);
}
// Only real article ids that still wait for a refresh (an address number may be an old one).
for (const id of [...FORCED]) {
  if (candidates.some((c) => c.id === id)) continue;
  console.warn(`#${id} is not an article waiting for a refresh (old address number?); skipped.`);
  FORCED.splice(FORCED.indexOf(id), 1);
}
if (!FORCED.length && (process.env.IDS || process.env.TITLES)) {
  console.log("None of the hand-picked articles waits for a refresh: nothing to do.");
  process.exit(0);
}
if (FORCED.length) {
  ids = FORCED;
  for (const id of ids) why.set(id, process.env.IDS_REASON || "met de hand gekozen");
  console.log(`Hand-picked: ${ids.join(", ")}.`);
} else if (top50.length) {
  ids = top50.slice(0, Math.min(COUNT, affordable));
  for (const id of top50) why.set(id, "Search Console top 50");
  // The mix Spain / Dubai (PMS → Blog, src/lib/content-mix.ts): over 4 weeks with the updates
  // already made, within the top 50 (best rank first).
  const { planMarkets } = await import("../../src/lib/content-mix.ts");
  const cp = await api({ action: "content_plan" });
  const byId = new Map(candidates.map((c) => [c.id, c]));
  const marketOf = (c) =>
    c.topic === "dubai" || /dubai|emira|\buae\b|abu dhabi/i.test(c.title ?? "") ? "ae" : "es";
  const queue = {
    es: top50.filter((id) => marketOf(byId.get(id)) === "es"),
    ae: top50.filter((id) => marketOf(byId.get(id)) === "ae"),
  };
  const now = new Date().toISOString();
  const wanted = planMarkets(cp.refreshes, Array(ids.length).fill(now), cp.esPct);
  ids = wanted
    .map((m) => queue[m].shift() ?? queue[m === "es" ? "ae" : "es"].shift())
    .filter(Boolean);
  console.log(`Top 50: ${top50.length} left; this week ${ids.length}.`);
} else {
  // Phase 2: refresh an article only for a reason, never one refreshed in the last 90 days
  // or one already waiting for approval:
  //  1. it lost ground in Google (clicks -30% or 3+ positions lower, last 28 days vs before);
  //  2. a search opportunity (position 8–15) it is already found with: refresh it for that
  //     search instead of writing a new article (write-blog.mjs skips these searches);
  //  3. its facts may be old: not refreshed for a year (or never) while Google still shows it.
  const { articles } = await api({ action: "blog_signal_candidates" });
  for (const a of articles) titles.set(a.id, a.title);
  const day = 864e5;
  const pool = new Map(
    articles
      .filter(
        (a) =>
          !a.waiting && !(a.refreshed_at && Date.now() - Date.parse(a.refreshed_at) < 90 * day),
      )
      .map((a) => [a.id, a]),
  );
  const score = new Map();
  const add = (id, points, reason) => {
    score.set(id, (score.get(id) ?? 0) + points);
    why.set(id, [why.get(id), reason].filter(Boolean).join("; "));
  };
  for (const a of pool.values()) {
    if (a.prevClicks >= 5 && a.clicks < a.prevClicks * 0.7)
      add(a.id, 3, `kliks gedaald ${a.prevClicks} → ${a.clicks}`);
    else if (
      a.prevImpressions >= 100 &&
      a.position != null &&
      a.prevPosition != null &&
      a.position - a.prevPosition >= 3
    )
      add(a.id, 3, `gezakt van positie ${a.prevPosition} naar ${a.position}`);
  }
  const brief = await api({ action: "guide_brief" }).catch(() => null);
  const covered = await coveredOpportunities(api, brief?.opportunities, articles);
  for (const c of covered.values()) {
    if (!pool.has(c.id)) continue;
    add(c.id, 2, `zoekkans "${c.q}"`);
    focus.set(c.id, [...(focus.get(c.id) ?? []), c.q]);
  }
  for (const a of pool.values()) {
    const last = Date.parse(a.refreshed_at ?? a.published_at ?? "") || 0;
    if (a.impressions >= 50 && Date.now() - last > 365 * day && !score.has(a.id))
      add(a.id, 1, "meer dan een jaar niet bijgewerkt en Google toont het nog");
  }
  ids = [...score.keys()]
    .sort(
      (a, b) =>
        score.get(b) - score.get(a) ||
        (pool.get(b)?.impressions ?? 0) - (pool.get(a)?.impressions ?? 0),
    )
    .slice(0, Math.min(SIGNAL_COUNT, affordable));
  console.log(
    `Top 50 done. ${score.size} article(s) with a reason to refresh; this week ${ids.length}.`,
  );
  if (!ids.length) process.exit(0);
}
for (const id of ids) console.log(`  #${id} ${titles.get(id) ?? ""}: ${why.get(id) ?? ""}`);
const linkCache = new Map();
const linksFor = async (locale) => {
  if (!linkCache.has(locale))
    linkCache.set(locale, await api({ action: "blog_link_targets", locale }).catch(() => ({})));
  return linkCache.get(locale);
};
const summary = [`## Blog refresh (${today})`, ""];
let failed = 0;
for (const id of ids) {
  try {
    const texts = await api({ action: "blog_refresh_source", post_id: id });
    if (BACKUP_DIR) {
      mkdirSync(BACKUP_DIR, { recursive: true });
      writeFileSync(
        `${BACKUP_DIR}/blog-${id}-${today}.json`,
        JSON.stringify({ post_id: id, saved_at: new Date().toISOString(), texts }, null, 1),
      );
    }
    const src =
      texts.find((t) => t.locale === "nl") ?? texts.find((t) => t.locale === "en") ?? texts[0];
    console.log(`#${id} (${src.locale}) ${src.title}: researching…`);
    const notes = await research(src);
    const found = await api({ action: "blog_gsc_queries", post_id: id }).catch(() => []);
    // An opportunity this article should win goes first, then the searches it is found with.
    const queries = [...new Set([...(focus.get(id) ?? []), ...found])];
    const a = await rewrite(src, notes, await linksFor(src.locale), queries);
    if (a.checks.length) a.summary = `NA TE KIJKEN: ${a.checks.join(" · ")}\n${a.summary}`;
    if (why.get(id)) a.summary = `Waarom nu: ${why.get(id)}\n${a.summary}`;
    // Long check lists made the save fail (limit on the server): keep the note readable.
    if (a.summary.length > 3900) a.summary = `${a.summary.slice(0, 3880)} … (ingekort)`;
    if (plain(a.html).length < plain(src.html).length * 0.8)
      throw new Error("new version much shorter");
    const rows = [
      {
        post_id: id,
        locale: src.locale,
        title: a.title,
        excerpt: a.excerpt,
        html: a.html,
        faq: a.faq,
        summary: a.summary,
        sources: a.sources,
      },
    ];
    const others = texts.map((t) => t.locale).filter((l) => l !== src.locale);
    const done = await Promise.allSettled(others.map((l) => translate(a, src.locale, l)));
    done.forEach((r, i) => {
      if (r.status === "fulfilled")
        rows.push({
          post_id: id,
          locale: others[i],
          ...r.value,
          summary: a.summary,
          sources: a.sources,
        });
      else console.warn(`  ${others[i]}: not translated (${r.reason?.message ?? r.reason})`);
    });
    await api({ action: "blog_refresh_save", rows });
    console.log(
      `  saved for approval in ${rows.length} languages: ${a.summary.replace(/\n/g, " / ")}`,
    );
    summary.push(
      `- **${a.title}** (#${id}, ${rows.length} talen): ${a.summary.replace(/\n/g, " · ")}`,
    );
  } catch (err) {
    failed += 1;
    console.error(`#${id} ${titles.get(id) ?? ""}: not updated (${err.message})`);
    summary.push(`- #${id}: niet bijgewerkt (${err.message})`);
  }
}
summary.push("", "Te keuren in PMS → Blog → Bijgewerkte artikels.");
if (process.env.GITHUB_STEP_SUMMARY)
  appendFileSync(process.env.GITHUB_STEP_SUMMARY, summary.join("\n") + "\n");
if (failed === ids.length) process.exitCode = 1;
