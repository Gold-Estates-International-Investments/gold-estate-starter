#!/usr/bin/env node
/**
 * Ad images for the market report campaigns (Meta: feed, square, story/reel, link), from the
 * landing data of a report (scripts/pms-import/reports/<key>.json, written by write-report.mjs).
 * Two variants per format: "rapport" (the report as a book and the key figures) and "specialist"
 * (the specialist's photo with the report). Light editorial style of the site: dark board, gold.
 *   node report-ads.mjs reports/marktbarometer-dubai.json <cover image URL> <out dir>
 */
import { mkdirSync, readFileSync } from "node:fs";
import { createRequire } from "node:module";
import { join } from "node:path";

const require = createRequire(import.meta.url);
const { chromium } = require("playwright");

const [file, cover, out = "ads", theme = "dark"] = process.argv.slice(2);
// "light": white, black and gold like the website; "dark": the board colour.
const LIGHT = theme === "light";
if (!file || !cover) throw new Error("Usage: report-ads.mjs <report json> <cover url> [out dir]");
const r = JSON.parse(readFileSync(file, "utf8"));
const SITE = "https://gold-estates.com";
const place = r.key.endsWith("dubai") ? "Dubai" : "Spanje";
const photo = `${SITE}/team/${r.specialist.name.toLowerCase().replace(/[^a-z]+/g, "-")}.jpg`;
const first = r.specialist.name.split(" ")[0];
const esc = (s) =>
  String(s ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;");

const FORMATS = {
  feed: [1080, 1350],
  square: [1080, 1080],
  story: [1080, 1920],
  link: [1200, 628],
};

function page(variant, fmt, [w, h]) {
  const wide = w / h > 1.3;
  const tall = h / w > 1.5;
  const stats = r.key_stats
    .slice(0, wide || (variant === "specialist" && h === w) ? 2 : 3)
    .map((s) => `<div class="stat"><b>${esc(s.value)}</b><span>${esc(s.label)}</span></div>`)
    .join("");
  const book = `<div class="book"><img src="${esc(cover)}"><div class="bt">Marktbarometer<br>${place}<small>${esc(r.edition)}</small></div><div class="bb">Gold Estates</div></div>`;
  const person =
    variant === "specialist"
      ? `<div class="person"><img src="${esc(photo)}"><div><b>${esc(r.specialist.name)}</b><span>${esc(r.specialist.role)}</span></div></div>`
      : "";
  const head =
    variant === "specialist"
      ? `${esc(first)} zet de markt van ${place} voor je op een rij`
      : esc(r.headline);
  const k = wide ? 0.62 : tall ? 1.42 : h > w ? 1.2 : variant === "specialist" ? 0.86 : 1.0; // text scale per format
  const px = (n) => `${Math.round(n * k)}px`;
  const bw = wide ? 250 : Math.round(330 * Math.min(k, 1.1));
  return `<!doctype html><html><head><meta charset="utf-8">
<link href="https://fonts.googleapis.com/css2?family=Open+Sans:wght@300;400;600;700&display=swap" rel="stylesheet">
<style>
:root { --gold:#b6a46e; --gold-hi:${LIGHT ? "#73643a" : "#cbbb88"}; --board:${LIGHT ? "#ffffff" : "#0e0f11"}; }
* { box-sizing: border-box; margin: 0; }
body { width:${w}px; height:${h}px; overflow:hidden; background:var(--board); color:${LIGHT ? "#111214" : "#fff"}; font-family:"Open Sans",Arial,sans-serif; position:relative; }
.bg { position:absolute; inset:0; background:url("${esc(cover)}") center/cover; opacity:.35; }
.shade { position:absolute; inset:0; background:${LIGHT ? `linear-gradient(${wide ? "90deg, rgba(255,255,255,.98) 50%, rgba(255,255,255,.8)" : "180deg, rgba(255,255,255,.98) 45%, rgba(255,255,255,.86) 75%, rgba(255,255,255,.96)"})` : `linear-gradient(${wide ? "90deg, rgba(14,15,17,.97) 45%, rgba(14,15,17,.72)" : "180deg, rgba(14,15,17,.97) 40%, rgba(14,15,17,.8) 75%, rgba(14,15,17,.92)"})`}; }
.wrap { position:absolute; inset:0; padding:${wide ? "44px 52px 56px" : `${px(76)} ${px(76)} ${px(96)}`}; display:flex; flex-direction:column; justify-content:space-between; }
.logo { height:${px(48)}; align-self:flex-start; }
.kicker { margin-top:${px(40)}; color:var(--gold-hi); font-size:${px(22)}; font-weight:700; letter-spacing:.16em; text-transform:uppercase; }
h1 { margin-top:${px(18)}; font-weight:400; font-size:${px((wide ? 72 : 68) * (variant === "specialist" ? 0.82 : 1))}; line-height:1.06; letter-spacing:-.02em; max-width:${wide ? 640 : 900}px; }
.row { display:flex; align-items:flex-end; gap:${px(56)}; }
.stats { flex:1; }
.stat { border-top:2px solid var(--gold); padding:${px(16)} 0; }
.stat b { display:block; white-space:nowrap; color:var(--gold-hi); font-weight:400; font-size:${px(54)}; line-height:1.1; }
.stat span { display:block; margin-top:4px; font-size:${px(23)}; line-height:1.3; }
.cta { display:inline-block; white-space:nowrap; margin-top:${px(28)}; background:var(--gold); color:#0e0f11; font-weight:700; font-size:${px(tall ? 22 : 26)}; letter-spacing:.1em; text-transform:uppercase; padding:${px(24)} ${px(38)}; }
.book { flex:none; position:relative; width:${bw}px; aspect-ratio:3/4; background:#16181b; transform:rotate(3deg); box-shadow:inset 8px 0 0 rgba(0,0,0,.35), 0 30px 60px -20px rgba(0,0,0,.8); overflow:hidden; margin-bottom:${px(30)}; }
.book img { position:absolute; inset:0 0 45% 0; width:100%; height:55%; object-fit:cover; }
.book::after { content:""; position:absolute; left:0; right:0; top:55%; height:5px; background:var(--gold); }
.bt { position:absolute; left:8%; right:6%; bottom:20%; color:#fff; font-size:${Math.round(bw * 0.085)}px; font-weight:600; line-height:1.15; }
.bt small { display:block; margin-top:6px; color:#cbbb88; font-size:.62em; font-weight:400; }
.bb { position:absolute; left:8%; bottom:6%; color:#cbbb88; font-size:${Math.round(bw * 0.042)}px; font-weight:700; letter-spacing:.18em; text-transform:uppercase; }
.person { display:flex; align-items:center; gap:22px; margin-top:${px(24)}; }
.person img { width:${px(124)}; height:${px(124)}; border-radius:50%; object-fit:cover; border:3px solid var(--gold); }
.person b { display:block; font-size:${px(30)}; font-weight:600; }
.person span { color:var(--gold-hi); font-size:${px(21)}; }
.foot { position:absolute; left:${wide ? "52px" : px(76)}; right:${wide ? "52px" : px(76)}; bottom:${wide ? "18px" : px(36)}; color:${LIGHT ? "#6a6d72" : "rgba(255,255,255,.6)"}; font-size:${wide ? "12px" : px(16)}; display:flex; justify-content:space-between; gap:20px; }
.side { display:flex; gap:48px; align-items:center; height:100%; }
</style></head><body><div class="bg"></div><div class="shade"></div>
<div class="wrap">${
    wide
      ? `<div class="side"><div style="flex:1"><img class="logo" src="${SITE}/assets/${LIGHT ? "logo-positive" : "logo-negative"}.svg"><p class="kicker">Nieuw · Marktbarometer ${place} · ${esc(r.edition)}</p><h1>${head}</h1>${person}<div class="stats" style="margin-top:20px">${stats}</div><div class="cta">Download de marktbarometer →</div></div>${book}</div>`
      : `<div><img class="logo" src="${SITE}/assets/${LIGHT ? "logo-positive" : "logo-negative"}.svg"><p class="kicker">Nieuw · Marktbarometer ${place} · ${esc(r.edition)}</p><h1>${head}</h1>${person}</div>
<div><div class="row"><div class="stats">${stats}</div>${book}</div><div class="cta">Download de marktbarometer →</div></div>`
  }</div>
<div class="foot"><span>Gratis pdf · in het Nederlands</span><span>${esc(r.licence)}</span></div>
</body></html>`;
}

mkdirSync(out, { recursive: true });
const browser = await chromium.launch();
for (const variant of ["rapport", "specialist"])
  for (const [fmt, size] of Object.entries(FORMATS)) {
    const p = await browser.newPage({ viewport: { width: size[0], height: size[1] } });
    await p.setContent(page(variant, fmt, size), { waitUntil: "networkidle" });
    await p.evaluate(() => document.fonts.ready);
    const name = join(out, `${r.key}-${LIGHT ? "licht-" : ""}${variant}-${fmt}.png`);
    await p.screenshot({ path: name });
    await p.close();
    console.log(name);
  }
await browser.close();
