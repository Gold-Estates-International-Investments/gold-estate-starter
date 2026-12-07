#!/usr/bin/env node
/**
 * SEO & Content (PMS): GitHub Action "SEO".
 *   node run.mjs nightly   the last 5 days again (Google is 2–3 days behind)
 *   node run.mjs history   16 months, once (oldest first; days already fetched are redone)
 *   node run.mjs ideas     this week's "Wat maken we?": Claude proposes 5 topics
 * With GOOGLE_SERVICE_ACCOUNT_JSON (GitHub secret, since Dec 2026) this task fetches the figures
 * from Google itself and sends them in parts (import action gsc_save_rows); without it the site
 * fetches them (secret GSC_SERVICE_ACCOUNT_JSON in AI Studio, action gsc_sync), as before.
 * Every nightly or history run is logged in PMS → SEO → Dashboard (source "gsc").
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

/** One day from Google by this task itself (service account), saved in parts of 5,000 rows. */
async function fetchDay(date, compact) {
  const { googleToken, SCOPE, GSC_PROPERTY, json } = await import("../seo-data/lib.mjs");
  const token = await googleToken(SCOPE.gscRead);
  const query = (body) =>
    json(
      `https://searchconsole.googleapis.com/webmasters/v3/sites/${encodeURIComponent(GSC_PROPERTY)}/searchAnalytics/query`,
      {
        method: "POST",
        headers: { Authorization: `Bearer ${token}`, "content-type": "application/json" },
        body: JSON.stringify(body),
      },
    ).then((r) => r.rows ?? []);
  const common = { startDate: date, endDate: date, type: "web", dataState: "all" };
  const totals = (await query({ ...common, dimensions: ["date"] }))[0];
  const rows = [];
  for (let start = 0; start < 50_000; start += 25_000) {
    const page = await query({
      ...common,
      dimensions: compact ? ["query", "page", "country"] : ["query", "page", "country", "device"],
      rowLimit: 25_000,
      startRow: start,
    });
    rows.push(...page);
    if (page.length < 25_000) break;
  }
  const mapped = rows.map((r) => ({
    query: r.keys?.[0] ?? "",
    page: r.keys?.[1] ?? "",
    country: r.keys?.[2] ?? "",
    ...(compact ? {} : { device: r.keys?.[3] ?? "" }),
    clicks: r.clicks,
    impressions: r.impressions,
    ctr: r.ctr,
    position: r.position,
  }));
  const parts = Math.max(1, Math.ceil(mapped.length / 5000));
  for (let i = 0; i < parts; i++)
    await api({
      action: "gsc_save_rows",
      date,
      compact,
      first: i === 0,
      rows: mapped.slice(i * 5000, (i + 1) * 5000),
      ...(i === parts - 1
        ? {
            totals: {
              clicks: totals?.clicks ?? 0,
              impressions: totals?.impressions ?? 0,
              position: totals?.position ?? null,
              rows: mapped.length,
            },
          }
        : {}),
    });
  return { rows: mapped.length, clicks: totals?.clicks ?? 0, truncated: mapped.length >= 50_000 };
}

const OWN_FETCH = Boolean(process.env.GOOGLE_SERVICE_ACCOUNT_JSON);

async function syncDays(dates) {
  let failed = 0;
  let rowsTotal = 0;
  let clicksTotal = 0;
  const errors = [];
  // Days older than 4 months: without the device split (much less room in the database).
  const compactBefore = day(120);
  for (const date of dates) {
    for (let attempt = 1; attempt <= 3; attempt++) {
      try {
        const r = OWN_FETCH
          ? await fetchDay(date, date < compactBefore)
          : await api({ action: "gsc_sync", date, compact: date < compactBefore });
        rowsTotal += r.rows;
        clicksTotal += Math.round(r.clicks);
        console.log(
          `${date}: ${r.rows} rows, ${Math.round(r.clicks)} clicks${r.truncated ? "  ⚠ 50,000-row limit reached" : ""}`,
        );
        break;
      } catch (err) {
        if (attempt === 3) {
          failed++;
          errors.push(`${date}: ${err.message}`);
          console.error(`${date}: ${err.message}`);
        } else await new Promise((r) => setTimeout(r, 5000 * attempt));
      }
    }
  }
  if (failed) process.exitCode = 1;
  // Shown in PMS → SEO → Dashboard (db/pms/092; before 092 this simply fails quietly).
  const { GITHUB_SERVER_URL, GITHUB_REPOSITORY, GITHUB_RUN_ID } = process.env;
  await api({
    action: "seo_run_log",
    source: "gsc",
    ok: failed === 0,
    items: rowsTotal,
    summary: `${dates.length - failed} van ${dates.length} dagen opgehaald (${dates[0]} t/m ${dates.at(-1)}) ${OWN_FETCH ? "door de GitHub-taak zelf" : "via de site"}: ${rowsTotal} rijen, ${clicksTotal} klikken.${errors.length ? ` Fouten: ${errors.slice(0, 3).join("; ")}` : ""}`,
    run_url: GITHUB_RUN_ID
      ? `${GITHUB_SERVER_URL}/${GITHUB_REPOSITORY}/actions/runs/${GITHUB_RUN_ID}`
      : null,
  }).catch((e) => console.log(`(run not logged: ${String(e).slice(0, 120)})`));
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
