/**
 * The market report PDF ("Marktbarometer") as a magazine, for the Dutch and Flemish editions:
 * its own colour per market, a cover with the headings of the edition and the team's photos,
 * the key figures large, every list with its number, table, meaning and source, the two
 * checklists to tick, the map (Spain), 9 homes from our offer, the other market, the questions
 * and answers, and a back cover with the specialist. Built from the guide text (its h2 sections
 * and tables, as written by write-report.mjs) and the landing data of the report.
 * Used by guide-pdf.mjs; render() there turns the HTML into the PDF.
 */
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const here = dirname(fileURLToPath(import.meta.url));
const esc = (s) =>
  String(s ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
const strip = (h) =>
  String(h ?? "")
    .replace(/<[^>]+>/g, "")
    .trim();

/** Colours per market: every report its own look in the library. */
export const THEMES = {
  ae: { ink: "#13233d", deep: "#0c1829", soft: "#eef1f6", accent: "#c9a96e", accentInk: "#8a6d33" },
  es: { ink: "#0f4f56", deep: "#0a3a40", soft: "#edf5f4", accent: "#e0a458", accentInk: "#9a6420" },
};

/** The team in the PDF per market (photos: the site's team page, or ./team/ for others). */
export const TEAMS = {
  ae: [
    { name: "Vanessa Aerens", role: "Specialist internationaal vastgoed · Dubai", lead: true },
    { name: "Pieter Moyson", role: "Sales Manager" },
    { name: "Bruno Van Den Driessche", role: "Medeoprichter · International Sales" },
    { name: "Joost Busschaert", role: "Bedrijfsadviseur Dubai", file: "joost-busschaert.jpg" },
  ],
  es: [
    { name: "Nicolas Devriendt", role: "Sales Manager Spanje", lead: true },
    { name: "Sylvia Vandenberghe", role: "Sales Spanje" },
    { name: "Pieter Moyson", role: "Sales Manager" },
  ],
};
export const slugName = (n) =>
  n
    .toLowerCase()
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .replace(/[^a-z]+/g, "-")
    .replace(/^-|-$/g, "");
export const localTeamPhoto = (file) => {
  try {
    return `data:image/jpeg;base64,${readFileSync(join(here, "team", file)).toString("base64")}`;
  } catch {
    return null;
  }
};

/** The guide HTML in parts: intro, numbered lists (table), checklists, sources. */
export function parseReport(html) {
  const parts = html.split(/<h2>/).map((p, i) => (i ? `<h2>${p}` : p));
  const intro = parts[0];
  const sections = parts.slice(1).map((p) => {
    const title = strip(p.match(/<h2>([\s\S]*?)<\/h2>/)?.[1]);
    const body = p.replace(/<h2>[\s\S]*?<\/h2>/, "");
    const num = Number(title.match(/^(\d+)\.\s/)?.[1] ?? 0);
    return { title: title.replace(/^\d+\.\s*/, ""), num, body };
  });
  const lists = sections
    .filter((s) => s.num >= 1 && /<table/.test(s.body))
    .map((s) => {
      const table = s.body.match(/<table[\s\S]*?<\/table>/)?.[0] ?? "";
      const paras = [...s.body.replace(table, "").matchAll(/<p>([\s\S]*?)<\/p>/g)].map((m) => m[1]);
      const take = paras.find((p) => /^<strong>/.test(p)) ?? "";
      const source = paras.find((p) => /^<em>/.test(p)) ?? "";
      const lead = paras.filter((p) => p !== take && p !== source);
      return {
        num: s.num,
        title: s.title,
        lead,
        table,
        take: take.replace(/^<strong>[^<]*<\/strong>\s*/, ""),
        source: strip(source),
      };
    });
  const checks = sections
    .filter((s) => s.num >= 1 && !/<table/.test(s.body) && /<li>/.test(s.body))
    .map((s) => ({
      num: s.num,
      title: s.title,
      items: [...s.body.matchAll(/<li>([\s\S]*?)<\/li>/g)].map((m) => strip(m[1])),
    }));
  const sources = sections.find((s) => /^Bronnen$|^Sources$/i.test(s.title));
  return {
    intro: [...intro.matchAll(/<p>([\s\S]*?)<\/p>/g)].map((m) => m[1]),
    lists,
    checks,
    sources: sources ? [...sources.body.matchAll(/<li>([\s\S]*?)<\/li>/g)].map((m) => m[1]) : [],
    stand: strip(sources?.body.match(/<p>([\s\S]*?)<\/p>\s*$/)?.[1] ?? ""),
  };
}

const money = (n) => `€ ${Math.round(n).toLocaleString("nl-BE")}`;

export function reportHtml({ g, report, team, media, homes }) {
  const market = report.market;
  const T = THEMES[market];
  const place = market === "ae" ? "Dubai" : "Spanje";
  const p = parseReport(g.html);
  const logoNeg = readFileSync(join(here, "../../public/assets/logo-negative.svg"), "utf8");
  const lead = team.find((t) => t.lead) ?? team[0];
  const face = (t, size) =>
    t.photo
      ? `<img class="face" style="width:${size};height:${size}" src="${t.photo}" alt="">`
      : `<div class="face" style="width:${size};height:${size}"></div>`;
  const homeCards = homes
    .slice(0, 9)
    .map(
      (h) =>
        `<article class="home">${h.img ? `<img src="${h.img}" alt="">` : ""}<h4>${esc(h.title)}</h4><p>${esc(h.town)}${h.beds ? ` · ${h.beds} slpk` : ""}${h.m2 ? ` · ${Math.round(h.m2)} m²` : ""}</p><p class="price">vanaf ${money(h.price)}</p></article>`,
    )
    .join("");
  const contents = [
    ...p.lists.map((l) => [l.num, l.title]),
    ...p.checks.map((c) => [c.num, c.title]),
  ]
    .sort((a, b) => a[0] - b[0])
    .map(([n, t]) => `<li><b>${String(n).padStart(2, "0")}</b><span>${esc(t)}</span></li>`)
    .join("");

  return `<!doctype html><html lang="nl"><head><meta charset="utf-8">
<link href="https://fonts.googleapis.com/css2?family=Open+Sans:wght@300;400;600;700;800&display=swap" rel="stylesheet">
<style>
@page { size: A4; margin: 16mm 16mm 18mm; }
@page cover { margin: 0; }
:root { --ink:${T.ink}; --deep:${T.deep}; --soft:${T.soft}; --accent:${T.accent}; --accent-ink:${T.accentInk}; --text:#1b1d21; --muted:#5d6168; --line:#d9dde3; }
* { box-sizing: border-box; }
body { margin: 0; font-family: "Open Sans", Arial, sans-serif; color: var(--text); font-size: 9.8pt; line-height: 1.55; }
h1, h2, h3, h4 { margin: 0; }
a { color: var(--ink); }
.cover, .back { page: cover; width: 210mm; height: 297mm; position: relative; overflow: hidden; background: var(--ink); color: #fff; break-after: page; }
.cover .logo, .back .logo { position: absolute; left: 16mm; top: 14mm; width: 52mm; }
.cover .logo svg, .back .logo svg { width: 100%; height: auto; }
.cover .edition { position: absolute; right: 16mm; top: 16mm; text-align: right; font-size: 7.6pt; letter-spacing: .2em; text-transform: uppercase; color: var(--accent); font-weight: 700; }
.cover .title { position: absolute; left: 16mm; top: 38mm; width: 110mm; }
.cover .title small { display: block; font-size: 10pt; letter-spacing: .24em; text-transform: uppercase; color: var(--accent); font-weight: 700; }
.cover .title h1 { font-size: 54pt; font-weight: 300; line-height: .95; letter-spacing: -.03em; margin-top: 3mm; }
.cover .title p { font-size: 13pt; font-weight: 300; line-height: 1.35; margin-top: 6mm; color: rgba(255,255,255,.88); }
.cover .photo { position: absolute; right: 0; top: 34mm; width: 82mm; height: 112mm; background: center/cover no-repeat; }
.cover .photo::after { content: ""; position: absolute; left: 0; bottom: 0; width: 100%; height: 3mm; background: var(--accent); }
.cover .inside { position: absolute; left: 16mm; right: 16mm; top: 156mm; }
.cover .inside h3 { font-size: 7.6pt; letter-spacing: .2em; text-transform: uppercase; color: var(--accent); font-weight: 700; margin-bottom: 3mm; }
.cover .inside ol { list-style: none; margin: 0; padding: 0; columns: 2; column-gap: 10mm; }
.cover .inside li { display: flex; gap: 3mm; break-inside: avoid; padding: 1.6mm 0; border-top: .4pt solid rgba(255,255,255,.18); font-size: 9.6pt; line-height: 1.3; }
.cover .inside li b { color: var(--accent); font-weight: 700; min-width: 7mm; }
.cover .team { position: absolute; left: 16mm; right: 16mm; bottom: 16mm; display: flex; gap: 6mm; }
.cover .team div { flex: 1; display: flex; align-items: center; gap: 3mm; }
.cover .team .face { border: 1pt solid var(--accent); }
.cover .team b { display: block; font-size: 8.4pt; font-weight: 600; line-height: 1.2; }
.cover .team span { display: block; font-size: 7pt; color: ${mix("#ffffff", T.deep, 0.7)}; line-height: 1.25; }
.face { border-radius: 50%; object-fit: cover; flex: none; background: rgba(255,255,255,.15); }
.kicker { font-size: 7.6pt; letter-spacing: .2em; text-transform: uppercase; color: var(--accent-ink); font-weight: 700; }
.figures { display: grid; grid-template-columns: repeat(3, 1fr); gap: 4mm; margin: 4mm 0 8mm; }
.figures div { background: var(--ink); color: #fff; padding: 6mm 5mm; }
.figures b { display: block; font-size: 25pt; font-weight: 300; line-height: 1.05; color: var(--accent); letter-spacing: -.02em; }
.figures span { display: block; margin-top: 2mm; font-size: 9pt; line-height: 1.3; }
.figures small { display: block; margin-top: 2mm; font-size: 7pt; color: rgba(255,255,255,.65); line-height: 1.3; }
.intro p { font-size: 10.6pt; line-height: 1.6; }
.intro p:first-child { font-size: 13pt; font-weight: 300; line-height: 1.45; color: var(--ink); }
.teamgrid { display: grid; grid-template-columns: repeat(${Math.min(team.length, 4)}, 1fr); gap: 4mm; margin-top: 5mm; }
.teamgrid div { background: var(--soft); padding: 5mm 4mm; text-align: center; }
.teamgrid .face { margin: 0 auto 3mm; display: block; border: 1pt solid var(--accent); }
.teamgrid b { display: block; font-size: 9.4pt; color: var(--ink); line-height: 1.25; }
.teamgrid span { display: block; font-size: 7.8pt; color: var(--muted); line-height: 1.3; margin-top: 1mm; }
.page { break-before: page; }
.list { break-inside: avoid; margin-bottom: 9mm; }
.list-head { display: flex; align-items: center; gap: 4mm; margin-bottom: 3mm; }
.num { flex: none; width: 13mm; height: 13mm; border-radius: 50%; background: var(--ink); color: var(--accent); display: grid; place-items: center; font-weight: 700; font-size: 12pt; }
.list h2 { font-size: 16pt; font-weight: 300; line-height: 1.15; color: var(--ink); letter-spacing: -.01em; }
.list .lead { margin: 0 0 3mm; color: var(--muted); }
table { width: 100%; border-collapse: collapse; font-size: 8.8pt; font-variant-numeric: tabular-nums; }
th { background: var(--ink); color: #fff; text-align: left; font-weight: 600; padding: 2.4mm 2.6mm; font-size: 8pt; }
td { padding: 2.1mm 2.6mm; border-bottom: .4pt solid var(--line); vertical-align: top; }
tr:nth-child(even) td { background: var(--soft); }
.take { margin-top: 3mm; background: var(--soft); padding: 4mm 5mm; font-size: 9.4pt; }
.take b { color: var(--accent-ink); }
.source { margin-top: 1.5mm; font-size: 7.4pt; color: var(--muted); }
.checks { display: grid; grid-template-columns: 1fr 1fr; gap: 8mm; }
.checks h2 { font-size: 15pt; font-weight: 300; color: var(--ink); margin: 2mm 0 4mm; }
.checks ol { list-style: none; margin: 0; padding: 0; }
.checks li { display: grid; grid-template-columns: 6mm 1fr; gap: 2mm; padding: 2.2mm 0; border-bottom: .4pt solid var(--line); font-size: 9pt; line-height: 1.4; break-inside: avoid; }
.checks li i { width: 4.2mm; height: 4.2mm; border: .9pt solid var(--ink); margin-top: .6mm; }
.map img { width: 100%; border: .4pt solid var(--line); }
.homes { display: grid; grid-template-columns: repeat(3, 1fr); gap: 5mm 4mm; margin-top: 4mm; }
.home { break-inside: avoid; }
.home img { width: 100%; height: 33mm; object-fit: cover; display: block; }
.home h4 { font-size: 8.8pt; font-weight: 600; line-height: 1.3; margin: 2mm 0 .8mm; color: var(--ink); }
.home p { margin: 0; font-size: 7.8pt; color: var(--muted); }
.home .price { color: var(--text); font-weight: 600; font-size: 8.8pt; margin-top: .8mm; }
.big h2 { font-size: 24pt; font-weight: 300; color: var(--ink); letter-spacing: -.02em; margin: 2mm 0 4mm; }
.other { display: grid; grid-template-columns: repeat(3, 1fr); gap: 4mm; margin: 4mm 0; }
.other div { border-top: 1pt solid var(--accent); padding-top: 3mm; }
.other b { display: block; font-size: 20pt; font-weight: 300; color: var(--ink); }
.faq dt { font-weight: 600; color: var(--ink); margin-top: 4mm; break-after: avoid; }
.faq dd { margin: 1mm 0 0; }
.sources { font-size: 7.6pt; color: var(--muted); columns: 2; column-gap: 8mm; padding-left: 4mm; }
.back .inner { position: absolute; left: 16mm; right: 16mm; top: 70mm; }
.back .motto { font-size: 26pt; font-weight: 300; line-height: 1.15; letter-spacing: -.02em; }
.back .motto em { color: var(--accent); font-style: normal; }
.back .person { display: flex; gap: 7mm; align-items: center; margin-top: 18mm; }
.back .person .face { border: 1.2pt solid var(--accent); }
.back .person b { display: block; font-size: 15pt; font-weight: 600; }
.back .person span { color: ${mix("#ffffff", T.ink, 0.75)}; }
.back dl { margin: 14mm 0 0; display: grid; grid-template-columns: 1fr 1fr; gap: 6mm; }
.back dt { font-size: 7.6pt; letter-spacing: .2em; text-transform: uppercase; color: var(--accent); font-weight: 700; }
.back dd { margin: 1mm 0 0; font-size: 13pt; }
.back dd a { color: #fff; text-decoration: none; }
.back .licence { position: absolute; left: 16mm; right: 16mm; bottom: 16mm; font-size: 7.6pt; color: ${mix("#ffffff", T.deep, 0.6)}; border-top: .4pt solid ${mix("#ffffff", T.deep, 0.2)}; padding-top: 3mm; }
</style></head><body>

<section class="cover">
  <div class="logo">${logoNeg}</div>
  <div class="edition">Editie ${esc(report.edition)}<br>Gratis · in het Nederlands</div>
  <div class="title"><small>Marktbarometer</small><h1>${esc(place)}</h1><p>${esc(report.headline)}</p></div>
  <div class="photo" style="${media.cover ? `background-image:url('${media.cover}')` : `background:var(--deep)`}"></div>
  <div class="inside"><h3>In deze editie</h3><ol>${contents}</ol></div>
  <div class="team">${team
    .map(
      (t) =>
        `<div>${face(t, "12mm")}<p style="margin:0"><b>${esc(t.name)}</b><span>${esc(t.role)}</span></p></div>`,
    )
    .join("")}</div>
</section>

<section>
  <p class="kicker">De cijfers in het kort · ${esc(report.edition)}</p>
  <div class="figures">${report.key_stats
    .map(
      (s) =>
        `<div><b>${esc(s.value)}</b><span>${esc(s.label)}</span><small>${esc(s.source)}</small></div>`,
    )
    .join("")}</div>
  <div class="intro">${p.intro.map((x) => `<p>${x}</p>`).join("")}</div>
  <p class="kicker" style="margin-top:7mm">Je team voor ${esc(place)}</p>
  <div class="teamgrid">${team
    .map((t) => `<div>${face(t, "26mm")}<b>${esc(t.name)}</b><span>${esc(t.role)}</span></div>`)
    .join("")}</div>
</section>

<section class="page">
${p.lists
  .map(
    (
      l,
    ) => `<div class="list"><div class="list-head"><div class="num">${String(l.num).padStart(2, "0")}</div><h2>${esc(l.title)}</h2></div>
${l.lead.map((x) => `<p class="lead">${x}</p>`).join("")}${l.table}
${l.take ? `<div class="take"><b>Wat betekent dit voor jou?</b> ${l.take}</div>` : ""}
${l.source ? `<p class="source">${esc(l.source)}</p>` : ""}</div>`,
  )
  .join("")}
</section>

<section class="page">
  <p class="kicker">Om af te vinken</p>
  <div class="checks">${p.checks
    .map(
      (c) =>
        `<div><h2>${String(c.num).padStart(2, "0")} · ${esc(c.title)}</h2><ol>${c.items.map((i) => `<li><i></i><span>${esc(i)}</span></li>`).join("")}</ol></div>`,
    )
    .join("")}</div>
</section>

${
  media.map
    ? `<section class="page map big"><p class="kicker">De regio's in deze barometer</p><h2>Van Dénia tot Sotogrande, en Tenerife</h2><img src="${media.map}" alt=""></section>`
    : ""
}

${
  homeCards
    ? `<section class="page big"><p class="kicker">Uit ons aanbod</p><h2>Woningen in ${esc(place)}</h2><div class="homes">${homeCards}</div><p class="source" style="margin-top:5mm">Alle woningen met foto's, plannen en prijzen op gold-estates.com</p></section>`
    : ""
}

${
  g.other
    ? `<section class="page big"><p class="kicker">Ook interessant</p><h2>En in ${g.other.market === "ae" ? "Dubai" : "Spanje"}?</h2><p>De kerncijfers uit de Marktbarometer ${g.other.market === "ae" ? "Dubai" : "Spanje"} (${esc(g.other.edition)}).</p><div class="other">${g.other.key_stats
        .map(
          (s) =>
            `<div><b>${esc(s.value)}</b>${esc(s.label)}<br><small style="color:var(--muted)">${esc(s.source)}</small></div>`,
        )
        .join(
          "",
        )}</div><p>Gratis te downloaden op gold-estates.com/nl/gidsen/${g.other.market === "ae" ? "marktbarometer-dubai" : "marktbarometer-spanje"}</p></section>`
    : ""
}

<section class="page">
${
  g.faq?.length
    ? `<div class="faq"><p class="kicker">Veelgestelde vragen</p><dl>${g.faq.map((f) => `<dt>${esc(strip(f.q))}</dt><dd>${f.a}</dd>`).join("")}</dl></div>`
    : ""
}
${p.sources.length ? `<p class="kicker" style="margin-top:8mm">Bronnen</p><ol class="sources">${p.sources.map((s) => `<li>${s}</li>`).join("")}</ol><p class="source">${esc(p.stand)}</p>` : ""}
</section>

<section class="back">
  <div class="logo">${logoNeg}</div>
  <div class="inner">
    <p class="motto">We don't sell properties.<br><em>We change lives.</em></p>
    <div class="person">${face(lead, "34mm")}<div><b>${esc(lead.name)}</b><span>${esc(lead.role)}</span><p style="margin:3mm 0 0;color:${mix("#ffffff", T.deep, 0.85)};max-width:110mm">Vragen over deze cijfers of over je aankoop in ${esc(place)}? Plan een vrijblijvend gesprek.</p></div></div>
    <dl><div><dt>Bel of WhatsApp</dt><dd><a href="https://wa.me/32460256849">+32 460 25 68 49</a></dd></div><div><dt>Mail</dt><dd><a href="mailto:info@gold-estates.com">info@gold-estates.com</a></dd></div></dl>
  </div>
  <div class="licence">${esc(report.licence)} · gold-estates.com</div>
</section>
</body></html>`;
}

// ── the magazine (write-report.mjs "mag") ────────────────────────────────────────────────

/**
 * The market report as a magazine in the style of a quarterly property guide: white pages,
 * headings in two parts (black and gold italic), the market colour for boxes, a photo for every
 * author. `photos`: name → data URI; `homes`: from our offer (3 large as projects, 6 small).
 */
/** "#rrggbb" mixed with a background: `a` of the colour, the rest background (solid, no alpha). */
const mix = (fg, bg, a) => {
  const h = (c) => [1, 3, 5].map((i) => parseInt(c.slice(i, i + 2), 16));
  const [f, b] = [h(fg), h(bg)];
  return `#${f
    .map((x, i) =>
      Math.round(x * a + b[i] * (1 - a))
        .toString(16)
        .padStart(2, "0"),
    )
    .join("")}`;
};

/**
 * The magazine's photos with their treatment baked in (sharp), so the PDF holds plain images
 * and no transparency: some PDF readers (Apple Preview, iOS) draw transparent gradients and
 * blend modes in wrong colours. Cover: black and white, tinted in the market colour, darker at
 * the top and bottom for the text. Column photo: darker at the bottom for the title.
 */
export async function bakeMagImages(market, { cover, column }) {
  const sharp = (await import("sharp")).default;
  const T = THEMES[market];
  const buf = (uri) => (uri ? Buffer.from(uri.split(",")[1] ?? "", "base64") : null);
  const out = (b) => `data:image/jpeg;base64,${b.toString("base64")}`;
  const svg = (w, h, stops, tint) =>
    Buffer.from(
      `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}"><defs><linearGradient id="g" x1="0" y1="0" x2="0" y2="1">${stops
        .map(([o, a]) => `<stop offset="${o}" stop-color="${T.deep}" stop-opacity="${a}"/>`)
        .join(
          "",
        )}</linearGradient></defs>${tint ? `<rect width="100%" height="100%" fill="${T.ink}" fill-opacity="${tint}"/>` : ""}<rect width="100%" height="100%" fill="url(#g)"/></svg>`,
    );
  const res = {};
  const c = buf(cover);
  if (c) {
    const [w, h] = [1240, 1754];
    const gray = await sharp(c)
      .resize(w, h, { fit: "cover" })
      .grayscale()
      .linear(1.3, -18)
      .toBuffer();
    res.cover = out(
      await sharp(gray)
        .composite([
          {
            input: svg(
              w,
              h,
              [
                [0, 0.7],
                [0.2, 0],
                [0.44, 0],
                [0.62, 0.8],
                [0.76, 0.96],
                [1, 1],
              ],
              0.32,
            ),
          },
        ])
        .flatten({ background: T.deep })
        .jpeg({ quality: 84, mozjpeg: true })
        .toBuffer(),
    );
  }
  const p = buf(column);
  if (p) {
    const [w, h] = [1240, 756];
    res.column = out(
      await sharp(p)
        .resize(w, h, { fit: "cover", position: "attention" })
        .composite([
          {
            input: svg(w, h, [
              [0, 0],
              [0.5, 0],
              [0.78, 0.82],
              [1, 0.95],
            ]),
          },
        ])
        .flatten({ background: T.deep })
        .jpeg({ quality: 84, mozjpeg: true })
        .toBuffer(),
    );
  }
  return res;
}

export function magHtml({ g, report, mag, team, photos, homes, media }) {
  const market = report.market;
  const T = THEMES[market];
  const place = market === "ae" ? "Dubai" : "Spanje";
  const A = mag.authors;
  const logoPos = readFileSync(join(here, "../../public/assets/logo-positive.svg"), "utf8");
  const logoNeg = readFileSync(join(here, "../../public/assets/logo-negative.svg"), "utf8");
  const first = (n) => esc(String(n).split(" ")[0]);
  const H = (t, tag = "h2") =>
    `<${tag} class="t">${esc(t.title_a)} <em>${esc(t.title_b)}</em></${tag}>`;
  const label = (k) => `<h3 class="lbl">${esc(k)}</h3>`;
  const ph = (name) => photos[name] ?? null;
  const src = (s) => `<p class="src">Bron: ${esc(s)}</p>`;
  let n = 1;
  // Every inner page: a coloured strip on top, the chapter number and name, a page number block.
  const page = (chapter, body, { cls = "", style = "" } = {}) => {
    n += 1;
    const no = String(n).padStart(2, "0");
    return `<section class="pg ${cls}" style="${style}">
  <div class="strip"></div>
  <div class="hd"><span class="ch"><b>${chapter[0]}</b>${esc(chapter[1])}</span><span>Marktbarometer ${esc(place)} · ${esc(report.edition)}</span></div>
  <div class="in">${body}</div>
  <div class="pf"><span>gold-estates.com</span><span class="no">${no}</span></div>
</section>`;
  };
  // The barometer: the signature of the series (cover and back).
  const gauge = (size, light) => {
    // Solid colours (no opacity: some PDF readers draw transparency in wrong colours).
    const c7 = light ? mix("#ffffff", T.deep, 0.7) : mix(T.ink, "#ffffff", 0.7);
    const c25 = light ? mix("#ffffff", T.deep, 0.25) : mix(T.ink, "#ffffff", 0.25);
    const ticks = Array.from({ length: 11 }, (_, i) => {
      const a = Math.PI * (1 - i / 10);
      const r1 = 40,
        r2 = i % 5 === 0 ? 31 : 35;
      return `<line x1="${50 + r1 * Math.cos(a)}" y1="${50 - r1 * Math.sin(a)}" x2="${50 + r2 * Math.cos(a)}" y2="${50 - r2 * Math.sin(a)}" stroke="${c7}" stroke-width="${i % 5 === 0 ? 1.6 : 0.8}"/>`;
    }).join("");
    const a = Math.PI * 0.28;
    return `<svg viewBox="0 0 100 56" width="${size}" aria-hidden="true"><path d="M6 50 A44 44 0 0 1 94 50" fill="none" stroke="${c25}" stroke-width="3"/><path d="M6 50 A44 44 0 0 1 ${50 + 44 * Math.cos(a)} ${50 - 44 * Math.sin(a)}" fill="none" stroke="${T.accent}" stroke-width="3"/>${ticks}<line x1="50" y1="50" x2="${50 + 30 * Math.cos(a)}" y2="${50 - 30 * Math.sin(a)}" stroke="${T.accent}" stroke-width="2.2" stroke-linecap="round"/><circle cx="50" cy="50" r="3.4" fill="${T.accent}"/></svg>`;
  };
  const maxBar = Math.max(...mag.market.bars.rows.map((r) => r.value || 0), 1);
  const big = homes.slice(0, 3);
  const small = homes.slice(3, 9);
  const money = (x) => `€ ${Math.round(x).toLocaleString("nl-BE")}`;
  const tipsCount = mag.tips.items.length;
  const sections = [
    ["De markt", mag.market],
    ["Wat wij verwachten", mag.expect],
    ["Waar je geld het hardst werkt", mag.picks],
    ["Twee opties", mag.compare],
    ["Uit de praktijk", mag.column],
    ["Gouden regels", mag.tips],
    [mag.special.title_a, mag.special],
    ...(big.length
      ? [["Projecten", { title_a: "Drie projecten", title_b: "uit ons aanbod" }]]
      : []),
    ["Agenda", mag.agenda],
    ["Vooruitblik", mag.outlook],
  ];
  const ch = (i) => [String(i).padStart(2, "0"), sections[i - 1]?.[0] ?? ""];
  const C = Object.fromEntries(sections.map(([k], i) => [k, ch(i + 1)]));
  const chap = (k) => C[k] ?? ["", k];
  const pages = [];

  pages.push(
    page(
      ["", "Voorwoord"],
      `<div class="fw">
    <div class="arch">${ph(A.foreword.name) ? `<img src="${ph(A.foreword.name)}" alt="">` : ""}</div>
    <div>${H(mag.foreword)}${mag.foreword.paragraphs.map((x) => `<p>${esc(x)}</p>`).join("")}<p class="sig">${esc(A.foreword.name)}<small>${esc(A.foreword.role)}</small></p></div>
  </div>
  <div class="toc">${label("In deze editie")}<ol>${sections
    .map(
      ([k, x], i) =>
        `<li><b>${String(i + 1).padStart(2, "0")}</b><span><strong>${esc(k)}</strong>${esc(x.title_a)} ${esc(x.title_b)}</span></li>`,
    )
    .join("")}</ol></div>`,
    ),
  );

  pages.push(
    page(
      chap("De markt"),
      `${H(mag.market)}<p class="lead">${esc(mag.market.lead)}</p>
  <div class="tiles">${mag.market.stats.map((s) => `<div><b>${esc(s.value)}</b><span>${esc(s.label)}</span></div>`).join("")}</div>
  <div class="cols2">${mag.market.paragraphs.map((p) => `<p><b class="ink">${esc(p.bold)}</b> ${esc(p.text)}</p>`).join("")}</div>
  ${src(mag.market.source)}`,
    ),
  );

  pages.push(
    page(
      chap("De markt"),
      `<h2 class="t">${esc(place)} <em>in cijfers</em></h2>
  <div class="two stack">
    <div class="panel">${label(mag.market.bars.title)}<div class="bars">${mag.market.bars.rows
      .map(
        (r) =>
          `<div class="bar"><span>${esc(r.label)}</span><i><u style="width:${Math.max(6, Math.round((100 * (r.value || 0)) / maxBar))}%"></u></i><b>${esc(r.display)}</b></div>`,
      )
      .join(
        "",
      )}</div><p class="src">${esc(mag.market.bars.note)} Bron: ${esc(mag.market.bars.source)}</p></div>
    <div class="panel rank">${label(mag.market.top.title)}${mag.market.top.items.map((x, i) => `<p><b>${i + 1}</b><span><strong>${esc(x.name)}</strong> ${esc(x.text)}</span></p>`).join("")}</div>
  </div>
  <blockquote class="pull">${esc(report.headline)}</blockquote>`,
    ),
  );

  pages.push(
    page(
      chap("Wat wij verwachten"),
      `${H(mag.expect)}<p class="lead">${esc(mag.expect.lead)}</p>
  <div class="factors">${mag.expect.factors.map((f, i) => `<div><h4>${esc(f.title)}</h4><p>${esc(f.text)}</p></div>`).join("")}</div>
  <div class="short">${label("In het kort")}${mag.expect.points.map((p) => `<p><span class="ck"><svg viewBox="0 0 12 12" width="10" height="10" aria-hidden="true"><path d="M2 6.5 4.8 9 10 3" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"/></svg></span><span><b>${esc(p.bold)}</b> ${esc(p.text)}</span></p>`).join("")}</div>
  <blockquote class="pull">${esc(mag.expect.quote)}</blockquote>`,
    ),
  );

  pages.push(
    page(
      chap("Waar je geld het hardst werkt"),
      `${H(mag.picks)}<p class="lead">${esc(mag.picks.lead)}</p>
  <div class="areas">${mag.picks.areas
    .map(
      (a, i) =>
        `<div class="area"><h3>${esc(a.name)}</h3><p class="tag">${esc(a.tag)}</p><p>${esc(a.text)}</p><table>${a.facts.map((f) => `<tr><td>${esc(f.label)}</td><td>${esc(f.value)}</td></tr>`).join("")}</table><div class="tip"><b>Tip</b>${esc(a.tip)}</div></div>`,
    )
    .join("")}</div>
  <p class="src">Bron: ${esc(mag.picks.source)} Prijzen en rendementen verschillen per gebouw; gemeten cijfers, geen belofte.</p>`,
    ),
  );

  pages.push(
    page(
      chap("Twee opties"),
      `${H(mag.compare)}<p class="lead">${esc(mag.compare.lead)}</p>
  <div class="vs">${[mag.compare.a, mag.compare.b]
    .map(
      (x, i) =>
        `<div class="${i ? "dark" : ""}"><h3>${esc(x.name)}</h3><p class="tag">${esc(x.tag)}</p><div class="price">${esc(x.price)}<small>${esc(x.price_label)}</small></div><p>${esc(x.text)}</p><ul>${x.points.map((p) => `<li>${esc(p)}</li>`).join("")}</ul></div>`,
    )
    .join('<div class="or">of</div>')}</div>
  <div class="choose"><div><b>Kies ${esc(mag.compare.a.name)} als</b>${esc(mag.compare.choose_a)}</div><div><b>Kies ${esc(mag.compare.b.name)} als</b>${esc(mag.compare.choose_b)}</div></div>
  <blockquote class="pull">${esc(mag.compare.quote)}</blockquote>
  ${src(mag.compare.source)}`,
    ),
  );

  pages.push(
    page(
      chap("Uit de praktijk"),
      `<div class="hero" style="${media.column || ph(A.column.name) ? `background-image:url('${media.column ?? ph(A.column.name)}')` : ""}"><div class="cap">${H(mag.column)}<p class="who"><b>${esc(A.column.name)}</b> · ${esc(A.column.role)}</p></div></div>
  <blockquote class="pull">“${esc(mag.column.quote)}”</blockquote>
  <div class="cols2">${mag.column.paragraphs.map((x) => `<p>${esc(x)}</p>`).join("")}<p class="sig">${first(A.column.name)}<small>${esc(A.column.role)} · info@gold-estates.com</small></p></div>`,
      { cls: "col" },
    ),
  );

  pages.push(
    page(
      chap("Gouden regels"),
      `<div class="tiphead"><div>${H(mag.tips)}<p class="lead">${esc(mag.tips.intro)}</p></div>
  <div class="by">${ph(A.tips.name) ? `<div class="arch sm"><img src="${ph(A.tips.name)}" alt=""></div>` : ""}<b>${esc(A.tips.name)}</b><span>${esc(A.tips.role)}</span></div></div>
  <div class="rules">${mag.tips.items.map((t, i) => `<div><b class="rn">${i + 1}</b><h4>${esc(t.title)}</h4><p>${esc(t.text)}</p></div>`).join("")}</div>
  <div class="bonus"><span>Bonustip</span><p>„${esc(mag.tips.bonus)}”</p></div>`,
    ),
  );

  pages.push(
    page(
      chap(mag.special.title_a),
      `${H(mag.special)}<p class="lead">${esc(mag.special.lead)}</p>
  <div class="tiles three">${mag.special.stats.map((s) => `<div><b>${esc(s.value)}</b><span>${esc(s.label)}</span></div>`).join("")}</div>
  <div class="factors plain">${mag.special.cards.map((c) => `<div><h4>${esc(c.title)}</h4><p>${esc(c.text)}</p></div>`).join("")}</div>
  <div class="short">${label("Goed om te weten")}${mag.special.points.map((p) => `<p><span class="ck"><svg viewBox="0 0 12 12" width="10" height="10" aria-hidden="true"><path d="M2 6.5 4.8 9 10 3" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"/></svg></span><span><b>${esc(p.bold)}</b> ${esc(p.text)}</span></p>`).join("")}</div>
  <p class="src">Bron: ${esc(mag.special.source)} Voorwaarden kunnen wijzigen; we helpen je graag met de actuele regels.</p>`,
    ),
  );

  if (big.length)
    pages.push(
      page(
        chap("Projecten"),
        `<h2 class="t">Drie projecten <em>om te volgen</em></h2>
  <div class="projs">${big
    .map(
      (h) =>
        `<div class="pj">${h.img ? `<div class="im" style="background-image:url('${h.img}')"><span>vanaf ${money(h.price)}</span></div>` : ""}<h3>${esc(h.title)}</h3><p class="town">${esc(h.town)}</p><p>${h.beds ? `${h.beds} slaapkamers` : ""}${h.beds && h.m2 ? " · " : ""}${h.m2 ? `${Math.round(h.m2)} m²` : ""}</p><a href="${esc(h.url)}">Bekijk op gold-estates.com →</a></div>`,
    )
    .join("")}</div>
  ${small.length ? `<div class="more">${label("Nog meer uit ons aanbod")}<div class="homes">${small.map((h) => `<div>${h.img ? `<img src="${h.img}" alt="">` : ""}<div><h4>${esc(h.title)}</h4><p>${esc(h.town)}<br><b>vanaf ${money(h.price)}</b></p></div></div>`).join("")}</div></div>` : ""}`,
      ),
    );

  pages.push(
    page(
      chap("Agenda"),
      `${H(mag.agenda)}<p class="lead">${esc(mag.agenda.lead)}</p>
  <div class="timeline">${mag.agenda.items.map((i) => `<div><b class="d">${esc(i.date)}</b><div><strong>${esc(i.title)}</strong><p>${esc(i.text)}</p></div></div>`).join("")}</div>`,
    ),
  );
  if (media.map)
    pages.push(
      page(
        ["", "De kust in kaart"],
        `<h2 class="t">De Spaanse kust <em>in kaart</em></h2><p class="lead">Van Dénia tot Sotogrande, en Tenerife: de regio's en plaatsen in deze marktbarometer. Ons kantoor staat in La Vila Joiosa, aan de Costa Blanca.</p>
  <div class="map"><img src="${media.map}" alt=""></div>`,
      ),
    );

  pages.push(
    page(
      chap("Vooruitblik"),
      `<div class="outl"><div>${H(mag.outlook)}<blockquote class="pull left">“${esc(mag.outlook.quote)}”</blockquote>
  ${mag.outlook.paragraphs.map((x) => `<p>${esc(x)}</p>`).join("")}<p class="sig">${first(A.outlook.name)}<small>${esc(A.outlook.name)} · ${esc(A.outlook.role)}</small></p></div>
  <div class="arch tall">${ph(A.outlook.name) ? `<img src="${ph(A.outlook.name)}" alt="">` : ""}</div></div>`,
    ),
  );

  pages.push(
    page(
      ["", "Veelgestelde vragen"],
      `<h2 class="t">Wat kopers <em>ons vragen</em></h2><div class="cols2 faq">${(mag.faq ?? []).map((f) => `<p><b class="ink">${esc(f.q)}</b><br>${esc(strip(f.a))}</p>`).join("")}</div>`,
    ),
  );

  pages.push(
    page(
      ["", "Bronnen"],
      `${
        g.other
          ? `<div class="otherm"><div><h3>Marktbarometer <em>${g.other.market === "ae" ? "Dubai" : "Spanje"}</em></h3></div><div class="tiles three bare">${g.other.key_stats.map((s) => `<div><b>${esc(s.value)}</b><span>${esc(s.label)}</span></div>`).join("")}</div></div>`
          : ""
      }
  <h2 class="t">Alle cijfers, <em>met hun bron</em></h2><p class="lead">Elk cijfer in deze marktbarometer komt uit een officiële bron of een erkend onderzoeksbureau, met de periode erbij. Rendementen en prijsevoluties zijn gemeten cijfers uit het verleden, geen belofte voor de toekomst.</p><ol class="srcs">${(mag.sources ?? []).map((x) => `<li>${esc(x.title)}</li>`).join("")}</ol>`,
    ),
  );

  return `<!doctype html><html lang="nl"><head><meta charset="utf-8">
<link href="https://fonts.googleapis.com/css2?family=Cormorant+Garamond:ital,wght@0,500;0,600;1,500;1,600&family=Open+Sans:wght@300;400;600;700&display=swap" rel="stylesheet">
<style>
@page { size: A4; margin: 0; }
:root { --ink:${T.ink}; --deep:${T.deep}; --soft:${T.soft}; --gold:${T.accent}; --gold-ink:${T.accentInk}; --text:#22252a; --muted:#666a71; --line:#e2e4e8; }
* { box-sizing: border-box; }
body { margin: 0; font-family: "Open Sans", Arial, sans-serif; color: var(--text); font-size: 9.2pt; line-height: 1.55; }
p { margin: 0 0 2.4mm; }
.serif, .t, .sig, .pull, .tiles b, .price, h3 { font-family: "Cormorant Garamond", Georgia, serif; }
.pg { width: 210mm; height: 297mm; position: relative; overflow: hidden; padding: 24mm 18mm 22mm; break-after: page; }
.strip { position: absolute; left: 0; right: 0; top: 0; height: 3mm; background: var(--ink); }
.strip::after { content: ""; position: absolute; left: 18mm; width: 24mm; top: 0; bottom: 0; background: var(--gold); }
.hd { position: absolute; left: 18mm; right: 18mm; top: 9mm; display: flex; justify-content: space-between; align-items: baseline; font-size: 7pt; letter-spacing: .16em; text-transform: uppercase; color: var(--muted); }
.hd .ch { color: var(--ink); font-weight: 700; } .hd .ch b { color: var(--gold-ink); margin-right: 3mm; }
.pf { position: absolute; left: 18mm; right: 0; bottom: 0; height: 12mm; display: flex; justify-content: space-between; align-items: center; font-size: 7pt; letter-spacing: .14em; text-transform: uppercase; color: var(--muted); }
.pf .no { background: var(--ink); color: #fff; height: 12mm; width: 16mm; display: grid; place-items: center; font-size: 9pt; letter-spacing: 0; font-weight: 700; }
.lbl { font-family: "Open Sans", Arial, sans-serif; font-size: 9pt; font-weight: 700; color: var(--ink); margin: 0 0 2.5mm; letter-spacing: 0; }
.k { font-size: 7.2pt; letter-spacing: .2em; text-transform: uppercase; color: var(--gold-ink); font-weight: 700; margin-bottom: 1mm; }
.t { text-wrap: balance; font-weight: 500; font-size: 31pt; line-height: 1.02; color: var(--ink); margin: 0 0 4mm; }
.t em { color: var(--gold-ink); font-style: italic; }
.lead { font-size: 11pt; line-height: 1.55; font-weight: 300; color: var(--text); margin-bottom: 6mm; max-width: 165mm; }
.ink { color: var(--ink); }
.src { font-size: 7pt; color: var(--muted); margin-top: 3mm; }
.cols2 { columns: 2; column-gap: 9mm; } .cols2 p { break-inside: avoid; }
.tiles { display: grid; grid-template-columns: repeat(4, 1fr); gap: 3mm; margin: 0 0 6mm; }
.tiles.three { grid-template-columns: repeat(3, 1fr); }
.tiles > div { background: var(--soft); padding: 4mm 4mm 3.5mm; border-top: 2pt solid var(--gold); }
.tiles b { display: block; font-size: 25pt; font-weight: 600; color: var(--ink); line-height: 1; }
.tiles span { display: block; font-size: 7.8pt; color: var(--muted); margin-top: 1.5mm; line-height: 1.35; }
.tiles.bare > div { background: ${mix("#ffffff", T.ink, 0.08)}; border-top-color: var(--gold); } .tiles.bare b { color: #fff; } .tiles.bare span { color: ${mix("#ffffff", T.ink, 0.75)}; }
.two { display: grid; grid-template-columns: 1fr 1fr; gap: 6mm; margin-top: 4mm; }
.two.stack { grid-template-columns: 1fr; gap: 7mm; } .two.stack .bar { grid-template-columns: 45mm 1fr 30mm; font-size: 9pt; margin: 3mm 0; } .two.stack .bar i { height: 4.5mm; }
.panel { border: .5pt solid var(--line); padding: 5mm; }
.bar { display: grid; grid-template-columns: 22mm 1fr 22mm; gap: 3mm; align-items: center; margin: 2.2mm 0; font-size: 8.2pt; }
.bar i { display: block; height: 3.2mm; background: var(--soft); border-radius: 2mm; overflow: hidden; } .bar u { display: block; height: 100%; background: var(--gold); border-radius: 2mm; }
.bar:last-child u { background: var(--ink); } .bar b { text-align: right; color: var(--ink); }
.rank p { display: grid; grid-template-columns: 7mm 1fr; gap: 2mm; font-size: 8.4pt; }
.rank p b { width: 6mm; height: 6mm; border-radius: 50%; background: var(--ink); color: #fff; display: grid; place-items: center; font-size: 7.4pt; }
.rank strong { color: var(--ink); display: block; }
.factors { display: grid; grid-template-columns: 1fr 1fr; gap: 6mm 8mm; margin-bottom: 6mm; }
.factors > div { position: relative; border-top: 1pt solid var(--gold); padding-top: 3mm; }
.factors.plain > div { padding-left: 0; border-top: .5pt solid var(--line); padding-top: 3mm; }
.factors .fn { position: absolute; left: 0; top: -1mm; font-family: "Cormorant Garamond", serif; font-size: 30pt; line-height: 1; color: var(--gold); font-weight: 600; }
.factors h4 { margin: 0 0 1.5mm; font-size: 10pt; color: var(--ink); }
.short { background: var(--soft); padding: 5mm 6mm; }
.short p { display: grid; grid-template-columns: 6mm 1fr; } .short .ck { color: var(--gold-ink); padding-top: .6mm; } .short b { color: var(--ink); }
.pull { font-style: italic; font-weight: 500; font-size: 17pt; line-height: 1.3; color: var(--ink); text-align: center; margin: 7mm 12mm; padding: 4mm 0; border-top: .5pt solid var(--gold); border-bottom: .5pt solid var(--gold); }
.pull.left { text-align: left; margin: 4mm 0 6mm; }
.areas { display: grid; grid-template-columns: repeat(3, 1fr); gap: 5mm; }
.area { border: .5pt solid var(--line); padding: 5mm 4.5mm; display: flex; flex-direction: column; }
.area .ah { display: flex; justify-content: space-between; align-items: baseline; border-bottom: .5pt solid var(--line); padding-bottom: 2mm; margin-bottom: 2mm; }
.area .ah span { font-family: "Cormorant Garamond", serif; font-size: 22pt; color: var(--gold); font-weight: 600; line-height: 1; }
.area .ah em { font-style: normal; font-size: 6.6pt; letter-spacing: .16em; text-transform: uppercase; color: var(--gold-ink); font-weight: 700; text-align: right; }
.area h3 { font-weight: 600; font-size: 18pt; color: var(--ink); margin: 0 0 2mm; line-height: 1.1; }
.area p { font-size: 8.4pt; }
.area table { width: 100%; border-collapse: collapse; margin: 2mm 0 3mm; font-size: 8pt; }
.area td { padding: 1.5mm 0; border-bottom: .4pt dotted var(--line); } .area td:last-child { text-align: right; font-weight: 700; color: var(--ink); }
.tip { margin-top: auto; background: var(--ink); color: #fff; padding: 3mm 3.5mm; font-size: 8pt; }
.tip b { display: block; color: var(--gold); font-size: 6.6pt; letter-spacing: .18em; text-transform: uppercase; }
.vs { display: grid; grid-template-columns: 1fr 10mm 1fr; align-items: stretch; }
.vs > div:not(.or) { padding: 6mm; border: .5pt solid var(--line); }
.vs .dark { background: var(--ink); color: #fff; border-color: var(--ink) !important; } .vs .dark .tag { color: var(--gold); } .vs .dark h3 { color: #fff; }
.tag { font-family: "Cormorant Garamond", serif; font-style: italic; font-size: 12pt; color: var(--gold-ink); margin: 0 0 2.5mm; line-height: 1.2; }
.vs .or { display: grid; place-items: center; font-family: "Cormorant Garamond", serif; font-style: italic; font-size: 14pt; color: var(--gold-ink); }
.vs h3 { font-weight: 600; font-size: 21pt; margin: 0 0 1mm; color: var(--ink); }
.vs .price { font-size: 20pt; color: var(--gold-ink); font-weight: 600; margin-bottom: 3mm; } .vs .dark .price { color: var(--gold); }
.vs .price small { display: block; font-family: "Open Sans", sans-serif; font-size: 7.4pt; font-weight: 400; color: var(--muted); } .vs .dark .price small { color: ${mix("#ffffff", T.ink, 0.8)}; }
.vs ul { padding-left: 4mm; margin: 2mm 0 0; } .vs li { margin: 1.2mm 0; font-size: 8.4pt; }
.choose { display: grid; grid-template-columns: 1fr 1fr; gap: 10mm; margin-top: 5mm; font-size: 8.6pt; }
.choose b { display: block; color: var(--ink); font-size: 8pt; letter-spacing: .08em; text-transform: uppercase; margin-bottom: 1mm; }
.arch { overflow: hidden; border-radius: 999px 999px 0 0; background: var(--soft); }
.arch img { width: 100%; height: 100%; object-fit: cover; display: block; }
.fw { display: grid; grid-template-columns: 58mm 1fr; gap: 10mm; }
.fw .arch { width: 58mm; height: 82mm; }
.sig { font-style: italic; font-size: 17pt; color: var(--ink); margin-top: 3mm; }
.sig small { display: block; font-family: "Open Sans", sans-serif; font-style: normal; font-size: 7.6pt; color: var(--muted); }
.toc { margin-top: 8mm; border-top: 2pt solid var(--ink); padding-top: 4mm; }
.toc ol { list-style: none; padding: 0; margin: 0; columns: 2; column-gap: 10mm; }
.toc li { display: grid; grid-template-columns: 10mm 1fr; padding: 1.8mm 0; border-bottom: .4pt solid var(--line); font-size: 8.4pt; break-inside: avoid; }
.toc li b { font-family: "Cormorant Garamond", serif; font-size: 14pt; color: var(--gold-ink); line-height: 1; }
.toc strong { display: block; color: var(--ink); font-size: 7.4pt; letter-spacing: .12em; text-transform: uppercase; }
.col { padding-top: 0; }
.hero { margin: 0 -18mm 0; height: 128mm; background: center 25%/cover no-repeat var(--deep); position: relative; }
.col .hd { color: ${mix("#ffffff", T.deep, 0.85)}; z-index: 2; } .col .hd .ch { color: #fff; }
.hero .cap { position: absolute; left: 0; right: 0; bottom: 0; padding: 30mm 18mm 7mm; color: #fff; }
.hero .t { color: #fff; } .hero .t em { color: var(--gold); } .hero .k { color: var(--gold); }
.hero .who { font-size: 8.4pt; margin: 0; color: ${mix("#ffffff", T.deep, 0.9)}; }
.col .pull { margin: 6mm 6mm 5mm; font-size: 15pt; }
.tiphead { display: grid; grid-template-columns: 1fr 40mm; gap: 8mm; align-items: end; }
.tiphead .by { text-align: center; font-size: 8pt; margin-bottom: 6mm; } .tiphead .by b { display: block; color: var(--ink); margin-top: 2mm; } .tiphead .by span { color: var(--muted); font-size: 7.4pt; }
.arch.sm { width: 34mm; height: 42mm; margin: 0 auto; }
.rules { display: grid; grid-template-columns: 1fr 1fr; gap: 0 8mm; counter-reset: r; }
.rules > div { display: grid; grid-template-columns: 11mm 1fr; grid-template-rows: auto 1fr; column-gap: 2mm; padding: 3mm 0; border-top: .5pt solid var(--line); }
.rules .rn { grid-row: span 2; width: 9mm; height: 9mm; border: 1pt solid var(--gold); border-radius: 50%; display: grid; place-items: center; font-family: "Cormorant Garamond", serif; font-size: 14pt; color: var(--ink); font-weight: 600; }
.rules h4 { margin: 0 0 1mm; font-size: 9.6pt; color: var(--ink); } .rules p { font-size: 8.3pt; margin: 0; }
.bonus { margin-top: 5mm; display: grid; grid-template-columns: 30mm 1fr; align-items: center; background: var(--ink); color: #fff; }
.bonus span { background: var(--gold); color: var(--deep); height: 100%; display: grid; place-items: center; font-size: 7.4pt; letter-spacing: .2em; text-transform: uppercase; font-weight: 700; padding: 4mm; }
.bonus p { margin: 0; padding: 4mm 6mm; font-family: "Cormorant Garamond", serif; font-style: italic; font-size: 13pt; line-height: 1.3; }
.projs { display: grid; grid-template-columns: repeat(3, 1fr); gap: 5mm; }
.pj .im { height: 48mm; background: center/cover no-repeat var(--soft); position: relative; margin-bottom: 3mm; }
.pj .im span { position: absolute; left: 0; bottom: 0; background: var(--ink); color: #fff; font-size: 7.6pt; font-weight: 700; padding: 1.5mm 3mm; }
.pj h3 { font-weight: 600; font-size: 15pt; color: var(--ink); margin: 0; line-height: 1.12; }
.pj .town { color: var(--gold-ink); font-size: 7.4pt; letter-spacing: .12em; text-transform: uppercase; font-weight: 700; margin: 1mm 0; }
.pj p { font-size: 8.2pt; } .pj a { font-size: 7.8pt; color: var(--ink); font-weight: 700; text-decoration: none; border-bottom: 1pt solid var(--gold); }
.more { margin-top: 7mm; }
.homes { display: grid; grid-template-columns: 1fr 1fr; gap: 3mm 6mm; }
.homes > div { display: grid; grid-template-columns: 30mm 1fr; gap: 3mm; align-items: center; border-bottom: .4pt solid var(--line); padding-bottom: 3mm; }
.homes img { width: 30mm; height: 21mm; object-fit: cover; } .homes h4 { font-size: 8.2pt; margin: 0 0 .5mm; color: var(--ink); } .homes p { font-size: 7.6pt; color: var(--muted); margin: 0; } .homes p b { color: var(--ink); }
.timeline { position: relative; margin-left: 2mm; }
.timeline::before { content: ""; position: absolute; left: 31mm; top: 2mm; bottom: 2mm; width: 1pt; background: var(--gold); }
.timeline > div { display: grid; grid-template-columns: 28mm 1fr; gap: 9mm; padding: 2.4mm 0; position: relative; }
.timeline > div::before { content: ""; position: absolute; left: 29.6mm; top: 4mm; width: 3mm; height: 3mm; border-radius: 50%; background: var(--ink); border: 1pt solid #fff; }
.timeline b.d { font-family: "Cormorant Garamond", serif; color: var(--gold-ink); font-size: 13pt; font-weight: 600; line-height: 1.15; text-align: right; }
.timeline strong { color: var(--ink); } .timeline p { font-size: 8.4pt; margin: 0; }
.map { margin-top: 5mm; } .map img { width: 100%; border: .4pt solid var(--line); }
.outl { display: grid; grid-template-columns: 1fr 64mm; gap: 9mm; }
.arch.tall { width: 64mm; height: 200mm; }
.otherm { display: grid; grid-template-columns: 50mm 1fr; gap: 6mm; align-items: center; background: var(--ink); color: #fff; padding: 6mm; margin-bottom: 7mm; }
.otherm .k { color: var(--gold); } .otherm h3 { font-weight: 500; font-size: 20pt; margin: 0; line-height: 1.05; } .otherm h3 em { color: var(--gold); }
.otherm .tiles { margin: 0; } .otherm .tiles b { font-size: 18pt; }
.faq p { font-size: 8.4pt; }
.srcs { font-size: 7.6pt; line-height: 1.5; color: var(--muted); columns: 2; column-gap: 8mm; padding-left: 4mm; margin: 0; }
/* Cover: one full photo, the barometer, the title at the bottom, a gold bookmark with the rules. */
.cover { padding: 0; background: var(--deep); }
.cover .photo { position: absolute; inset: 0; background: center/cover no-repeat var(--deep); }
.cover .shade { position: absolute; inset: 0; background: linear-gradient(180deg, ${T.deep}b3 0%, ${T.deep}00 20%, ${T.deep}00 44%, ${T.deep}cc 62%, ${T.deep}f5 76%, ${T.deep} 100%); }
.cover .mast { position: absolute; left: 16mm; top: 14mm; display: flex; align-items: center; gap: 6mm; z-index: 2; }
.cover .lg { width: 50mm; } .cover .lg svg { width: 100%; height: auto; display: block; }
.cover .mast .series { display: flex; align-items: center; gap: 2.5mm; padding-left: 6mm; border-left: .5pt solid ${mix("#ffffff", T.deep, 0.4)}; font-size: 7.2pt; letter-spacing: .24em; text-transform: uppercase; font-weight: 700; color: var(--gold); }
.cover .mark { position: absolute; top: 0; right: 18mm; width: 34mm; background: var(--gold); color: var(--deep); text-align: center; padding: 14mm 3mm 9mm; clip-path: polygon(0 0, 100% 0, 100% 100%, 50% 92%, 0 100%); z-index: 3; }
.cover .mark b { display: block; font-family: "Cormorant Garamond", serif; font-size: 44pt; line-height: .9; font-weight: 600; }
.cover .mark span { display: block; font-size: 6.8pt; letter-spacing: .16em; text-transform: uppercase; font-weight: 700; line-height: 1.4; margin-top: 2mm; }
.cover .body { position: absolute; left: 16mm; right: 16mm; bottom: 16mm; color: #fff; z-index: 2; }
.cover h1 { font-family: "Cormorant Garamond", serif; font-weight: 500; font-size: 84pt; line-height: .9; margin: 2mm 0 0; color: #fff; }
.cover h1 small { display: block; font-size: 22pt; font-style: italic; color: var(--gold); margin-top: 2mm; }
.cover .hl { text-wrap: balance; font-family: "Cormorant Garamond", serif; font-style: italic; font-size: 21pt; line-height: 1.2; margin: 5mm 0 8mm; max-width: 150mm; color: ${mix("#ffffff", T.deep, 0.92)}; }
.cover .ks { display: grid; grid-template-columns: repeat(3, 1fr); border-top: .5pt solid ${mix("#ffffff", T.deep, 0.35)}; }
.cover .ks div { padding: 4mm 5mm 0 0; } .cover .ks div + div { padding-left: 5mm; border-left: .5pt solid ${mix("#ffffff", T.deep, 0.35)}; }
.cover .ks b { display: block; font-family: "Cormorant Garamond", serif; font-size: 26pt; font-weight: 600; color: #fff; line-height: 1; }
.cover .ks span { display: block; font-size: 7.4pt; color: ${mix("#ffffff", T.deep, 0.78)}; margin-top: 1.5mm; line-height: 1.35; }
.cover .free { margin-top: 6mm; display: flex; justify-content: space-between; font-size: 7pt; letter-spacing: .16em; text-transform: uppercase; color: ${mix("#ffffff", T.deep, 0.7)}; }
/* Back cover */
.back { background: var(--deep); color: #fff; padding: 22mm 18mm; }
.back .t { color: #fff; font-size: 34pt; } .back .t em { color: var(--gold); } .back .k { color: var(--gold); }
.back .lg { width: 46mm; } .back .lg svg { width: 100%; height: auto; }
.steps { display: grid; grid-template-columns: repeat(3, 1fr); gap: 6mm; margin: 8mm 0; }
.steps > div { border-top: 1pt solid var(--gold); padding-top: 3mm; font-size: 8.6pt; }
.steps b { font-family: "Cormorant Garamond", serif; color: var(--gold); font-size: 24pt; font-weight: 600; display: block; line-height: 1; margin-bottom: 1mm; }
.teamrow { display: grid; grid-template-columns: repeat(${Math.min(team.length, 4)}, 1fr); gap: 5mm; margin-top: 6mm; }
.teamrow > div { text-align: center; font-size: 8.6pt; } .teamrow .arch { width: 30mm; height: 38mm; margin: 0 auto 2mm; background: ${mix("#ffffff", T.deep, 0.08)}; }
.teamrow span { display: block; font-size: 7.2pt; color: ${mix("#ffffff", T.deep, 0.75)}; }
.back .contact { font-family: "Cormorant Garamond", serif; font-size: 20pt; margin: 4mm 0; } .back .contact span { color: var(--gold); }
.back .motto { font-family: "Cormorant Garamond", serif; font-style: italic; font-size: 17pt; margin-top: 8mm; } .back .motto span { color: var(--gold); }
.back .pf2 { position: absolute; left: 18mm; right: 18mm; bottom: 10mm; display: flex; justify-content: space-between; font-size: 7pt; color: ${mix("#ffffff", T.deep, 0.6)}; border-top: .5pt solid ${mix("#ffffff", T.deep, 0.2)}; padding-top: 2mm; }
</style>
<script>
// Long editions: shrink a page's content a little until it fits above the footer.
function fitPages() {
  for (const pg of document.querySelectorAll(".pg")) {
    const inner = pg.querySelector(":scope > .in");
    if (!inner) continue;
    const limit = pg.getBoundingClientRect().bottom - 50;
    for (let z = 1; z >= 0.8; z -= 0.02) {
      inner.style.zoom = z;
      const last = [...inner.querySelectorAll("*")].reduce((m, el) => Math.max(m, el.getBoundingClientRect().bottom), 0);
      if (last <= limit) break;
    }
  }
  document.body.dataset.fit = "done";
}
addEventListener("load", () => document.fonts.ready.then(fitPages));
</script></head><body data-fit="wait">

<section class="pg cover">
  <div class="photo" style="${media.cover ? `background-image:url('${media.cover}')` : ""}"></div>
  <div class="mast"><div class="lg">${logoNeg}</div><div class="series">${gauge("13mm", true)}<span>Marktbarometer</span></div></div>
  <div class="mark"><b>${tipsCount}</b><span>gouden<br>regels<br>van ons<br>team</span></div>
  <div class="body">
    <h1>${esc(place)}<small>Editie ${esc(report.edition)}</small></h1>
    <p class="hl">${esc(report.headline)}</p>
    <div class="ks">${(report.key_stats ?? [])
      .slice(0, 3)
      .map((s) => `<div><b>${esc(s.value)}</b><span>${esc(s.label)}</span></div>`)
      .join("")}</div>
    <div class="free"><span>Gratis · in het Nederlands</span><span>gold-estates.com</span></div>
  </div>
</section>

${pages.join("\n")}

<section class="pg back">
  <div class="lg">${logoNeg}</div>
  <div style="margin-top:26mm">${gauge("26mm", true)}<h2 class="t">Kopen in ${esc(place)}, <em>met een Belgisch team</em></h2>
  <p style="max-width:140mm;color:${mix("#ffffff", T.deep, 0.85)}">Gold Estates begeleidt Belgische en Nederlandse kopers in Spanje en Dubai: van de eerste vraag tot de sleuteloverdracht, in je eigen taal.</p>
  <div class="steps"><div><b>01</b><strong>Kennismaken</strong><br><span style="color:${mix("#ffffff", T.deep, 0.8)}">Een vrijblijvend gesprek over je plannen en budget.</span></div><div><b>02</b><strong>Selectie op maat</strong><br><span style="color:${mix("#ffffff", T.deep, 0.8)}">De wijken en woningen die bij je passen.</span></div><div><b>03</b><strong>Begeleiding tot de sleutel</strong><br><span style="color:${mix("#ffffff", T.deep, 0.8)}">Van bod en contract tot overdracht en verhuur.</span></div></div>
  <p class="contact">Bel of WhatsApp <span>+32 460 25 68 49</span> · info@gold-estates.com</p>
  <div class="teamrow">${team.map((t) => `<div><div class="arch">${t.photo ? `<img src="${t.photo}" alt="">` : ""}</div><b>${esc(t.name)}</b><span>${esc(t.role)}</span></div>`).join("")}</div>
  <p class="motto">We don't sell properties. <span>We change lives.</span></p></div>
  <div class="pf2"><span>${esc(report.licence)}</span><span>gold-estates.com</span></div>
</section>
</body></html>`;
}
