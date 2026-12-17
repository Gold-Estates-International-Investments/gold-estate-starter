#!/usr/bin/env node
/**
 * Blog translate: online articles and guides that miss a site language get it, as a faithful
 * translation of their current text (Sonnet). Only missing languages are added; no existing
 * text changes. The new language versions are online at once, at their own address with
 * hreflang, since they translate a text that was already approved.
 * GitHub Action "Blog translate" (by hand).
 * Env: SITE_URL, IMPORT_TOKEN, ANTHROPIC_API_KEY (opt. ANTHROPIC_WORKSPACE_ID),
 *   POST_IDS: article numbers as in the address (/fr/blog/269-… → 269), comma separated, or
 *   "missing" for every online article that misses a language; LIMIT (default 20).
 */
import { appendFileSync } from "node:fs";
import Anthropic from "@anthropic-ai/sdk";
import { trackUsage } from "./usage.mjs";
import { translatorFor } from "./translator.mjs";

const SITE_URL = (process.env.SITE_URL ?? "").replace(/\/$/, "");
const TOKEN = process.env.IMPORT_TOKEN ?? "";
if (!SITE_URL || TOKEN.length < 24) throw new Error("SITE_URL and IMPORT_TOKEN are required.");
const IDS = (process.env.POST_IDS ?? "").trim();
if (!IDS) throw new Error('POST_IDS is required (e.g. "269", or "missing").');
const LIMIT = Math.max(1, Math.min(200, Number(process.env.LIMIT ?? 20)));

const anthropic = trackUsage(
  new Anthropic({
    maxRetries: 6,
    ...(process.env.ANTHROPIC_WORKSPACE_ID
      ? { defaultHeaders: { "anthropic-workspace-id": process.env.ANTHROPIC_WORKSPACE_ID } }
      : {}),
  }),
  "blog-translate",
);
// Translations: OpenRouter when OPENROUTER_API_KEY + LLM_TRANSLATOR are set, else Claude.
const translator = translatorFor(anthropic);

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

const LANG = {
  nl: "Dutch (Netherlands)",
  "nl-be": "Belgian Dutch (Flemish)",
  en: "English (British)",
  fr: "French",
  es: "Spanish (Spain)",
  de: "German",
  pl: "Polish",
};
/** Address part of the site's pages per language (links inside the text). */
const PREFIX = { nl: "/nl", "nl-be": "/nl-be", en: "", fr: "/fr", es: "/es", de: "/de", pl: "/pl" };

/** The address words of a title: lowercase, no accents, dashes (same rules as the site). */
function slugify(title) {
  const s = String(title)
    .replace(/œ/g, "oe")
    .replace(/Œ/g, "oe")
    .replace(/æ/g, "ae")
    .replace(/Æ/g, "ae")
    .replace(/ß/g, "ss")
    .replace(/ł/g, "l")
    .replace(/Ł/g, "l")
    .normalize("NFKD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
  if (s.length <= 80) return s;
  const cut = s.slice(0, 80);
  return cut.slice(0, cut.lastIndexOf("-") > 40 ? cut.lastIndexOf("-") : 80).replace(/-+$/, "");
}

const schema = {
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

async function translate(src, to) {
  const msg = await translator
    .stream({
      model: "claude-sonnet-5-5",
      max_tokens: 32000,
      output_config: { effort: "medium", format: { type: "json_schema", schema } },
      system: `You translate blog articles of Gold Estates (real estate in Spain and Dubai) faithfully and naturally, as a native writer of the target language would write them. Keep every fact, number, name and the HTML structure exactly (translate only text; keep img src unchanged). Spanish and Emirati legal terms (NIE, escritura, arras, nota simple, ITP, IVA, AJD, IBI, plusvalía, DLD, RERA, Oqood) stay as they are. Never mention competitors, commissions or promotions. The title stays a natural headline of at most about 70 characters.`,
      messages: [
        {
          role: "user",
          content: `Translate from ${LANG[src.locale]} into ${LANG[to]}. Links to gold-estates.com pages: change only the language part at the start of the path ("${PREFIX[src.locale] || "/"}…") into "${PREFIX[to] || "/"}…" for blog articles (/blog/<number>-…) and guides; keep any other link exactly as it is.\n\n${JSON.stringify({ title: src.title, excerpt: src.excerpt ?? "", html: src.html, faq: src.faq ?? [] })}`,
        },
      ],
    })
    .finalMessage();
  if (msg.stop_reason === "refusal") throw new Error("refusal");
  if (msg.stop_reason === "max_tokens") throw new Error("max_tokens");
  const out = JSON.parse(
    msg.content
      .filter((b) => b.type === "text")
      .map((b) => b.text)
      .join(""),
  );
  const plain = (h) =>
    String(h)
      .replace(/<[^>]+>/g, " ")
      .replace(/\s+/g, " ")
      .trim();
  if (plain(out.html).length < plain(src.html).length * 0.6)
    throw new Error("translation much shorter");
  return out;
}

const todo = await api({
  action: "blog_translate_todo",
  ...(IDS === "missing"
    ? {}
    : {
        post_ids: IDS.split(/[\s,]+/)
          .filter(Boolean)
          .map(Number)
          .filter(Number.isFinite),
      }),
  limit: LIMIT,
});
console.log(`${todo.length} article(s) miss one or more languages.`);
const summary = ["## Blog translate", ""];
let failed = 0;
for (const p of todo) {
  const label = `#${p.legacy_id ?? p.id}`;
  try {
    const texts = await api({ action: "blog_refresh_source", post_id: p.id });
    const src =
      texts.find((t) => t.locale === "nl-be") ??
      texts.find((t) => t.locale === "nl") ??
      texts.find((t) => t.locale === "en") ??
      texts[0];
    console.log(`${label} (${src.locale}) ${src.title}: translating into ${p.missing.join(", ")}…`);
    const done = await Promise.allSettled(p.missing.map((l) => translate(src, l)));
    const rows = [];
    done.forEach((r, i) => {
      const locale = p.missing[i];
      if (r.status === "fulfilled") {
        const faq = (r.value.faq ?? []).slice(0, 8);
        rows.push({
          post_id: p.id,
          locale,
          title: r.value.title.slice(0, 300),
          slug: slugify(r.value.title) || `article-${p.id}`,
          excerpt: (r.value.excerpt ?? "").slice(0, 1000),
          html: r.value.html,
          ...(faq.length ? { faq } : {}),
        });
      } else {
        failed += 1;
        console.warn(`  ${locale}: not translated (${r.reason?.message ?? r.reason})`);
      }
    });
    if (rows.length) {
      const res = await api({ action: "blog_translation_add", rows });
      console.log(`  added: ${res.saved}, already there: ${res.skipped}`);
      summary.push(`- ${label} ${src.title}: ${rows.map((r) => r.locale).join(", ")} toegevoegd`);
    }
  } catch (err) {
    failed += 1;
    console.error(`${label}: not translated (${err.message})`);
    summary.push(`- ${label}: niet vertaald (${err.message})`);
  }
}
if (process.env.GITHUB_STEP_SUMMARY)
  appendFileSync(process.env.GITHUB_STEP_SUMMARY, summary.join("\n") + "\n");
if (failed) process.exitCode = 1;
