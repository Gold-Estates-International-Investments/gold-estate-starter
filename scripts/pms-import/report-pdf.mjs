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
    { name: "Bruno Van Den Driessche", role: "Medeoprichter · International Sales" },
    { name: "Pieter Moyson", role: "Sales Manager Dubai" },
    { name: "Joost Busschaert", role: "Adviseur Dubai", file: "joost-busschaert.jpg" },
  ],
  es: [
    { name: "Nicolas Devriendt", role: "Sales Manager Spanje", lead: true },
    { name: "Sylvia Vandenberghe", role: "Sales Spanje" },
    { name: "Bruno Van Den Driessche", role: "Medeoprichter · International Sales" },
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
.cover .team span { display: block; font-size: 7pt; color: rgba(255,255,255,.7); line-height: 1.25; }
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
.back .person span { color: rgba(255,255,255,.75); }
.back dl { margin: 14mm 0 0; display: grid; grid-template-columns: 1fr 1fr; gap: 6mm; }
.back dt { font-size: 7.6pt; letter-spacing: .2em; text-transform: uppercase; color: var(--accent); font-weight: 700; }
.back dd { margin: 1mm 0 0; font-size: 13pt; }
.back dd a { color: #fff; text-decoration: none; }
.back .licence { position: absolute; left: 16mm; right: 16mm; bottom: 16mm; font-size: 7.6pt; color: rgba(255,255,255,.6); border-top: .4pt solid rgba(255,255,255,.2); padding-top: 3mm; }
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
    <div class="person">${face(lead, "34mm")}<div><b>${esc(lead.name)}</b><span>${esc(lead.role)}</span><p style="margin:3mm 0 0;color:rgba(255,255,255,.85);max-width:110mm">Vragen over deze cijfers of over je aankoop in ${esc(place)}? Plan een vrijblijvend gesprek.</p></div></div>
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
export function magHtml({ g, report, mag, team, photos, homes, media }) {
  const market = report.market;
  const T = THEMES[market];
  const place = market === "ae" ? "Dubai" : "Spanje";
  const A = mag.authors;
  const logoPos = readFileSync(join(here, "../../public/assets/logo-positive.svg"), "utf8");
  const logoNeg = readFileSync(join(here, "../../public/assets/logo-negative.svg"), "utf8");
  const H = (t, tag = "h2") =>
    `<${tag} class="t">${esc(t.title_a)} <em>${esc(t.title_b)}</em></${tag}>`;
  const kicker = (k) => `<p class="k">${esc(k)}</p>`;
  const ph = (name) => photos[name] ?? null;
  const foot = (label) =>
    `<div class="pf"><span>Gold Estates · Marktbarometer ${esc(place)} · ${esc(report.edition)}</span><span>${esc(label)}</span></div>`;
  const drop = (text) => {
    const t = String(text ?? "");
    return `<p class="lead"><span class="drop">${esc(t.slice(0, 1))}</span>${esc(t.slice(1))}</p>`;
  };
  const maxBar = Math.max(...mag.market.bars.rows.map((r) => r.value || 0), 1);
  const big = homes.slice(0, 3);
  const small = homes.slice(3, 9);
  const money = (n) => `€ ${Math.round(n).toLocaleString("nl-BE")}`;
  const sections = [
    ["De markt", mag.market],
    ["Wat wij verwachten", mag.expect],
    ["Waar je geld het hardst werkt", mag.picks],
    ["Twee opties", mag.compare],
    ["Uit de praktijk", mag.column],
    ["Gouden tips", mag.tips],
    [mag.special.title_a, mag.special],
    ["Projecten", { title_a: "Drie projecten", title_b: "uit ons aanbod" }],
    ["Agenda", mag.agenda],
    ["Vooruitblik", mag.outlook],
  ];
  return `<!doctype html><html lang="nl"><head><meta charset="utf-8">
<link href="https://fonts.googleapis.com/css2?family=Open+Sans:wght@300;400;600;700&family=Playfair+Display:ital,wght@0,400;0,600;1,400;1,600&display=swap" rel="stylesheet">
<style>
@page { size: A4; margin: 0; }
:root { --ink:${T.ink}; --deep:${T.deep}; --soft:${T.soft}; --gold:${T.accent}; --gold-ink:${T.accentInk}; --text:#1c1e22; --muted:#5f636a; --line:#dfe2e7; }
* { box-sizing: border-box; }
body { margin: 0; font-family: "Open Sans", Arial, sans-serif; color: var(--text); font-size: 9.4pt; line-height: 1.55; }
p { margin: 0 0 2.6mm; }
.pg { width: 210mm; height: 297mm; position: relative; overflow: hidden; padding: 16mm 16mm 20mm; break-after: page; }
.hd { display: flex; justify-content: space-between; align-items: center; font-size: 7.4pt; color: var(--muted); border-bottom: .5pt solid var(--line); padding-bottom: 2.5mm; margin-bottom: 8mm; }
.hd b { color: var(--ink); font-weight: 600; } .hd .lg { width: 30mm; } .hd .lg svg { width: 100%; height: auto; display: block; }
.pf { position: absolute; left: 16mm; right: 16mm; bottom: 9mm; display: flex; justify-content: space-between; font-size: 7pt; color: var(--muted); border-top: .5pt solid var(--line); padding-top: 2mm; }
.k { font-size: 7.4pt; letter-spacing: .22em; text-transform: uppercase; color: var(--gold-ink); font-weight: 700; margin-bottom: 2mm; }
.t { font-family: "Playfair Display", Georgia, serif; font-weight: 400; font-size: 25pt; line-height: 1.1; color: var(--ink); margin: 0 0 4mm; letter-spacing: -.01em; }
.t em { color: var(--gold-ink); font-style: italic; }
.lead { font-size: 11pt; line-height: 1.55; color: var(--text); margin-bottom: 6mm; }
.drop { float: left; font-family: "Playfair Display", serif; font-size: 34pt; line-height: .9; color: var(--ink); margin: 1mm 2mm 0 0; }
.cols2 { columns: 2; column-gap: 8mm; } .cols2 p { break-inside: avoid; }
.stats { display: grid; grid-template-columns: repeat(4, 1fr); gap: 5mm; margin: 2mm 0 7mm; border-top: 1pt solid var(--gold); padding-top: 4mm; }
.stats b { display: block; font-family: "Playfair Display", serif; font-size: 22pt; font-weight: 400; color: var(--ink); line-height: 1.05; }
.stats span { display: block; font-size: 8pt; color: var(--muted); margin-top: 1mm; line-height: 1.35; }
.box { background: var(--ink); color: #fff; padding: 6mm 7mm; }
.box .k { color: var(--gold); } .box b { color: #fff; }
.soft { background: var(--soft); padding: 5mm 6mm; }
.quote { font-family: "Playfair Display", serif; font-style: italic; font-size: 14pt; line-height: 1.35; color: var(--ink); border-left: 1pt solid var(--gold); padding-left: 5mm; margin: 6mm 0; }
.bars { margin-top: 4mm; } .bar { display: grid; grid-template-columns: 20mm 1fr 26mm; gap: 3mm; align-items: center; margin: 2mm 0; font-size: 8.6pt; }
.bar i { display: block; height: 5mm; background: var(--gold); } .bar:last-child i { background: var(--ink); }
.top { display: grid; grid-template-columns: repeat(4, 1fr); gap: 4mm; margin-top: 6mm; }
.top b { font-family: "Playfair Display", serif; font-size: 20pt; color: var(--gold-ink); font-weight: 400; display: block; }
.top strong { display: block; color: var(--ink); } .top span { font-size: 8pt; color: var(--muted); }
.cards2 { display: grid; grid-template-columns: 1fr 1fr; gap: 5mm; }
.card { border: .5pt solid var(--line); padding: 5mm; }
.card h4 { margin: 0 0 2mm; font-size: 10.5pt; color: var(--ink); }
.card .n { font-family: "Playfair Display", serif; color: var(--gold-ink); font-size: 13pt; margin-right: 2mm; }
.areas { display: grid; grid-template-columns: repeat(3, 1fr); gap: 5mm; }
.area .tag { font-size: 7pt; letter-spacing: .18em; text-transform: uppercase; color: var(--gold-ink); font-weight: 700; }
.area h3 { font-family: "Playfair Display", serif; font-weight: 400; font-size: 16pt; color: var(--ink); margin: 1mm 0 2mm; line-height: 1.15; }
.area table { width: 100%; border-collapse: collapse; margin: 3mm 0; font-size: 8.4pt; }
.area td { padding: 1.6mm 0; border-bottom: .4pt solid var(--line); } .area td:last-child { text-align: right; font-weight: 600; color: var(--ink); }
.tip { background: var(--soft); padding: 3mm 4mm; font-size: 8.4pt; }
.vs { display: grid; grid-template-columns: 1fr 1fr; gap: 0; }
.vs > div { padding: 7mm; } .vs > div:last-child { background: var(--ink); color: #fff; }
.vs h3 { font-family: "Playfair Display", serif; font-weight: 400; font-size: 18pt; margin: 1mm 0; }
.vs .price { font-family: "Playfair Display", serif; font-size: 20pt; color: var(--gold-ink); } .vs > div:last-child .price { color: var(--gold); }
.vs ul { padding-left: 4mm; margin: 3mm 0 0; } .vs li { margin: 1.5mm 0; }
.person { position: absolute; top: 0; bottom: 0; width: 82mm; background: center/cover no-repeat var(--deep); }
.person .cap { position: absolute; left: 0; right: 0; bottom: 0; padding: 6mm; color: #fff; background: linear-gradient(transparent, rgba(0,0,0,.65)); }
.person .cap b { display: block; font-size: 11pt; } .person .cap span { font-size: 8pt; opacity: .85; }
.sig { font-family: "Playfair Display", serif; font-style: italic; font-size: 15pt; color: var(--ink); margin-top: 4mm; }
.tips { display: grid; grid-template-columns: 1fr 1fr; gap: 4mm 8mm; }
.tips > div { display: grid; grid-template-columns: 9mm 1fr; gap: 2mm; } .tips b.n { font-family: "Playfair Display", serif; font-size: 20pt; color: var(--gold-ink); font-weight: 400; line-height: 1; }
.tips h4 { margin: 0 0 1mm; font-size: 10pt; color: var(--ink); } .tips p { font-size: 8.6pt; }
.authorrow { display: flex; align-items: center; gap: 4mm; float: right; margin: 0 0 4mm 6mm; }
.face { border-radius: 50%; object-fit: cover; border: 1pt solid var(--gold); }
.proj { display: grid; grid-template-columns: 70mm 1fr; gap: 6mm; margin-bottom: 6mm; break-inside: avoid; }
.proj img { width: 70mm; height: 46mm; object-fit: cover; } .proj .num { font-family: "Playfair Display", serif; color: var(--gold-ink); font-size: 11pt; }
.proj h3 { font-family: "Playfair Display", serif; font-weight: 400; font-size: 15pt; color: var(--ink); margin: 1mm 0; }
.homes { display: grid; grid-template-columns: repeat(3, 1fr); gap: 4mm; } .homes img { width: 100%; height: 26mm; object-fit: cover; } .homes h4 { font-size: 8.2pt; margin: 1.5mm 0 .5mm; color: var(--ink); } .homes p { font-size: 7.6pt; color: var(--muted); margin: 0; }
.agenda div { display: grid; grid-template-columns: 30mm 1fr; gap: 5mm; padding: 3mm 0; border-bottom: .4pt solid var(--line); }
.agenda b.d { font-family: "Playfair Display", serif; color: var(--gold-ink); font-size: 12pt; font-weight: 400; } .agenda strong { color: var(--ink); }
.cover { padding: 0; }
.cover .top { position: absolute; left: 16mm; right: 16mm; top: 14mm; display: flex; justify-content: space-between; align-items: flex-start; margin: 0; }
.cover .lg { width: 46mm; } .cover .lg svg { width: 100%; height: auto; }
.cover .ed { font-size: 7.4pt; letter-spacing: .22em; text-transform: uppercase; color: var(--gold-ink); font-weight: 700; text-align: right; }
.cover .name { position: absolute; left: 16mm; top: 34mm; }
.cover .name small { font-size: 9pt; letter-spacing: .3em; text-transform: uppercase; color: var(--gold-ink); font-weight: 700; }
.cover .name h1 { font-family: "Playfair Display", serif; font-weight: 400; font-size: 66pt; line-height: .95; color: var(--ink); margin: 2mm 0 0; }
.cover .name h1 em { display: block; color: var(--gold-ink); font-size: 34pt; font-style: italic; }
.cover .photo { position: absolute; left: 0; right: 0; top: 96mm; height: 140mm; background: center/cover no-repeat var(--deep); }
.cover .band { position: absolute; left: 0; right: 0; top: 236mm; bottom: 0; background: var(--ink); color: #fff; padding: 7mm 16mm; }
.cover .band .hl { font-family: "Playfair Display", serif; font-size: 17pt; line-height: 1.2; margin-bottom: 5mm; }
.cover .band .teasers { display: grid; grid-template-columns: repeat(4, 1fr); gap: 5mm; font-size: 8pt; }
.cover .band .teasers b { display: block; color: var(--gold); font-size: 7pt; letter-spacing: .16em; text-transform: uppercase; }
.cover .badge { position: absolute; right: 16mm; top: 214mm; width: 40mm; height: 40mm; border-radius: 50%; background: var(--gold); color: var(--deep); display: grid; place-items: center; text-align: center; font-size: 7.4pt; font-weight: 700; letter-spacing: .08em; text-transform: uppercase; line-height: 1.25; }
.cover .badge b { display: block; font-family: "Playfair Display", serif; font-size: 26pt; letter-spacing: 0; }
.toc { list-style: none; padding: 0; margin: 4mm 0 0; } .toc li { display: grid; grid-template-columns: 9mm 1fr; padding: 2mm 0; border-bottom: .4pt solid var(--line); font-size: 9pt; } .toc b { color: var(--gold-ink); }
.back { background: var(--ink); color: #fff; }
.back .t { color: #fff; } .back .t em { color: var(--gold); }
.steps { display: grid; grid-template-columns: repeat(3, 1fr); gap: 6mm; margin: 8mm 0; } .steps b { font-family: "Playfair Display", serif; color: var(--gold); font-size: 22pt; font-weight: 400; display: block; }
.teamrow { display: grid; grid-template-columns: repeat(${Math.min(team.length, 4)}, 1fr); gap: 5mm; margin-top: 8mm; }
.teamrow div { text-align: center; } .teamrow img { width: 28mm; height: 28mm; } .teamrow b { display: block; margin-top: 2mm; font-size: 9pt; } .teamrow span { font-size: 7.4pt; opacity: .75; }
</style></head><body>

<section class="pg cover">
  <div class="top"><div class="lg">${logoPos}</div><div class="ed">Marktbarometer · editie ${esc(report.edition)}<br>Gratis · in het Nederlands</div></div>
  <div class="name"><small>Marktbarometer</small><h1>${esc(place)}<em>${esc(report.edition)}</em></h1></div>
  <div class="photo" style="${media.cover ? `background-image:url('${media.cover}')` : ""}"></div>
  <div class="badge"><div><b>8</b>gouden tips<br>voor slimmer<br>kopen</div></div>
  <div class="band"><p class="hl">${esc(report.headline)}</p><div class="teasers">${[
    mag.picks,
    mag.compare,
    mag.special,
    mag.outlook,
  ]
    .map((x) => `<div><b>${esc(x.title_a)}</b>${esc(x.title_b)}</div>`)
    .join("")}</div></div>
</section>

<section class="pg">
  <div class="hd"><div class="lg">${logoPos}</div><span>Voorwoord</span></div>
  <div style="display:grid;grid-template-columns:62mm 1fr;gap:9mm">
    <div>${ph(A.foreword.name) ? `<img src="${ph(A.foreword.name)}" style="width:62mm;height:78mm;object-fit:cover" alt="">` : ""}<p style="margin-top:3mm"><b style="color:var(--ink)">${esc(A.foreword.name)}</b><br><span style="font-size:8pt;color:var(--muted)">${esc(A.foreword.role)}</span></p></div>
    <div>${kicker("Voorwoord")}${H(mag.foreword)}${mag.foreword.paragraphs.map((x) => `<p>${esc(x)}</p>`).join("")}<p class="sig">${esc(A.foreword.name)}</p></div>
  </div>
  <div class="soft" style="margin-top:8mm">${kicker("In deze editie")}<ol class="toc">${sections
    .map(
      ([k, x], i) =>
        `<li><b>${String(i + 1).padStart(2, "0")}</b><span><strong>${esc(k)}</strong> · ${esc(x.title_a)} ${esc(x.title_b)}</span></li>`,
    )
    .join("")}</ol></div>
  ${foot("2")}
</section>

<section class="pg">
  <div class="hd"><b>De markt</b><span>${esc(place)} · ${esc(report.edition)}</span></div>
  ${kicker("Waar de markt staat")}${H(mag.market)}${drop(mag.market.lead)}
  <div class="stats">${mag.market.stats.map((s) => `<div><b>${esc(s.value)}</b><span>${esc(s.label)}</span></div>`).join("")}</div>
  <div class="cols2">${mag.market.paragraphs.map((p) => `<p><b style="color:var(--ink)">${esc(p.bold)}</b> ${esc(p.text)}</p>`).join("")}</div>
  <div style="display:grid;grid-template-columns:1fr 1fr;gap:8mm;margin-top:5mm">
    <div>${kicker(mag.market.bars.title)}<div class="bars">${mag.market.bars.rows
      .map(
        (r) =>
          `<div class="bar"><span>${esc(r.label)}</span><i style="width:${Math.max(6, Math.round((100 * (r.value || 0)) / maxBar))}%"></i><b>${esc(r.display)}</b></div>`,
      )
      .join(
        "",
      )}</div><p style="font-size:7.4pt;color:var(--muted);margin-top:2mm">${esc(mag.market.bars.note)} Bron: ${esc(mag.market.bars.source)}</p></div>
    <div class="soft">${kicker(mag.market.top.title)}${mag.market.top.items.map((x, i) => `<p><b style="color:var(--gold-ink)">${i + 1}</b> <strong style="color:var(--ink)">${esc(x.name)}</strong>: ${esc(x.text)}</p>`).join("")}</div>
  </div>
  <p style="font-size:7.4pt;color:var(--muted);margin-top:4mm">Bron: ${esc(mag.market.source)}</p>
  ${foot("3")}
</section>

<section class="pg">
  <div class="hd"><b>Wat wij verwachten</b><span>${esc(place)}</span></div>
  ${kicker("Wat wij verwachten")}${H(mag.expect)}${drop(mag.expect.lead)}
  <div class="cards2">${mag.expect.factors.map((f, i) => `<div class="card"><h4><span class="n">0${i + 1}</span>${esc(f.title)}</h4><p>${esc(f.text)}</p></div>`).join("")}</div>
  <div class="box" style="margin-top:6mm">${kicker("In het kort")}${mag.expect.points.map((p) => `<p><b>${esc(p.bold)}</b> ${esc(p.text)}</p>`).join("")}</div>
  <p class="quote">${esc(mag.expect.quote)}</p>
  ${foot("4")}
</section>

<section class="pg">
  <div class="hd"><b>Wijken</b><span>${esc(place)}</span></div>
  ${kicker("Betaalbaar investeren")}${H(mag.picks)}${drop(mag.picks.lead)}
  <div class="areas">${mag.picks.areas
    .map(
      (a) =>
        `<div class="area"><span class="tag">${esc(a.tag)}</span><h3>${esc(a.name)}</h3><p>${esc(a.text)}</p><table>${a.facts.map((f) => `<tr><td>${esc(f.label)}</td><td>${esc(f.value)}</td></tr>`).join("")}</table><div class="tip"><b>Tip:</b> ${esc(a.tip)}</div></div>`,
    )
    .join("")}</div>
  <p style="font-size:7.4pt;color:var(--muted);margin-top:5mm">Bron: ${esc(mag.picks.source)} Prijzen en rendementen verschillen per gebouw; gemeten cijfers, geen belofte.</p>
  ${foot("5")}
</section>

<section class="pg">
  <div class="hd"><b>Twee opties</b><span>${esc(place)}</span></div>
  ${kicker("Naast elkaar")}${H(mag.compare)}${drop(mag.compare.lead)}
  <div class="vs">${[mag.compare.a, mag.compare.b]
    .map(
      (x) =>
        `<div><span class="k">${esc(x.tag)}</span><h3>${esc(x.name)}</h3><div class="price">${esc(x.price)}</div><span style="font-size:8pt">${esc(x.price_label)}</span><p style="margin-top:3mm">${esc(x.text)}</p><ul>${x.points.map((p) => `<li>${esc(p)}</li>`).join("")}</ul></div>`,
    )
    .join("")}</div>
  <div class="cards2" style="margin-top:5mm"><div class="soft">${esc(mag.compare.choose_a)}</div><div class="soft">${esc(mag.compare.choose_b)}</div></div>
  <p class="quote">${esc(mag.compare.quote)}</p>
  <p style="font-size:7.4pt;color:var(--muted)">Bron: ${esc(mag.compare.source)}</p>
  ${foot("6")}
</section>

<section class="pg" style="padding-left:98mm">
  <div class="person" style="left:0;${ph(A.column.name) ? `background-image:url('${ph(A.column.name)}')` : ""}"><div class="cap"><b>${esc(A.column.name)}</b><span>${esc(A.column.role)}</span></div></div>
  ${kicker("Uit de praktijk")}${H(mag.column)}<p class="quote">“${esc(mag.column.quote)}”</p>
  ${mag.column.paragraphs.map((x) => `<p>${esc(x)}</p>`).join("")}
  <p class="sig">${esc(A.column.name.split(" ")[0])}</p><p style="font-size:8pt;color:var(--muted)">${esc(A.column.role)} · info@gold-estates.com</p>
  ${foot("7")}
</section>

<section class="pg">
  <div class="hd"><b>Tips</b><span>${esc(place)}</span></div>
  <div class="authorrow">${ph(A.tips.name) ? `<img class="face" src="${ph(A.tips.name)}" style="width:24mm;height:24mm" alt="">` : ""}<div><b style="color:var(--ink)">${esc(A.tips.name)}</b><br><span style="font-size:8pt;color:var(--muted)">${esc(A.tips.role)}</span></div></div>
  ${kicker(`De tips van ${A.tips.name.split(" ")[0]}`)}${H(mag.tips)}<p class="lead">${esc(mag.tips.intro)}</p>
  <div class="tips">${mag.tips.items.map((t, i) => `<div><b class="n">${i + 1}</b><div><h4>${esc(t.title)}</h4><p>${esc(t.text)}</p></div></div>`).join("")}</div>
  <div class="box" style="margin-top:6mm">${kicker(`Bonustip van ${A.tips.name.split(" ")[0]}`)}<p style="font-family:'Playfair Display',serif;font-style:italic;font-size:12pt">„${esc(mag.tips.bonus)}”</p></div>
  ${foot("8")}
</section>

<section class="pg">
  <div class="hd"><b>${esc(mag.special.title_a)}</b><span>${esc(place)}</span></div>
  ${kicker(market === "ae" ? "Verblijf" : "Praktisch")}${H(mag.special)}${drop(mag.special.lead)}
  <div class="stats" style="grid-template-columns:repeat(3,1fr)">${mag.special.stats.map((s) => `<div><b>${esc(s.value)}</b><span>${esc(s.label)}</span></div>`).join("")}</div>
  <div class="cards2">${mag.special.cards.map((c) => `<div class="card"><h4>${esc(c.title)}</h4><p>${esc(c.text)}</p></div>`).join("")}</div>
  <div class="box" style="margin-top:6mm">${kicker("Goed om te weten")}${mag.special.points.map((p) => `<p><b>${esc(p.bold)}</b> ${esc(p.text)}</p>`).join("")}</div>
  <p style="font-size:7.4pt;color:var(--muted);margin-top:4mm">Bron: ${esc(mag.special.source)} Voorwaarden kunnen wijzigen; we helpen je graag met de actuele regels.</p>
  ${foot("9")}
</section>

${
  big.length
    ? `<section class="pg">
  <div class="hd"><b>Projecten</b><span>${esc(place)}</span></div>
  ${kicker("Uit ons aanbod")}<h2 class="t">Drie projecten <em>om te volgen</em></h2>
  ${big
    .map(
      (h, i) =>
        `<div class="proj">${h.img ? `<img src="${h.img}" alt="">` : "<div></div>"}<div><span class="num">0${i + 1}</span><h3>${esc(h.title)}</h3><p style="color:var(--muted)">${esc(h.town)}</p><p>${h.beds ? `${h.beds} slaapkamers · ` : ""}${h.m2 ? `${Math.round(h.m2)} m² · ` : ""}<b style="color:var(--ink)">vanaf ${money(h.price)}</b></p><p style="font-size:8pt"><a href="${esc(h.url)}" style="color:var(--gold-ink)">Bekijk op gold-estates.com</a></p></div></div>`,
    )
    .join("")}
  ${small.length ? `${kicker("Nog meer uit ons aanbod")}<div class="homes">${small.map((h) => `<div>${h.img ? `<img src="${h.img}" alt="">` : ""}<h4>${esc(h.title)}</h4><p>${esc(h.town)} · vanaf ${money(h.price)}</p></div>`).join("")}</div>` : ""}
  ${foot("10")}
</section>`
    : ""
}

<section class="pg">
  <div class="hd"><b>Agenda</b><span>${esc(place)}</span></div>
  ${kicker("Om naar uit te kijken")}${H(mag.agenda)}<p class="lead">${esc(mag.agenda.lead)}</p>
  <div class="agenda">${mag.agenda.items.map((i) => `<div><b class="d">${esc(i.date)}</b><div><strong>${esc(i.title)}</strong><p>${esc(i.text)}</p></div></div>`).join("")}</div>
  ${media.map ? `<div style="margin-top:6mm"><img src="${media.map}" style="width:100%;border:.4pt solid var(--line)" alt=""></div>` : ""}
  ${foot("11")}
</section>

<section class="pg" style="padding-right:98mm">
  <div class="person" style="right:0;${ph(A.outlook.name) ? `background-image:url('${ph(A.outlook.name)}')` : ""}"><div class="cap"><b>${esc(A.outlook.name)}</b><span>${esc(A.outlook.role)}</span></div></div>
  ${kicker("Vooruitblik 2027")}${H(mag.outlook)}<p class="quote">“${esc(mag.outlook.quote)}”</p>
  ${mag.outlook.paragraphs.map((x) => `<p>${esc(x)}</p>`).join("")}
  <p class="sig">${esc(A.outlook.name.split(" ")[0])}</p>
  ${foot("12")}
</section>

<section class="pg">
  <div class="hd"><b>Vragen en bronnen</b><span>${esc(place)}</span></div>
  ${
    g.other
      ? `<div class="soft" style="margin-bottom:6mm">${kicker(`Ook interessant: Marktbarometer ${g.other.market === "ae" ? "Dubai" : "Spanje"}`)}<div class="stats" style="grid-template-columns:repeat(3,1fr);border:0;margin:0;padding:0">${g.other.key_stats.map((s) => `<div><b>${esc(s.value)}</b><span>${esc(s.label)}</span></div>`).join("")}</div></div>`
      : ""
  }
  ${kicker("Veelgestelde vragen")}<div class="cols2">${(mag.faq ?? []).map((f) => `<p><b style="color:var(--ink)">${esc(f.q)}</b><br>${esc(strip(f.a))}</p>`).join("")}</div>
  ${kicker("Bronnen")}<ol style="font-size:7pt;color:var(--muted);columns:2;column-gap:8mm;padding-left:4mm">${(mag.sources ?? []).map((x) => `<li>${esc(x.title)}</li>`).join("")}</ol>
  ${foot("13")}
</section>

<section class="pg back">
  <div class="lg" style="width:46mm">${logoNeg}</div>
  <div style="margin-top:40mm">${kicker("Je volgende stap")}<h2 class="t" style="font-size:32pt">Kopen in ${esc(place)}, <em>met een Belgisch team</em></h2>
  <p style="max-width:140mm;color:rgba(255,255,255,.85)">Gold Estates begeleidt Belgische en Nederlandse kopers in Spanje en Dubai: van de eerste vraag tot de sleuteloverdracht, in je eigen taal.</p>
  <div class="steps"><div><b>01</b><strong>Kennismaken</strong><br><span style="opacity:.8">Een vrijblijvend gesprek over je plannen en budget.</span></div><div><b>02</b><strong>Selectie op maat</strong><br><span style="opacity:.8">De wijken en woningen die bij je passen.</span></div><div><b>03</b><strong>Begeleiding tot de sleutel</strong><br><span style="opacity:.8">Van bod en contract tot overdracht en verhuur.</span></div></div>
  <p style="font-family:'Playfair Display',serif;font-size:18pt">Bel of WhatsApp <span style="color:var(--gold)">+32 460 25 68 49</span> · info@gold-estates.com</p>
  <div class="teamrow">${team.map((t) => `<div>${t.photo ? `<img class="face" src="${t.photo}" alt="">` : ""}<b>${esc(t.name)}</b><span>${esc(t.role)}</span></div>`).join("")}</div>
  <p style="font-family:'Playfair Display',serif;font-style:italic;font-size:15pt;margin-top:10mm">We don't sell properties. <span style="color:var(--gold)">We change lives.</span></p></div>
  <div class="pf" style="color:rgba(255,255,255,.6);border-color:rgba(255,255,255,.2)"><span>${esc(report.licence)}</span><span>gold-estates.com</span></div>
</section>
</body></html>`;
}
