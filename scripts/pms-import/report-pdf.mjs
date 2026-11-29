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
