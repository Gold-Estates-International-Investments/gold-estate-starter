#!/usr/bin/env node
/**
 * "Top 3" (db/pms/081): every week the pages Google already shows at positions 4–20 for searches
 * with enough impressions (Search Console, last 28 days; blog articles have their own refresh,
 * the home page is left alone). Per page Claude reads what the page says now and writes an
 * addition that answers those searches better: a section, a short FAQ (FAQPage) and links to
 * related pages, plus a proposal for Google's title and description. It adds; when it thinks a
 * rewrite of the page would be better, it says so and why. Saved as a concept in PMS → SEO &
 * Content → Top 3; online only after approval. A page comes back at most once per 28 days.
 * GitHub Action "Top 3".
 * Env: SITE_URL, IMPORT_TOKEN, ANTHROPIC_API_KEY (opt. ANTHROPIC_WORKSPACE_ID), COUNT (default 8),
 * PUBLIC_URL (the address of the live site, for reading the pages; default SITE_URL).
 */
import { appendFileSync } from "node:fs";
import Anthropic from "@anthropic-ai/sdk";
import { HOUSE_STYLE } from "./house-style.mjs";
import { trackUsage } from "./usage.mjs";

const SITE_URL = (process.env.SITE_URL ?? "").replace(/\/$/, "");
const PUBLIC_URL = (process.env.PUBLIC_URL || SITE_URL).replace(/\/$/, "");
const TOKEN = process.env.IMPORT_TOKEN ?? "";
if (!SITE_URL || TOKEN.length < 24) throw new Error("SITE_URL and IMPORT_TOKEN are required.");
// Was Opus (owner's choice, 3 Dec); Sonnet since the cost plan Bruno approved on 17 Dec 2026.
const MODEL = "claude-sonnet-5-5";
const COUNT = Math.max(1, Math.min(20, Number(process.env.COUNT ?? 8)));

const anthropic = trackUsage(
  new Anthropic({
    maxRetries: 6,
    ...(process.env.ANTHROPIC_WORKSPACE_ID
      ? { defaultHeaders: { "anthropic-workspace-id": process.env.ANTHROPIC_WORKSPACE_ID } }
      : {}),
  }),
  "top3",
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
const LANG = {
  nl: "Dutch (Netherlands)",
  "nl-be": "Belgian Dutch (Flemish)",
  en: "English (British)",
  fr: "French",
  "fr-be": "Belgian French",
  es: "Spanish (Spain)",
  de: "German",
  pl: "Polish",
};
const KIND = {
  woning: "a property for sale",
  project: "a new-build project",
  regio: "a region or town page with homes for sale",
  gids: "a buyer's guide",
  blog: "a blog article",
  overig: "a page",
};

/** The readable text of a live page: its <main>, without scripts, menus and the footer. */
async function pageText(path) {
  const res = await fetch(`${PUBLIC_URL}${path}`, {
    headers: { "user-agent": "GoldEstatesTop3/1.0" },
  });
  if (!res.ok) throw new Error(`page ${res.status}`);
  // Old addresses of the previous site redirect: the addition belongs to the page they land on.
  const finalPath = new URL(res.url).pathname.replace(/\/+$/, "") || "/";
  const html = await res.text();
  const title = (html.match(/<title>([^<]*)<\/title>/i)?.[1] ?? "").trim();
  const desc = (html.match(/<meta name="description" content="([^"]*)"/i)?.[1] ?? "").trim();
  const main = html.match(/<main[\s\S]*?<\/main>/i)?.[0] ?? html;
  const body = main
    .replace(/<(script|style|svg|nav|footer)[\s\S]*?<\/\1>/gi, " ")
    .replace(/<\/(p|h[1-6]|li|div|section|dt|dd)>/gi, "\n")
    .replace(/<[^>]+>/g, " ")
    .replace(/&nbsp;/g, " ")
    .replace(/&amp;/g, "&")
    .replace(/&#x27;|&#39;/g, "'")
    .replace(/&quot;/g, '"')
    .replace(/[ \t]+/g, " ")
    .replace(/\n\s*\n+/g, "\n")
    .trim();
  return { title, desc, body: body.slice(0, 14000), path: finalPath };
}

const str = { type: "string" };
const SCHEMA = {
  type: "object",
  additionalProperties: false,
  required: [
    "mode",
    "reason",
    "heading",
    "paragraphs",
    "faq",
    "links",
    "title_suggestion",
    "meta_suggestion",
  ],
  properties: {
    mode: { type: "string", enum: ["append", "rewrite"] },
    reason: str,
    heading: str,
    paragraphs: { type: "array", items: str },
    faq: {
      type: "array",
      items: {
        type: "object",
        additionalProperties: false,
        required: ["q", "a"],
        properties: { q: str, a: str },
      },
    },
    links: {
      type: "array",
      items: {
        type: "object",
        additionalProperties: false,
        required: ["label", "href"],
        properties: { label: str, href: str },
      },
    },
    title_suggestion: str,
    meta_suggestion: str,
  },
};

async function write(c, page, targets) {
  const lang = LANG[c.lang] ?? "English (British)";
  const queries = c.queries
    .map(
      (q) =>
        `- "${q.query}": position ${q.position}, ${q.impressions} impressions, ${q.clicks} clicks`,
    )
    .join("\n");
  const linkList = targets.map((t) => `- ${t.label}: ${t.href}`).join("\n");
  const prompt = `Gold Estates (Belgian-run real estate company, offices in La Vila Joiosa, Spain, and Dubai; it helps buyers from Belgium and the Netherlands, so never claim it serves other countries, regions or language areas such as "German-speaking" buyers, whatever the page language) wants this page in Google's top 3 for the searches below. Google already shows it at positions 4–20 for them.

PAGE: ${PUBLIC_URL}${c.path} (${KIND[c.kind] ?? "a page"}, language: ${lang})
Current title: ${page.title}
Current description: ${page.desc}
SEARCHES (last 28 days):
${queries}

WHAT THE PAGE SAYS NOW:
${page.body}

Write an ADDITION that will be shown under the page's own content (do not repeat what is already there): the answers these searchers look for and the page does not give yet. In ${lang}.
- heading: a clear heading that contains the main search term naturally.
- paragraphs: 2–4 short paragraphs (40–90 words each) that answer the searches directly: what and where it is, for whom it suits, what to know before buying, what makes it attractive. Use the search terms naturally (never stuffed).
- faq: 3–5 questions searchers actually ask (use the searches in question form where they are questions), each with a 1–3 sentence answer.
- links: 2–4 internal links that help the reader further, ONLY from this list (copy the href exactly):
${linkList}
- title_suggestion (max 60 characters) and meta_suggestion (max 155 characters) for Google, containing the main search term, inviting a click.
- mode: "append" normally. Choose "rewrite" only when the page itself is too thin or off-topic for these searches so that an addition cannot fix it; then still write the addition, and explain in reason.
- reason: 1–3 sentences in Dutch for the editor: which searches you target and why this helps (and, for "rewrite", what should change on the page).
Facts: only facts that are on the page now or are general, stable geography (location, nearby cities, airports, climate). No prices, percentages, taxes or dates that are not on the page. Never promise returns or price growth.${HOUSE_STYLE}`;
  const msg = await anthropic.messages
    .stream({
      model: MODEL,
      max_tokens: 16000,
      thinking: { type: "adaptive" },
      output_config: { effort: "medium", format: { type: "json_schema", schema: SCHEMA } },
      messages: [{ role: "user", content: prompt }],
    })
    .finalMessage();
  if (msg.stop_reason === "refusal" || msg.stop_reason === "max_tokens")
    throw new Error(msg.stop_reason);
  const r = JSON.parse(text(msg));
  const allowed = new Set(targets.map((t) => t.href));
  r.links = r.links.filter((l) => allowed.has(l.href)).slice(0, 4);
  r.paragraphs = r.paragraphs.filter(Boolean).slice(0, 4);
  r.faq = r.faq.slice(0, 5);
  return r;
}

async function linkTargets(lang) {
  const t = await api({ action: "blog_link_targets", locale: lang });
  const path = (u) => u.replace(/^https?:\/\/[^/]+/, "");
  return [
    ...t.regions.map((r) => ({ label: r.name, href: path(r.url) })),
    ...t.guides.map((g) => ({ label: g.title, href: path(g.url) })),
    { label: "Aanbod", href: path(t.listings) },
  ];
}

const t0 = Date.now();
// Every searcher can be a buyer; Dutch, Flemish and English first, French a little less.
const WEIGHT = { "nl-be": 1.5, nl: 1.5, en: 1.3, de: 1, es: 1, pl: 1, "fr-be": 0.8, fr: 0.8 };
const candidates = (await api({ action: "boost_candidates", limit: 40 }))
  .map((c) => ({ ...c, score: c.impressions * (WEIGHT[c.lang] ?? 1) }))
  .sort((a, b) => b.score - a.score)
  // One page per search: pages found for the same main search (e.g. four homes in San Cayetano
  // for "nieuwbouw san cayetano") would get the same text and compete with each other; only the
  // strongest page gets the addition.
  .filter(
    ((seen) => (c) => {
      const key = `${c.lang}|${String(c.queries?.[0]?.query ?? c.path)
        .toLowerCase()
        .trim()}`;
      if (seen.has(key)) return false;
      seen.add(key);
      return true;
    })(new Set()),
  )
  .slice(0, COUNT);
console.log(`${candidates.length} page(s) with searches at positions 4–20.`);
const summary = [];
const links = new Map();
const done = new Set();
for (const c of candidates) {
  try {
    console.log(
      `\n${c.path} (${c.kind}, ${c.lang}): ${c.impressions} impressions, position ${Number(c.avg_position).toFixed(1)}`,
    );
    const page = await pageText(c.path);
    if (page.path !== c.path) {
      // The language and kind of the page it lands on (old addresses carry neither).
      c.lang = page.path.match(/^\/(nl-be|nl|fr-be|fr|es|de|pl)(\/|$)/)?.[1] ?? "en";
      if (/\/blog\/|\/[0-9]{2,6}-/.test(page.path)) c.kind = "blog";
      c.kind = /\/(aanbod|biens|properties|propiedades|nieruchomosci|immobilien)\//.test(page.path)
        ? "woning"
        : c.kind;
      if (done.has(page.path)) throw new Error(`same page as ${page.path}, done already`);
      console.log(`  old address, now ${page.path}`);
      c.path = page.path;
    }
    done.add(c.path);
    // Already an addition for this page in the last 28 days (reached through another address).
    const recent = await api({ action: "boost_recent", paths: [c.path] }).catch(() => []);
    if (recent.includes(c.path)) throw new Error("this page already has a recent addition");
    if (!links.has(c.lang)) links.set(c.lang, await linkTargets(c.lang));
    const targets = links.get(c.lang).filter((l) => l.href !== c.path);
    const r = await write(c, page, targets);
    const { id } = await api({
      action: "boost_save",
      row: {
        path: c.path,
        locale: c.lang,
        kind: c.kind,
        queries: c.queries.slice(0, 12),
        mode: r.mode,
        reason: r.reason,
        content: {
          heading: r.heading,
          paragraphs: r.paragraphs,
          faq: r.faq,
          links: r.links,
          title_suggestion: r.title_suggestion,
          meta_suggestion: r.meta_suggestion,
        },
        before: { clicks: c.clicks, impressions: c.impressions, position: c.avg_position },
      },
    });
    console.log(`  concept #${id} (${r.mode}): ${r.heading}`);
    summary.push(
      `- ${c.path}: "${r.heading}" (${r.mode === "append" ? "aanvulling" : "herschrijven aangeraden"})`,
    );
  } catch (err) {
    console.error(`  ${c.path}: skipped (${err.message})`);
    summary.push(`- ${c.path}: overgeslagen (${err.message.slice(0, 120)})`);
  }
}
console.log(`\nDone in ${Math.round((Date.now() - t0) / 60000)} min.`);
if (process.env.GITHUB_STEP_SUMMARY)
  appendFileSync(
    process.env.GITHUB_STEP_SUMMARY,
    `## Top 3\n\nTe keuren in PMS → SEO & Content → Top 3:\n\n${summary.join("\n") || "- niets"}\n`,
  );
