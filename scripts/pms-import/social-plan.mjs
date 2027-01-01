#!/usr/bin/env node
/**
 * Social planner (db/pms/073): every night the posts for the coming 7 days are planned and sent
 * to HighLevel's Social Planner, which publishes them on their date.
 *   Facebook + Instagram: Monday, Wednesday, Friday 18:30 and Sunday 11:00: new articles and
 *                         guides first (only once they are online), else a home.
 *   LinkedIn:             Tuesday and Thursday 08:30: guides and investing / Dubai articles; every
 *                         other Thursday a carousel of four homes.
 *   Google Business:      Tuesday 10:00: the most important news of the week (a new guide, else
 *                         an article, else a striking home).
 * Claude writes the text per channel in Dutch (for Belgian and Dutch readers). The same item is
 * never posted twice on a channel.
 * Founder's own posts: on his personal accounts (found automatically, see social.server.ts) a
 * separate post in his own voice about something Gold Estates publishes, a few hours after the
 * company post: LinkedIn, Facebook and Instagram 2 times a week each, always with a call to action.
 * Env: SITE_URL, IMPORT_TOKEN, ANTHROPIC_API_KEY (opt.
 * ANTHROPIC_WORKSPACE_ID), DRY_RUN=1 (plan and show, send nothing).
 */
import { appendFileSync } from "node:fs";
import { HOUSE_STYLE } from "./house-style.mjs";
import Anthropic from "@anthropic-ai/sdk";
import { trackUsage } from "./usage.mjs";
import {
  brusselsDay,
  pickMarket,
  shareOf,
  weekOf,
  windowCounts,
} from "../../src/lib/content-mix.ts";

const SITE_URL = (process.env.SITE_URL ?? "").replace(/\/$/, "");
const TOKEN = process.env.IMPORT_TOKEN ?? "";
if (!SITE_URL || TOKEN.length < 24) throw new Error("SITE_URL and IMPORT_TOKEN are required.");
const DRY = process.env.DRY_RUN === "1";
// Test only: plan this many weeks ahead (one week after the other) and write no texts.
const WEEKS = DRY ? Math.max(1, Math.min(6, Number(process.env.WEEKS ?? 1))) : 1;
const NO_TEXT = DRY && process.env.NO_TEXT === "1";
/** Days added to "now" while a test plans the weeks after this one. */
let OFFSET = 0;
const NOW = () => Date.now() + OFFSET * 864e5;
// Was Opus (owner's choice, 3 Dec); Sonnet since the cost plan Bruno approved on 17 Dec 2026.
const MODEL = "claude-sonnet-5-5";
const anthropic = trackUsage(
  new Anthropic({
    maxRetries: 6,
    ...(process.env.ANTHROPIC_WORKSPACE_ID
      ? { defaultHeaders: { "anthropic-workspace-id": process.env.ANTHROPIC_WORKSPACE_ID } }
      : {}),
  }),
  "social",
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

// ── Brussels time ────────────────────────────────────────────────────────────────────────

/** ISO time of a Brussels clock time on the day `days` from today. */
function brussels(days, hhmm) {
  const d = new Date(NOW() + days * 864e5);
  const ymd = new Intl.DateTimeFormat("en-CA", { timeZone: "Europe/Brussels" }).format(d);
  const [h, m] = hhmm.split(":").map(Number);
  // Offset of Brussels on that day (60 or 120 minutes).
  const probe = new Date(`${ymd}T12:00:00Z`);
  const local = new Date(probe.toLocaleString("en-US", { timeZone: "Europe/Brussels" }));
  const utcAsLocal = new Date(probe.toLocaleString("en-US", { timeZone: "UTC" }));
  const offset = Math.round((local - utcAsLocal) / 60000);
  const utc = new Date(`${ymd}T00:00:00Z`).getTime() + (h * 60 + m - offset) * 60000;
  return new Date(utc).toISOString();
}
const weekday = (days) =>
  new Intl.DateTimeFormat("en-GB", { timeZone: "Europe/Brussels", weekday: "short" }).format(
    new Date(NOW() + days * 864e5),
  );
const weekNo = (iso) => Math.floor(Date.parse(iso) / (7 * 864e5));

// ── the plan ─────────────────────────────────────────────────────────────────────────────

// HighLevel must answer and pages must be chosen in the PMS, else nothing is planned for that
// channel (no texts for nothing). A test run plans every channel.
let targets = {
  bedrijf: ["facebook", "instagram", "linkedin", "google"],
  eigenaar: ["linkedin", "facebook"],
  ownerFirst: "",
};
try {
  const t = await api({ action: "social_targets" });
  targets = DRY ? { ...targets, ownerFirst: t.ownerFirst } : t;
} catch (err) {
  if (!DRY) {
    console.log(
      `HighLevel not reachable yet (${err.message.slice(0, 160)}): nothing planned tonight.`,
    );
    process.exit(0);
  }
}
console.log(
  `Gold Estates pages: ${targets.bedrijf.join(", ") || "none"} · founder's own accounts: ${targets.eigenaar.join(", ") || "none"}`,
);
if (!targets.bedrijf.length && !targets.eigenaar.length) process.exit(0);
const on = (ch) => targets.bedrijf.includes(ch);

const { items, homes, planned } = await api({ action: "social_candidates" });
const vk = (voice) => (voice === "eigenaar" ? "e|" : "");
const done = new Set(planned.map((p) => `${vk(p.voice)}${p.channel}|${p.kind}|${p.ref}`));
const used = (channel, kind, ref, voice) => done.has(`${vk(voice)}${channel}|${kind}|${ref}`);
const take = (channel, kind, ref, voice) => done.add(`${vk(voice)}${channel}|${kind}|${ref}`);

const plan = [];
const homeQueue = homes.slice();
function nextHome(channel, voice, market) {
  const i = homeQueue.findIndex(
    (h) => !used(channel, "property", h.ref, voice) && (!market || h.market === market),
  );
  return i >= 0 ? homeQueue.splice(i, 1)[0] : null;
}
function nextItem(channel, at, filter = () => true, voice) {
  // An article or guide that went online the same day comes first (articles go out on Monday,
  // Wednesday and Friday at 09:00, the evening post shows it), then guides, then the oldest.
  const fresh = (it) => Date.parse(at) - Date.parse(it.at) < 36 * 36e5;
  return items
    .filter(
      (it) =>
        Date.parse(it.at) <= Date.parse(at) && !used(channel, it.kind, it.ref, voice) && filter(it),
    )
    .sort(
      (a, b) =>
        (fresh(a) ? -1 : 0) - (fresh(b) ? -1 : 0) ||
        (a.kind === "guide" ? -1 : 0) - (b.kind === "guide" ? -1 : 0) ||
        Date.parse(a.at) - Date.parse(b.at),
    )[0];
}

// ── when: learned from the results ──────────────────────────────────────────────────────
// Every post has its own link code; the site counts the visits by people through it and the
// leads with that code (db/pms/074). Per channel the planner scores each weekday + hour by the
// average result (visits + 25 × leads) of earlier posts at that time, and picks the best ones,
// one per day. Times never tried get a bonus, and from 8 posts on one post a week goes to a
// time that was tried least ("exploring"), so better times are found. Without results yet the
// starting schedule below is used.
const SLOTS = {
  facebook: {
    perWeek: 4,
    hours: ["08:00", "12:30", "18:30", "20:30"],
    days: ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"],
    start: ["Mon 18:30", "Wed 18:30", "Fri 18:30", "Sun 11:00"],
  },
  instagram: {
    perWeek: 4,
    hours: ["08:00", "12:30", "18:30", "20:30"],
    days: ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"],
    start: ["Mon 18:30", "Wed 18:30", "Fri 18:30", "Sun 11:00"],
  },
  linkedin: {
    perWeek: 2,
    hours: ["08:30", "12:00", "17:30"],
    days: ["Mon", "Tue", "Wed", "Thu", "Fri"],
    start: ["Tue 08:30", "Thu 08:30"],
  },
  google: {
    perWeek: 1,
    hours: ["10:00", "15:00"],
    days: ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat"],
    start: ["Tue 10:00"],
  },
};
// The founder's own accounts: twice a week per channel, learned separately.
const OWNER_SLOTS = {
  linkedin: {
    perWeek: 2,
    hours: ["07:45", "12:15", "17:45"],
    days: ["Mon", "Tue", "Wed", "Thu", "Fri"],
    start: ["Wed 07:45", "Fri 12:15"],
  },
  facebook: {
    perWeek: 2,
    hours: ["12:30", "19:30", "21:00"],
    days: ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"],
    start: ["Tue 19:30", "Sat 12:30"],
  },
  instagram: {
    perWeek: 2,
    hours: ["12:30", "19:30", "21:00"],
    days: ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"],
    start: ["Tue 19:30", "Sat 12:30"],
  },
};
const history = DRY ? [] : await api({ action: "social_history" }).catch(() => []);
const slotKey = (iso) => {
  const d = new Date(iso);
  const wd = new Intl.DateTimeFormat("en-GB", {
    timeZone: "Europe/Brussels",
    weekday: "short",
  }).format(d);
  const hm = new Intl.DateTimeFormat("en-GB", {
    timeZone: "Europe/Brussels",
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  }).format(d);
  return `${wd} ${hm}`;
};
const value = (h) => h.clicks + 25 * h.leads;

/** The times for one channel in the coming 7 days, best first, one per day. */
function chooseTimes(channel, voice = "bedrijf") {
  const cfg = voice === "eigenaar" ? OWNER_SLOTS[channel] : SLOTS[channel];
  const past = history.filter(
    (h) =>
      h.channel === channel &&
      (h.voice ?? "bedrijf") === voice &&
      Date.parse(h.scheduled_at) < NOW() - 2 * 864e5,
  );
  const stats = new Map();
  for (const h of past) {
    const k = slotKey(h.scheduled_at);
    const s0 = stats.get(k) ?? { n: 0, sum: 0 };
    stats.set(k, { n: s0.n + 1, sum: s0.sum + value(h) });
  }
  const N = past.length;
  const mean = N ? past.reduce((t, h) => t + value(h), 0) / N : 0;
  const options = [];
  for (let d = 1; d <= 7; d++) {
    const day = weekday(d);
    if (!cfg.days.includes(day)) continue;
    const hours = new Set([
      ...cfg.hours,
      ...cfg.start.filter((x) => x.startsWith(day)).map((x) => x.slice(4)),
    ]);
    for (const hm of hours) {
      const k = `${day} ${hm}`;
      const st = stats.get(k);
      const avg = st ? st.sum / st.n : mean;
      const bonus = (mean || 1) * 0.6 * Math.sqrt(Math.log(N + 2) / ((st?.n ?? 0) + 1));
      const startBonus = N < 8 && cfg.start.includes(k) ? 1000 : 0;
      options.push({ d, k, at: brussels(d, hm), score: avg + bonus + startBonus, n: st?.n ?? 0 });
    }
  }
  options.sort((x, y) => y.score - x.score);
  // The planner runs every night: count what is already planned for the coming 7 days, so the
  // week never gets more than perWeek posts, and never two days in a row on one account.
  const dayOf = (iso) => iso.slice(0, 10);
  const plannedDays = new Set(
    planned
      .filter(
        (p) =>
          p.channel === channel &&
          (p.voice ?? "bedrijf") === voice &&
          Date.parse(p.scheduled_at) > NOW() - 864e5 &&
          Date.parse(p.scheduled_at) < NOW() + 8 * 864e5,
      )
      .map((p) => dayOf(p.scheduled_at)),
  );
  const near = (iso) => {
    const t = Date.parse(`${dayOf(iso)}T12:00:00Z`);
    return [-1, 0, 1].some((k) => taken.has(new Date(t + k * 864e5).toISOString().slice(0, 10)));
  };
  const taken = new Set(plannedDays);
  const room = Math.max(
    0,
    cfg.perWeek - [...plannedDays].filter((d) => d >= dayOf(new Date(NOW()).toISOString())).length,
  );
  const picked = [];
  const days = new Set();
  for (const o of options) {
    if (picked.length >= room) break;
    if (days.has(o.d) || near(o.at)) continue;
    picked.push(o);
    days.add(o.d);
    taken.add(dayOf(o.at));
  }
  // Exploring: one post a week at the least-tried time (from 8 results on, 2+ posts a week).
  if (N >= 8 && cfg.perWeek >= 2 && picked.length) {
    const last = picked[picked.length - 1];
    taken.delete(dayOf(last.at));
    const tryMe = options.filter((o) => !days.has(o.d) && !near(o.at)).sort((x, y) => x.n - y.n)[0];
    if (tryMe) picked[picked.length - 1] = tryMe;
    taken.add(dayOf(picked[picked.length - 1].at));
  }
  return picked.sort((x, y) => Date.parse(x.at) - Date.parse(y.at));
}

// ── Spain / Dubai: the mix of PMS → Blog (default 60/40) per channel and account, counted over
// the last 7 days with the posts already planned or sent (src/lib/content-mix.ts). Each post gets the
// market that brings the share closest; then the newest article or guide of that market, else
// a home of that market, else (nothing of that market) the other market.
const cp = await api({ action: "content_plan" }).catch((err) => {
  console.warn(`content_plan not available (${err.message.slice(0, 120)}): no mix this run.`);
  return null;
});
// A test over several weeks also shows the planned articles that are not online yet (approved or
// still waiting for approval), as the planner will see them once they are online.
if (NO_TEXT && cp)
  for (const p of cp.posts)
    if (Date.parse(p.at) > Date.now() && !items.some((it) => it.ref === String(p.id)))
      items.push({
        kind: p.kind,
        ref: String(p.id),
        topic: p.market === "ae" ? "dubai" : "regions",
        market: p.market,
        at: p.at,
        title: `${p.title}${p.status === "review" ? " (wacht op goedkeuring)" : ""}`,
        excerpt: "",
        link: SITE_URL,
        images: [],
      });
const mixOf = (channel, voice) => [
  ...(cp?.social ?? [])
    .filter((x) => x.channel === channel && (x.voice ?? "bedrijf") === voice)
    .map((x) => ({ at: x.at, market: x.market })),
  ...plan
    .filter((x) => x.channel === channel && (x.voice ?? "bedrijf") === voice)
    .map((x) => ({ at: x.at, market: x.market })),
];
const wantMarket = (channel, voice, at) =>
  // Counted over the last 7 days, not 4 weeks (Bruno, 21 Dec 2026): every week itself is ~60/40,
  // instead of whole weeks of one market to make up for earlier weeks.
  cp ? pickMarket(mixOf(channel, voice), at, cp.esPct, 7) : null;
const marketOf = (kind, item, m) => (kind === "carousel" ? m : (item.market ?? "es"));
const other = (m) => (m === "es" ? "ae" : "es");

function planWeek() {
  for (const channel of ["facebook", "instagram", "linkedin", "google"]) {
    if (!on(channel)) continue;
    const times = chooseTimes(channel);
    times.forEach((t, i) => {
      const at = t.at;
      const m = wantMarket(channel, "bedrijf", at);
      // LinkedIn: the second post of every other week is a carousel of four homes.
      if (channel === "linkedin" && i === 1 && weekNo(at) % 2 === 0) {
        const free = (mk) =>
          homes.filter((h) => !used("linkedin", "property", h.ref) && (!mk || h.market === mk));
        const four = (free(m).length >= 4 ? free(m) : free(null)).slice(0, 4);
        if (four.length === 4) {
          const ref = four
            .map((h) => h.ref)
            .join("+")
            .slice(0, 200);
          // The link goes to the listings page (the four homes are on it via the photos).
          const list = new URL(four[0].link);
          list.pathname = list.pathname.replace(/\/[^/]*$/, "");
          plan.push({
            channel,
            kind: "carousel",
            item: { ref, homes: four, link: list.toString() },
            at,
            market: four[0].market ?? "es",
          });
          four.forEach((h) => take("linkedin", "property", h.ref));
          return;
        }
      }
      const filter =
        channel === "linkedin"
          ? (x) => x.kind === "guide" || ["invest", "dubai"].includes(x.topic)
          : () => true;
      const inMarket = (mk) => (x) => filter(x) && (!mk || x.market === mk);
      const choose = () => {
        for (const mk of m ? [m, other(m)] : [null]) {
          const it = nextItem(channel, at, inMarket(mk));
          if (it) return { kind: it.kind, item: it };
          const h = nextHome(channel, undefined, mk);
          if (h) return { kind: "property", item: h };
        }
        return null;
      };
      const pick = choose();
      if (!pick) return;
      plan.push({
        channel,
        kind: pick.kind,
        item: pick.item,
        at,
        learned: history.length > 0,
        market: marketOf(pick.kind, pick.item, m),
      });
      take(channel, pick.kind, pick.item.ref);
    });
  }

  // The founder's own posts: about what Gold Estates publishes (newest guides and articles first,
  // else a home), never the same item twice on his account, at least 3 hours after the company
  // post of that item on the same channel. Same mix, counted on his own accounts.
  for (const channel of ["linkedin", "facebook", "instagram"]) {
    if (!targets.eigenaar.includes(channel)) continue;
    for (const t of chooseTimes(channel, "eigenaar")) {
      const m = wantMarket(channel, "eigenaar", t.at);
      const linkedinOk = (x) =>
        channel !== "linkedin" || x.kind === "guide" || ["invest", "dubai"].includes(x.topic);
      const choose = () => {
        for (const mk of m ? [m, other(m)] : [null]) {
          const company = plan.find(
            (p) =>
              p.channel === channel &&
              p.kind !== "carousel" &&
              (!mk || p.market === mk) &&
              Date.parse(p.at) <= Date.parse(t.at) - 3 * 36e5 &&
              !used(channel, p.kind, p.item.ref, "eigenaar"),
          );
          if (company) return { kind: company.kind, item: company.item };
          const it = nextItem(
            channel,
            t.at,
            (x) => linkedinOk(x) && (!mk || x.market === mk),
            "eigenaar",
          );
          if (it) return { kind: it.kind, item: it };
          const h = nextHome(channel, "eigenaar", mk);
          if (h) return { kind: "property", item: h };
        }
        return null;
      };
      const pick = choose();
      if (!pick) continue;
      plan.push({
        channel,
        voice: "eigenaar",
        kind: pick.kind,
        item: pick.item,
        at: t.at,
        market: marketOf(pick.kind, pick.item, m),
      });
      take(channel, pick.kind, pick.item.ref, "eigenaar");
    }
  }
}

// One week (every night); a test can plan several weeks, one after the other.
for (let w = 0; w < WEEKS; w++) {
  OFFSET = 7 * w;
  const before = plan.length;
  planWeek();
  // The next week sees this week's posts as planned.
  for (const p of plan.slice(before))
    planned.push({
      channel: p.channel,
      kind: p.kind,
      ref: p.item.ref,
      scheduled_at: p.at,
      voice: p.voice ?? "bedrijf",
    });
}
OFFSET = 0;

if (DRY) {
  const name = {
    facebook: "Facebook",
    instagram: "Instagram",
    linkedin: "LinkedIn",
    google: "Google Business",
  };
  const kindNl = { article: "artikel", guide: "gids", property: "woning", carousel: "4 woningen" };
  const sorted = plan.slice().sort((a, b) => Date.parse(a.at) - Date.parse(b.at));
  const out = [
    `## Social planner – proefrun, ${WEEKS} week/weken${cp ? `, Spanje ${cp.esPct}% / Dubai ${100 - cp.esPct}%` : ""}`,
    "",
    "| Dag | Uur | Kanaal | Markt | Soort | Onderwerp |",
    "|---|---|---|---|---|---|",
    ...sorted.map(
      (p) =>
        `| ${brusselsDay(p.at)} | ${new Date(p.at).toLocaleTimeString("nl-BE", { timeZone: "Europe/Brussels", hour: "2-digit", minute: "2-digit" })} | ${name[p.channel]}${p.voice === "eigenaar" ? " (oprichter)" : ""} | ${p.market === "ae" ? "Dubai" : "Spanje"} | ${kindNl[p.kind]} | ${(p.kind === "carousel" ? "Vier woningen uit ons aanbod" : p.item.title).replace(/\|/g, "/")} |`,
    ),
    "",
    "| Week van | Spanje | Dubai | Aandeel Spanje |",
    "|---|---|---|---|",
  ];
  for (const w of [...new Set(sorted.map((p) => weekOf(p.at)))]) {
    const c = { es: 0, ae: 0 };
    for (const p of sorted) if (weekOf(p.at) === w) c[p.market] += 1;
    out.push(`| ${w} | ${c.es} | ${c.ae} | ${shareOf(c)}% |`);
  }
  const all = { es: 0, ae: 0 };
  for (const p of sorted) all[p.market] += 1;
  out.push(`| **totaal** | ${all.es} | ${all.ae} | ${shareOf(all)}% |`);
  for (const ch of Object.keys(name)) {
    const c = { es: 0, ae: 0 };
    for (const p of sorted) if (p.channel === ch) c[p.market] += 1;
    if (c.es + c.ae)
      out.push(`- ${name[ch]}: ${c.es} Spanje, ${c.ae} Dubai (${shareOf(c)}% Spanje)`);
  }
  // The real share: what was already planned or sent (all channels) plus this plan.
  if (cp) {
    const end = Date.now() + 7 * WEEKS * 864e5;
    const both = [
      ...cp.social.filter((x) => Date.parse(x.at) <= end),
      ...sorted.map((p) => ({ at: p.at, market: p.market })),
    ];
    out.push(
      "",
      "Met wat al gepland of verstuurd is (alle kanalen):",
      "",
      "| Week van | Spanje | Dubai | Aandeel Spanje |",
      "|---|---|---|---|",
    );
    for (const w of [...new Set(both.map((p) => weekOf(p.at)))].sort()) {
      const c = { es: 0, ae: 0 };
      for (const p of both) if (weekOf(p.at) === w) c[p.market] += 1;
      out.push(`| ${w} | ${c.es} | ${c.ae} | ${shareOf(c)}% |`);
    }
    const win = (at) => {
      const c = windowCounts(both, new Date(at).toISOString());
      return `${shareOf(c)}% Spanje (${c.es} Spanje, ${c.ae} Dubai)`;
    };
    out.push(
      "",
      `- Afgelopen 4 weken (tot vandaag): ${win(Date.now())}`,
      `- 4 weken tot het einde van deze test: ${win(end)}`,
    );
  }
  console.log(out.join("\n"));
  if (process.env.GITHUB_STEP_SUMMARY)
    appendFileSync(process.env.GITHUB_STEP_SUMMARY, out.join("\n") + "\n");
  if (NO_TEXT) process.exit(0);
}
console.log(`${plan.length} post(s) planned for the coming ${7 * WEEKS} days.`);
if (!plan.length) process.exit(0);

// ── the texts ────────────────────────────────────────────────────────────────────────────

// Every post ends with a call to action: to the website (where the leads come in) and to follow us.
const CTA = {
  guide:
    "the reader downloads the free guide (as a pdf, with checklist and cost overview) on our website",
  article: "the reader reads the full article on our website and asks our adviser a question there",
  property: "the reader views the home on our website and asks for more information or a viewing",
  carousel:
    "the reader views these homes on our website and asks our adviser for a selection that fits",
};
const STYLE = {
  facebook:
    "Facebook: warm and inviting, 2-4 short paragraphs, 0-2 emoji, no hashtags. End with one clear call to action and the link on its own line, then one short line inviting people to follow the page for new homes and tips.",
  instagram:
    "Instagram: an engaging first line (the hook), 2-3 short paragraphs, a clear call to action ('Link in bio' – links are not clickable here), one short line inviting people to follow @goldestatesspain and to save or share the post, then 6-10 relevant hashtags on the last line (#Dubai #Spanje #CostaBlanca #vastgoed …). No URL.",
  linkedin:
    "LinkedIn: professional and factual, for investors and entrepreneurs, 3-5 short paragraphs with one concrete insight, a clear call to action with the link, and one line inviting people to follow the page. 2-4 hashtags.",
  google:
    "Google Business: short (max 900 characters), factual, no hashtags, no emoji, no phone number; end with a call to action that matches the 'Meer informatie' button (do not repeat the URL).",
};
const schema = (comment) => ({
  type: "object",
  properties: { text: { type: "string" }, ...(comment ? { comment: { type: "string" } } : {}) },
  required: comment ? ["text", "comment"] : ["text"],
  additionalProperties: false,
});
// Our own first comment under the post (db/pms/110), a draft for PMS → Social. Not on Google
// Business (no comments) and not on the founder's LinkedIn profile (HighLevel can't manage it).
const hasComment = (p) =>
  p.channel !== "google" && !(p.channel === "linkedin" && p.voice === "eigenaar");
const COMMENT = (p) =>
  `\n\nAlso write "comment": the first comment that ${p.voice === "eigenaar" ? "he himself" : "we ourselves"} place under this post. 1-3 short sentences that sound like a person typing: one concrete, easy question about this exact subject that readers like to answer from their own plans or experience${p.channel === "instagram" ? "; no URL and no hashtags" : ", then the link given above on its own line; no hashtags"}. Do not repeat sentences of the post, no standard phrases ("Bij vragen mag je altijd…", "Laat het ons weten in de reacties"), no facts that are not given.`;

// The founder's voice (his own wish): a farmer's son with a no-nonsense, hard-working builder's
// way of talking, and a soft heart. His name comes from the PMS at run time, never from here.
const OWNER = (first) =>
  `You write a post for the founder's own personal account${first ? ` (his name is ${first})` : ""}. He is the founder, owner and driving force behind Gold Estates. His background (his own words, true facts you may use): an entrepreneur through and through, doing business since he was 10-12 years old; in construction since he was 18 and knows building inside out; since 2016 also a project developer together with his partner Bruno Van Den Driessche. His line: "put my construction experience and Bruno's skills as a developer in one box, shake it, and you get Gold Estates" – the right people in the right place, the right properties for the right people. His motto, in English: "We don't sell properties. We change lives." Use this background now and then, not in every post. Write in the first person, as him. His style: a farmer's son, straight talk like a hard-working builder – short sentences, plain words, no sales talk or corporate fluff, a bit of dry humour – but with a soft heart: he genuinely cares that people buy safely and well. It must be clear that this is something Gold Estates (his company) made or offers and that he shares it because it is worth it ("Bij Gold Estates hebben we…", "Mijn team heeft…"). Do not invent personal stories, anecdotes or facts about him; an opinion or a plain piece of advice is fine. Not a copy of a company post: his own angle in 2-4 short paragraphs.`;
const OWNER_STYLE = {
  linkedin:
    "LinkedIn (personal profile): start with one strong, plain first line. End with a clear call to action with the link on its own line, and one line inviting people to follow the Gold Estates page and to connect with him. 2-3 hashtags.",
  facebook:
    "Facebook (personal page): warm, plain, 0-1 emoji, no hashtags. End with a clear call to action and the link on its own line, and one line inviting people to follow Gold Estates for new homes and tips.",
  instagram:
    "Instagram (personal profile): strong first line, short paragraphs, call to action 'link in de bio van @goldestatesspain' (links are not clickable here), one line inviting people to follow @goldestatesspain, then 4-6 hashtags. No URL.",
};

async function write(p) {
  const it = p.item;
  // Instagram gets no link at all: with one, the writer added a note about it under the post.
  const link = p.channel === "instagram" ? "" : `Link: ${it.link}`;
  const about =
    p.kind === "carousel"
      ? `A carousel of four homes we offer:\n${it.homes.map((h) => `- ${h.title} (${h.place}, from €${Math.round(h.price).toLocaleString("nl-BE")}${h.beds ? `, ${h.beds} slaapkamers` : ""})`).join("\n")}\n${link}`
      : p.kind === "property"
        ? `A home we offer: ${it.title}, ${it.place}, from €${Math.round(it.price).toLocaleString("nl-BE")}${it.beds ? `, ${it.beds} slaapkamers` : ""}${it.m2 ? `, ${Math.round(it.m2)} m²` : ""}. ${link}`
        : `A new ${p.kind === "guide" ? "free guide" : "blog article"} on our site: "${it.title}". ${it.excerpt}\n${link}`;
  const msg = await anthropic.messages
    .stream({
      model: MODEL,
      max_tokens: 2000,
      output_config: {
        effort: "low",
        format: { type: "json_schema", schema: schema(hasComment(p)) },
      },
      system: `${p.voice === "eigenaar" ? `${OWNER(targets.ownerFirst)}\n\n` : ""}You write social media posts for Gold Estates, a Belgian-run real estate company that helps Belgian and Dutch buyers buy homes in Spain and Dubai. Write in Dutch that reads well in Flanders and the Netherlands ("je"). No promises of returns, price growth or visas; never mention commissions, promotions or other companies. Only facts given to you.${HOUSE_STYLE}`,
      messages: [
        {
          role: "user",
          content: `${p.voice === "eigenaar" ? OWNER_STYLE[p.channel] : STYLE[p.channel]}\nCall to action: ${CTA[p.kind]}. ${link ? "Use exactly the link given (it carries our tracking code). " : ""}The text is published automatically, word for word: write only the post itself, never a remark, note or instruction for whoever posts it.\n\n${about}${hasComment(p) ? COMMENT(p) : ""}`,
        },
      ],
    })
    .finalMessage();
  if (msg.stop_reason === "refusal") throw new Error("refusal");
  return JSON.parse(
    msg.content
      .filter((b) => b.type === "text")
      .map((b) => b.text)
      .join(""),
  );
}

// Every post its own code (utm_campaign "sp-…"): the site counts visits and leads per post.
const stamp = (iso) => iso.replace(/[^0-9]/g, "").slice(0, 12);
for (const p of plan) {
  p.campaign = `sp-${p.channel.slice(0, 2)}-${p.voice === "eigenaar" ? "e-" : ""}${p.kind[0]}-${stamp(p.at)}`;
  const u = new URL(p.item.link);
  u.searchParams.set("utm_source", p.channel);
  u.searchParams.set("utm_medium", "social");
  u.searchParams.set("utm_campaign", p.campaign);
  p.item = { ...p.item, link: u.toString() };
}

const rows = [];
for (const p of plan) {
  try {
    const { text, comment } = await write(p);
    const it = p.item;
    rows.push({
      channel: p.channel,
      kind: p.kind,
      ref: it.ref,
      title: p.kind === "carousel" ? "Vier woningen uit ons aanbod" : it.title,
      text: text.slice(0, 3000),
      link: it.link,
      images:
        p.kind === "carousel"
          ? it.homes.map((h) => h.image)
          : p.kind === "property"
            ? [it.image]
            : it.images,
      scheduled_at: p.at,
      campaign: p.campaign,
      voice: p.voice ?? "bedrijf",
      comment: comment?.slice(0, 1500),
    });
  } catch (err) {
    console.warn(`${p.channel} ${p.item.ref}: no text (${err.message})`);
  }
}
if (!rows.length) {
  // Nothing written (e.g. the monthly Claude cap): no error, the cap has its own PMS alert.
  console.log("No posts written this run; nothing to save.");
  process.exit(0);
}
const res = await api({
  action: "social_save",
  dryRun: DRY,
  rows: rows.map(({ comment: _, ...row }) => row),
});
// Our own first comments: drafts, found back by the post's own link code. Never stops the posts.
const comments = rows.flatMap((r) =>
  r.comment ? [{ campaign: r.campaign, comment: r.comment }] : [],
);
if (!DRY && comments.length)
  await api({ action: "social_comments_save", rows: comments }).catch((err) =>
    console.warn(`comments not saved: ${err.message.slice(0, 160)}`),
  );
const summary = [`## Social planner${DRY ? " (test: niets verstuurd)" : ""}`, ""];
for (const [i, r] of res.results.entries()) {
  const row = rows[i];
  const line = `- ${row.scheduled_at.slice(0, 16).replace("T", " ")} UTC · ${r.channel}${row.voice === "eigenaar" ? " (oprichter)" : ""} · ${row.title}: ${r.status}${r.error ? ` (${r.error})` : ""}`;
  console.log(line);
  summary.push(line);
}
if (DRY)
  for (const r of [...rows.slice(0, 2), ...rows.filter((x) => x.voice === "eigenaar").slice(0, 3)])
    console.log(
      `\n--- ${r.channel}${r.voice === "eigenaar" ? " (oprichter)" : ""} ---\n${r.text}\n\n[eigen reactie] ${r.comment ?? "-"}`,
    );
if (process.env.GITHUB_STEP_SUMMARY)
  appendFileSync(process.env.GITHUB_STEP_SUMMARY, summary.join("\n") + "\n");
if (res.results.length && res.results.every((r) => r.status === "mislukt")) process.exitCode = 1;
