#!/usr/bin/env node
/**
 * SEO & Content (PMS): GitHub Action "SEO".
 *   node run.mjs nightly   the last 5 days again (Google is 2–3 days behind)
 *   node run.mjs history   16 months, once (oldest first; days already fetched are redone)
 *   node run.mjs ideas     this week's "Wat maken we?": Claude proposes 5 topics
 * The site fetches the figures itself (secret GSC_SERVICE_ACCOUNT_JSON in AI Studio).
 * Env: SITE_URL, IMPORT_TOKEN; for ideas ANTHROPIC_API_KEY (optional ANTHROPIC_WORKSPACE_ID).
 */
const SITE_URL = (process.env.SITE_URL ?? "").replace(/\/$/, "");
const TOKEN = process.env.IMPORT_TOKEN ?? "";
if (!SITE_URL || TOKEN.length < 24) throw new Error("SITE_URL and IMPORT_TOKEN are required.");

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

const day = (offset) => new Date(Date.now() - offset * 864e5).toISOString().slice(0, 10);

async function syncDays(dates) {
  let failed = 0;
  // Days older than 4 months: without the device split (much less room in the database).
  const compactBefore = day(120);
  for (const date of dates) {
    for (let attempt = 1; attempt <= 3; attempt++) {
      try {
        const r = await api({ action: "gsc_sync", date, compact: date < compactBefore });
        console.log(
          `${date}: ${r.rows} rows, ${Math.round(r.clicks)} clicks${r.truncated ? "  ⚠ 50,000-row limit reached" : ""}`,
        );
        break;
      } catch (err) {
        if (attempt === 3) {
          failed++;
          console.error(`${date}: ${err.message}`);
        } else await new Promise((r) => setTimeout(r, 5000 * attempt));
      }
    }
  }
  if (failed) process.exitCode = 1;
}

async function ideas() {
  const { default: Anthropic } = await import("@anthropic-ai/sdk");
  const { trackUsage } = await import("../pms-import/usage.mjs");
  const anthropic = trackUsage(
    new Anthropic({
      maxRetries: 4,
      ...(process.env.ANTHROPIC_WORKSPACE_ID
        ? { defaultHeaders: { "anthropic-workspace-id": process.env.ANTHROPIC_WORKSPACE_ID } }
        : {}),
    }),
    "seo-ideas",
  );
  const summary = await api({ action: "seo_summary" });
  const schema = {
    type: "object",
    properties: {
      items: {
        type: "array",
        items: {
          type: "object",
          properties: {
            title: { type: "string" },
            format: { type: "string", enum: ["gids", "blog", "video"] },
            keyword: { type: "string" },
            language: { type: "string", enum: ["nl-be", "nl", "en", "fr", "es", "de", "pl"] },
            why: { type: "string" },
          },
          required: ["title", "format", "keyword", "language", "why"],
          additionalProperties: false,
        },
      },
    },
    required: ["items"],
    additionalProperties: false,
  };
  const msg = await anthropic.messages
    .stream({
      model: "claude-opus-5-5",
      max_tokens: 8000,
      thinking: { type: "adaptive" },
      output_config: { effort: "medium", format: { type: "json_schema", schema } },
      system: `You are the content strategist of Gold Estates, a Belgian-run real estate company selling homes on the Spanish coasts and in Dubai to buyers from Belgium, the Netherlands, France, Germany, Poland and beyond. The website has guides (gids), a blog and property pages in nl-be, nl, en, fr, es, de and pl.
From the Search Console figures of the last 8 weeks, propose exactly 5 new pieces of content (gids, blog or video) that will bring buyers. Prefer: queries with many impressions at position 8–15 (opportunities), buyers' questions, and languages/countries with demand but little content. Do not repeat topics from the recent lists. Never mention competitors, commissions or promotions.
Per item: a concrete title in the target language, format, the main target keyword (as people search it), the language code, and one sentence in Dutch on why (with the figures).`,
      messages: [
        { role: "user", content: `Search Console summary (JSON):\n${JSON.stringify(summary)}` },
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
  const items = out.items.slice(0, 5);
  const saved = await api({ action: "seo_ideas_save", items });
  console.log(`Saved list #${saved.id}:`);
  for (const i of items) console.log(`- [${i.format}/${i.language}] ${i.title} — ${i.keyword}`);
}

/** The summary of the last 8 weeks as readable tables in the log. */
async function report() {
  // REPORT_FILTER (optional): only search terms and pages matching this, e.g. "dubai|palm|jvc".
  const filter = process.env.REPORT_FILTER ? new RegExp(process.env.REPORT_FILTER, "i") : null;
  const s = await api({ action: "seo_summary", ...(filter ? { limit: 500 } : {}) });
  if (filter) {
    for (const k of ["topQueries", "topPages", "opportunities", "questions"])
      s[k] = (s[k] ?? []).filter((r) => filter.test(r.key ?? ""));
    console.log(`Filter: /${filter.source}/i`);
  }
  const n = (x) => Math.round(Number(x ?? 0)).toLocaleString("nl-BE");
  const table = (title, rows, key) => {
    console.log(`\n== ${title} ==`);
    if (!rows?.length) return console.log("(geen)");
    console.log("klikken  vertoningen  CTR    positie  " + key);
    for (const r of rows) {
      const ctr = r.impressions ? ((100 * r.clicks) / r.impressions).toFixed(1) + "%" : "-";
      console.log(
        `${n(r.clicks).padStart(7)}  ${n(r.impressions).padStart(11)}  ${ctr.padStart(5)}  ${Number(
          r.avg_position ?? r.position ?? 0,
        )
          .toFixed(1)
          .padStart(7)}  ${r.key ?? r.label ?? JSON.stringify(r)}`,
      );
    }
  };
  console.log(`Periode: ${s.period.from} t/m ${s.period.to}`);
  table("Talen", s.languages, "taal");
  table("Soort pagina", s.kinds, "soort");
  table("Landen", s.countries, "land");
  table("Top-zoekwoorden", s.topQueries, "zoekwoord");
  if (s.topPages) table("Pagina's", s.topPages, "pagina");
  table("Kansen (positie 8-15)", s.opportunities, "zoekwoord");
  table("Vragen", s.questions, "vraag");
}

const mode = process.argv[2] ?? "nightly";
if (mode === "nightly") await syncDays([5, 4, 3, 2, 1].map(day));
else if (mode === "history") {
  // 16 months back (Google keeps 16 months), oldest first.
  const days = [];
  for (let i = 486; i >= 1; i--) days.push(day(i));
  await syncDays(days);
} else if (mode === "ideas") await ideas();
else if (mode === "report") await report();
else throw new Error(`Unknown mode ${mode}`);
