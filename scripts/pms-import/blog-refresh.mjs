#!/usr/bin/env node
/**
 * Blog refresh (db/pms/072, 080): every week the 10 best articles not yet refreshed, by clicks and
 * impressions in Search Console (old addresses included), are brought up to date; when fewer
 * than 50 articles have Search Console data, Claude adds lasting subjects (regions first).
 * Per article: facts checked against current official sources, an answer at the top, clear
 * headings, 3-5 questions and answers (FAQPage), links to our region pages, guides and homes,
 * the same address, subject and search words; then translated into every language it has. The new versions wait in
 * PMS → Blog ("Bijgewerkte artikels te keuren"); nothing changes on the site until an editor
 * approves. GitHub Action "Blog refresh".
 * Env: SITE_URL, IMPORT_TOKEN, ANTHROPIC_API_KEY (opt. ANTHROPIC_WORKSPACE_ID), COUNT (default 6).
 */
import { appendFileSync } from "node:fs";
import { HOUSE_STYLE } from "./house-style.mjs";
import Anthropic from "@anthropic-ai/sdk";
import { trackUsage } from "./usage.mjs";

const SITE_URL = (process.env.SITE_URL ?? "").replace(/\/$/, "");
const TOKEN = process.env.IMPORT_TOKEN ?? "";
if (!SITE_URL || TOKEN.length < 24) throw new Error("SITE_URL and IMPORT_TOKEN are required.");
const MODEL = "claude-opus-5-5";
const COUNT = Math.max(1, Math.min(20, Number(process.env.COUNT ?? 10)));

const anthropic = trackUsage(
  new Anthropic({
    maxRetries: 6,
    ...(process.env.ANTHROPIC_WORKSPACE_ID
      ? { defaultHeaders: { "anthropic-workspace-id": process.env.ANTHROPIC_WORKSPACE_ID } }
      : {}),
  }),
  "blog-refresh",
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

// ── 1. pick the articles ─────────────────────────────────────────────────────────────────

async function pick(candidates) {
  const list = candidates.map((c) => `${c.id} | ${c.date} | ${c.topic} | ${c.title}`).join("\n");
  const schema = {
    type: "object",
    properties: {
      ids: { type: "array", items: { type: "integer" } },
    },
    required: ["ids"],
    additionalProperties: false,
  };
  const msg = check(
    await anthropic.messages
      .stream({
        model: MODEL,
        max_tokens: 4000,
        output_config: { effort: "medium", format: { type: "json_schema", schema } },
        system: `${RULES}\nYou pick which existing blog articles are most worth bringing up to date.`,
        messages: [
          {
            role: "user",
            content: `Pick the ${COUNT} articles (by id) that are most worth updating to today (${today}): lasting subjects buyers still search for (buying, costs and taxes, regions and towns, living, investing, renting out), where facts or figures may have changed. Skip time-bound news and past events, and near-duplicates of each other. Prefer a mix of subjects and regions, and the most useful ones first.\n\nid | date | topic | title\n${list}`,
          },
        ],
      })
      .finalMessage(),
  );
  const ids = JSON.parse(text(msg)).ids.filter((id) => candidates.some((c) => c.id === id));
  return [...new Set(ids)].slice(0, COUNT);
}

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
    await anthropic.messages
      .stream({
        // Translating: Sonnet (half the price of Opus); the research and writing stay on Opus.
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
if (!candidates.length) process.exit(0);
// Too many versions waiting for approval: first review those (no new costs meanwhile).
if (pending >= 20) {
  console.log("20 or more articles are waiting for approval in PMS → Blog: nothing new this week.");
  process.exit(0);
}
// The best articles in Search Console first (top 50); with too few, Claude adds lasting ones.
const ranked = candidates
  .filter((c) => c.rank && c.rank <= 50)
  .sort((a, b) => a.rank - b.rank)
  .map((c) => c.id);
let ids = ranked.slice(0, COUNT);
// The top 50 is done: from then on only the first Monday of the month, and only articles that
// Google shows (they lost ground or came up since); no more filling up with other subjects.
const firstWeek = new Date().getUTCDate() <= 7;
if (!ranked.length) {
  const shown = candidates.filter((c) => c.rank).sort((a, b) => a.rank - b.rank);
  if (!firstWeek || !shown.length) {
    console.log(
      "The Search Console top 50 is up to date: next run on the first Monday of the month.",
    );
    process.exit(0);
  }
  ids = shown.slice(0, COUNT).map((c) => c.id);
} else if (ids.length < COUNT) {
  const rest = candidates.filter((c) => !ids.includes(c.id));
  const regionsFirst = [
    ...rest.filter((c) => c.topic === "regions"),
    ...rest.filter((c) => c.topic !== "regions"),
  ];
  ids = [...ids, ...(await pick(regionsFirst)).slice(0, COUNT - ids.length)];
}
// The mix Spain / Dubai (PMS → Blog, src/lib/content-mix.ts): over 4 weeks with the updates
// already made. Each place goes to the market that brings the share closest to the setting,
// with the best article of that market (the order above, then Search Console rank).
{
  const { planMarkets } = await import("../../src/lib/content-mix.ts");
  const cp = await api({ action: "content_plan" });
  const marketOf = (c) =>
    c.topic === "dubai" || /dubai|emira|\buae\b|abu dhabi/i.test(c.title ?? "") ? "ae" : "es";
  const order = [
    ...ids,
    ...candidates
      .filter((c) => !ids.includes(c.id))
      .sort((a, b) => (a.rank ?? 1e9) - (b.rank ?? 1e9))
      .map((c) => c.id),
  ];
  const byId = new Map(candidates.map((c) => [c.id, c]));
  const queue = {
    es: order.filter((id) => marketOf(byId.get(id)) === "es"),
    ae: order.filter((id) => marketOf(byId.get(id)) === "ae"),
  };
  const now = new Date().toISOString();
  const wanted = planMarkets(cp.refreshes, Array(ids.length).fill(now), cp.esPct);
  const mixed = wanted
    .map((m) => queue[m].shift() ?? queue[m === "es" ? "ae" : "es"].shift())
    .filter(Boolean);
  const c = { es: 0, ae: 0 };
  for (const id of mixed) c[marketOf(byId.get(id))] += 1;
  console.log(
    `Mix Spain ${cp.esPct}% / Dubai ${100 - cp.esPct}%: ${c.es} Spain, ${c.ae} Dubai this week.`,
  );
  ids = mixed;
}
console.log(
  `This week: ${ids.length} article(s), ${ranked.length ? `${Math.min(ranked.length, COUNT)} from the Search Console top 50` : "no Search Console data yet"}.`,
);
const linkCache = new Map();
const linksFor = async (locale) => {
  if (!linkCache.has(locale))
    linkCache.set(locale, await api({ action: "blog_link_targets", locale }).catch(() => ({})));
  return linkCache.get(locale);
};
const summary = [`## Blog refresh (${today})`, ""];
let failed = 0;
for (const id of ids) {
  const c = candidates.find((x) => x.id === id);
  try {
    const texts = await api({ action: "blog_refresh_source", post_id: id });
    const src =
      texts.find((t) => t.locale === "nl") ?? texts.find((t) => t.locale === "en") ?? texts[0];
    console.log(`#${id} (${src.locale}) ${src.title}: researching…`);
    const notes = await research(src);
    const queries = await api({ action: "blog_gsc_queries", post_id: id }).catch(() => []);
    const a = await rewrite(src, notes, await linksFor(src.locale), queries);
    if (a.checks.length) a.summary = `NA TE KIJKEN: ${a.checks.join(" · ")}\n${a.summary}`;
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
    console.error(`#${id} ${c?.title ?? ""}: not updated (${err.message})`);
    summary.push(`- #${id}: niet bijgewerkt (${err.message})`);
  }
}
summary.push("", "Te keuren in PMS → Blog → Bijgewerkte artikels.");
if (process.env.GITHUB_STEP_SUMMARY)
  appendFileSync(process.env.GITHUB_STEP_SUMMARY, summary.join("\n") + "\n");
if (failed === ids.length) process.exitCode = 1;
