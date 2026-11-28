#!/usr/bin/env node
/**
 * Guide PDFs (db/pms/071): every published guide, in every language it has, as a designed PDF
 * for the download library: cover, contents, the guide, questions and answers, plus two extras
 * that are only in the PDF (a checklist to tick off and a cost overview to fill in, written by
 * Claude from the guide), and how to reach us. Stored in the private bucket "guide-pdfs";
 * visitors get a link after the download form. Only guides whose text changed are made again.
 * GitHub Action "Guide PDFs". Env: SITE_URL, IMPORT_TOKEN, ANTHROPIC_API_KEY (opt.
 * ANTHROPIC_WORKSPACE_ID), FORCE=1 to make all again.
 */
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import Anthropic from "@anthropic-ai/sdk";

const here = dirname(fileURLToPath(import.meta.url));
const SITE_URL = (process.env.SITE_URL ?? "").replace(/\/$/, "");
const TOKEN = process.env.IMPORT_TOKEN ?? "";
const MODEL = "claude-opus-5-5";

const anthropic = new Anthropic({
  maxRetries: 6,
  ...(process.env.ANTHROPIC_WORKSPACE_ID
    ? { defaultHeaders: { "anthropic-workspace-id": process.env.ANTHROPIC_WORKSPACE_ID } }
    : {}),
});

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

// The words around the guide, per language.
const W = {
  nl: {
    free: "Gratis gids",
    contents: "Inhoud",
    faq: "Veelgestelde vragen",
    check: "Checklist",
    checkIntro: "Vink af wat je al gedaan hebt.",
    costs: "Kostenoverzicht",
    costsIntro:
      "Vul in wat het voor jouw aankoop wordt. Je adviseur helpt je graag met de juiste bedragen.",
    item: "Post",
    note: "Toelichting",
    amount: "Bedrag",
    total: "Totaal",
    help: "Vragen over jouw aankoop?",
    helpText:
      "Onze adviseurs kennen Spanje en Dubai en begeleiden je persoonlijk, van de eerste vraag tot de sleutels.",
    stand: "Stand",
    site: "Meer gidsen en het volledige aanbod",
  },
  "nl-be": null,
  en: {
    free: "Free guide",
    contents: "Contents",
    faq: "Frequently asked questions",
    check: "Checklist",
    checkIntro: "Tick off what you have already done.",
    costs: "Cost overview",
    costsIntro:
      "Fill in what applies to your purchase. Your adviser will gladly help with the right amounts.",
    item: "Item",
    note: "Explanation",
    amount: "Amount",
    total: "Total",
    help: "Questions about your purchase?",
    helpText:
      "Our advisers know Spain and Dubai and guide you personally, from the first question to the keys.",
    stand: "Status",
    site: "More guides and all homes",
  },
  fr: {
    free: "Guide gratuit",
    contents: "Sommaire",
    faq: "Questions fréquentes",
    check: "Check-list",
    checkIntro: "Cochez ce que vous avez déjà fait.",
    costs: "Aperçu des coûts",
    costsIntro:
      "Complétez selon votre achat. Votre conseiller vous aide volontiers avec les bons montants.",
    item: "Poste",
    note: "Explication",
    amount: "Montant",
    total: "Total",
    help: "Des questions sur votre achat ?",
    helpText:
      "Nos conseillers connaissent l’Espagne et Dubaï et vous accompagnent personnellement, de la première question à la remise des clés.",
    stand: "Situation",
    site: "Plus de guides et tous nos biens",
  },
  es: {
    free: "Guía gratuita",
    contents: "Índice",
    faq: "Preguntas frecuentes",
    check: "Lista de control",
    checkIntro: "Marca lo que ya has hecho.",
    costs: "Resumen de costes",
    costsIntro:
      "Rellena lo que corresponde a tu compra. Tu asesor te ayuda con los importes correctos.",
    item: "Concepto",
    note: "Explicación",
    amount: "Importe",
    total: "Total",
    help: "¿Preguntas sobre tu compra?",
    helpText:
      "Nuestros asesores conocen España y Dubái y te acompañan personalmente, desde la primera pregunta hasta las llaves.",
    stand: "Situación",
    site: "Más guías y todas las viviendas",
  },
  de: {
    free: "Kostenloser Ratgeber",
    contents: "Inhalt",
    faq: "Häufige Fragen",
    check: "Checkliste",
    checkIntro: "Haken Sie ab, was Sie schon erledigt haben.",
    costs: "Kostenübersicht",
    costsIntro:
      "Tragen Sie ein, was für Ihren Kauf gilt. Ihr Berater hilft gern mit den richtigen Beträgen.",
    item: "Posten",
    note: "Erläuterung",
    amount: "Betrag",
    total: "Summe",
    help: "Fragen zu Ihrem Kauf?",
    helpText:
      "Unsere Berater kennen Spanien und Dubai und begleiten Sie persönlich, von der ersten Frage bis zur Schlüsselübergabe.",
    stand: "Stand",
    site: "Weitere Ratgeber und alle Immobilien",
  },
  pl: {
    free: "Bezpłatny poradnik",
    contents: "Spis treści",
    faq: "Najczęstsze pytania",
    check: "Lista kontrolna",
    checkIntro: "Zaznacz, co już zrobiłeś.",
    costs: "Zestawienie kosztów",
    costsIntro: "Uzupełnij dla swojego zakupu. Twój doradca chętnie pomoże z właściwymi kwotami.",
    item: "Pozycja",
    note: "Wyjaśnienie",
    amount: "Kwota",
    total: "Razem",
    help: "Pytania o Twój zakup?",
    helpText:
      "Nasi doradcy znają Hiszpanię i Dubaj i prowadzą Cię osobiście, od pierwszego pytania do kluczy.",
    stand: "Stan",
    site: "Więcej poradników i wszystkie nieruchomości",
  },
};
W["nl-be"] = W.nl;
const LANG_NAME = {
  nl: "Dutch",
  "nl-be": "Belgian Dutch (Flemish)",
  en: "English",
  fr: "French",
  es: "Spanish (Spain)",
  de: "German",
  pl: "Polish",
};
const PATH = {
  nl: "/nl/gidsen",
  "nl-be": "/nl-be/gidsen",
  en: "/guides",
  fr: "/fr/guides",
  es: "/es/guias",
  de: "/de/ratgeber",
  pl: "/pl/poradniki",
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

const extrasSchema = {
  type: "object",
  properties: {
    checklistTitle: { type: "string" },
    checklist: { type: "array", items: { type: "string" } },
    costsTitle: { type: "string" },
    costs: {
      type: "array",
      items: {
        type: "object",
        properties: { label: { type: "string" }, note: { type: "string" } },
        required: ["label", "note"],
        additionalProperties: false,
      },
    },
  },
  required: ["checklistTitle", "checklist", "costsTitle", "costs"],
  additionalProperties: false,
};

const plain = (html) =>
  html
    .replace(/<[^>]+>/g, " ")
    .replace(/\s+/g, " ")
    .trim();

/** The checklist and cost overview that are only in the PDF, from the guide's own text. */
async function extras(g) {
  const msg = await anthropic.messages
    .stream({
      model: MODEL,
      max_tokens: 6000,
      output_config: { effort: "medium", format: { type: "json_schema", schema: extrasSchema } },
      system: `You make two practical extras for a PDF guide of Gold Estates (real estate in Spain and Dubai for Belgian and Dutch buyers), in ${LANG_NAME[g.locale]}.
- checklist: 8 to 14 concrete steps or documents a buyer can tick off, in the order they happen, each max 90 characters, taken from the guide.
- costs: 6 to 12 cost items a buyer of this guide's subject pays (one-off and yearly), each with a short note (max 110 characters) on what it is or how it is calculated. Use ONLY percentages or amounts that are in the guide itself; otherwise no number. The reader fills in the amounts.
- checklistTitle and costsTitle: short titles that name the subject (e.g. "Je aankoop in Dubai in 12 stappen").
If the guide is not about buying (e.g. renting out), make the checklist and costs about its subject. No promises of returns; no other companies.`,
      messages: [
        { role: "user", content: `GUIDE: ${g.title}\n\n${plain(g.html).slice(0, 12000)}` },
      ],
    })
    .finalMessage();
  if (msg.stop_reason === "refusal" || msg.stop_reason === "max_tokens")
    throw new Error(msg.stop_reason);
  return JSON.parse(
    msg.content
      .filter((b) => b.type === "text")
      .map((b) => b.text)
      .join(""),
  );
}

const esc = (s) =>
  String(s)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");

export function html(g, x) {
  const w = W[g.locale] ?? W.en;
  const logo = readFileSync(join(here, "../../public/assets/logo-positive.svg"), "utf8");
  // Give every h2 an anchor for the contents page.
  let n = 0;
  const heads = [];
  const body = g.html.replace(/<h2>([\s\S]*?)<\/h2>/g, (_, t) => {
    n += 1;
    heads.push(plain(t));
    return `<h2 id="s${n}">${t}</h2>`;
  });
  const date = new Date().toLocaleDateString(MONTHS[g.locale] ?? "en-GB", {
    month: "long",
    year: "numeric",
  });
  return `<!doctype html><html lang="${g.locale}"><head><meta charset="utf-8">
<link href="https://fonts.googleapis.com/css2?family=Open+Sans:wght@300;400;600;700&display=swap" rel="stylesheet">
<style>
@page { size: A4; margin: 22mm 20mm 24mm; }
@page :first { margin: 0; }
* { box-sizing: border-box; }
body { font-family: "Open Sans", Arial, sans-serif; color: #111214; font-size: 10.5pt; line-height: 1.6; margin: 0; }
.cover { height: 297mm; width: 210mm; position: relative; page-break-after: always; background: #0e0f11; color: #fff; overflow: hidden; }
.cover img.photo { position: absolute; inset: 0; width: 100%; height: 62%; object-fit: cover; opacity: .9; }
.cover .band { position: absolute; left: 0; right: 0; top: 62%; height: 4px; background: #b6a46e; }
.cover .text { position: absolute; left: 20mm; right: 20mm; bottom: 24mm; }
.cover .kicker { color: #cbbb88; font-size: 9pt; letter-spacing: .18em; text-transform: uppercase; font-weight: 700; }
.cover h1 { font-weight: 300; font-size: 30pt; line-height: 1.12; letter-spacing: -.02em; margin: 6mm 0 5mm; }
.cover p { color: rgba(255,255,255,.8); font-size: 11pt; max-width: 150mm; margin: 0; }
.cover .logo { position: absolute; left: 20mm; top: 16mm; width: 62mm; background: #fff; padding: 4mm 5mm; }
.cover .logo svg { width: 100%; height: auto; display: block; }
.cover .date { margin-top: 8mm; font-size: 9pt; color: rgba(255,255,255,.6); }
h2 { font-weight: 400; font-size: 17pt; letter-spacing: -.01em; line-height: 1.25; margin: 9mm 0 3mm; page-break-after: avoid; }
h3 { font-size: 12pt; margin: 6mm 0 2mm; page-break-after: avoid; }
p, li { orphans: 3; widows: 3; }
ul { padding-left: 5mm; }
a { color: #73643a; }
.toc { page-break-after: always; }
.toc ol { list-style: none; padding: 0; margin: 6mm 0 0; counter-reset: s; }
.toc li { counter-increment: s; display: flex; gap: 4mm; padding: 2.6mm 0; border-bottom: 1px solid #dcd9d1; }
.toc li::before { content: counter(s, decimal-leading-zero); color: #b6a46e; font-weight: 700; width: 9mm; }
.label { color: #73643a; font-size: 8.5pt; letter-spacing: .16em; text-transform: uppercase; font-weight: 700; }
.faq { page-break-before: always; }
.faq dt { font-weight: 600; margin-top: 5mm; }
.faq dd { margin: 1mm 0 0; color: #4b4e53; }
.extra { page-break-before: always; }
.extra .intro { color: #4b4e53; }
.check { list-style: none; padding: 0; }
.check li { display: flex; gap: 4mm; padding: 3mm 0; border-bottom: 1px solid #dcd9d1; page-break-inside: avoid; }
.check li::before { content: ""; flex: 0 0 4.5mm; height: 4.5mm; border: 1.5px solid #b6a46e; margin-top: .6mm; }
table { width: 100%; border-collapse: collapse; margin-top: 4mm; }
th { text-align: left; font-size: 8.5pt; letter-spacing: .12em; text-transform: uppercase; color: #73643a; border-bottom: 2px solid #b6a46e; padding: 2mm; }
td { border-bottom: 1px solid #dcd9d1; padding: 3mm 2mm; vertical-align: top; }
td.amount { width: 32mm; border-bottom: 1px dotted #6a6d72; }
td.note { color: #4b4e53; font-size: 9.5pt; }
tr.total td { font-weight: 700; border-bottom: 2px solid #111214; }
.contact { page-break-before: always; background: #0e0f11; color: #fff; padding: 14mm; margin-top: 10mm; }
.contact h2 { color: #fff; margin-top: 0; }
.contact p { color: rgba(255,255,255,.8); }
.contact .big { font-size: 16pt; color: #cbbb88; margin: 2mm 0; }
</style></head><body>
<section class="cover">
  ${g.cover ? `<img class="photo" src="${esc(g.cover)}" alt="">` : ""}
  <div class="logo">${logo}</div>
  <div class="band"></div>
  <div class="text">
    <div class="kicker">${esc(w.free)} · Gold Estates</div>
    <h1>${esc(g.title)}</h1>
    <p>${esc(g.excerpt)}</p>
    <div class="date">${esc(w.stand)}: ${esc(date)}</div>
  </div>
</section>
<section class="toc">
  <div class="label">${esc(w.contents)}</div>
  <ol>
    ${heads.map((h, i) => `<li><a href="#s${i + 1}" style="color:inherit;text-decoration:none">${esc(h)}</a></li>`).join("")}
    ${g.faq.length ? `<li>${esc(w.faq)}</li>` : ""}
    <li>${esc(x.checklistTitle)}</li>
    <li>${esc(x.costsTitle)}</li>
  </ol>
</section>
<main>${body}</main>
${
  g.faq.length
    ? `<section class="faq"><div class="label">${esc(w.faq)}</div><dl>${g.faq
        .map((f) => `<dt>${esc(plain(f.q))}</dt><dd>${f.a}</dd>`)
        .join("")}</dl></section>`
    : ""
}
<section class="extra">
  <div class="label">${esc(w.check)}</div>
  <h2>${esc(x.checklistTitle)}</h2>
  <p class="intro">${esc(w.checkIntro)}</p>
  <ul class="check">${x.checklist.map((c) => `<li>${esc(c)}</li>`).join("")}</ul>
</section>
<section class="extra">
  <div class="label">${esc(w.costs)}</div>
  <h2>${esc(x.costsTitle)}</h2>
  <p class="intro">${esc(w.costsIntro)}</p>
  <table><thead><tr><th>${esc(w.item)}</th><th>${esc(w.note)}</th><th>${esc(w.amount)}</th></tr></thead><tbody>
  ${x.costs.map((c) => `<tr><td>${esc(c.label)}</td><td class="note">${esc(c.note)}</td><td class="amount"></td></tr>`).join("")}
  <tr class="total"><td>${esc(w.total)}</td><td></td><td class="amount"></td></tr>
  </tbody></table>
</section>
<section class="contact">
  <h2>${esc(w.help)}</h2>
  <p>${esc(w.helpText)}</p>
  <p class="big">+32 460 25 68 49</p>
  <p class="big">info@gold-estates.com</p>
  <p>${esc(w.site)}: <a href="https://gold-estates.com${PATH[g.locale] ?? "/guides"}" style="color:#cbbb88">gold-estates.com${PATH[g.locale] ?? "/guides"}</a></p>
</section>
</body></html>`;
}

/** Renders one PDF (A4, page numbers in the footer). */
export async function render(browser, g, x) {
  const page = await browser.newPage();
  await page.setContent(html(g, x), { waitUntil: "networkidle", timeout: 60_000 });
  const pdf = await page.pdf({
    format: "A4",
    printBackground: true,
    displayHeaderFooter: true,
    headerTemplate: "<span></span>",
    footerTemplate: `<div style="font-family:Arial;font-size:7.5pt;color:#6a6d72;width:100%;padding:0 20mm;display:flex;justify-content:space-between"><span>Gold Estates · gold-estates.com</span><span class="pageNumber"></span></div>`,
    margin: { top: "22mm", bottom: "24mm", left: "20mm", right: "20mm" },
  });
  await page.close();
  return pdf;
}

if (process.argv[1]?.endsWith("guide-pdf.mjs")) await main();

async function main() {
  if (!SITE_URL || TOKEN.length < 24) throw new Error("SITE_URL and IMPORT_TOKEN are required.");
  const { chromium } = await import("playwright");
  const todo = await api({ action: "guide_pdf_todo", force: process.env.FORCE === "1" });
  console.log(`${todo.length} PDF(s) to make.`);
  const browser = await chromium.launch();
  let failed = 0;
  for (const g of todo) {
    try {
      const x = await extras(g);
      const pdf = await render(browser, g, x);
      const pages = (pdf.toString("latin1").match(/\/Type\s*\/Page[^s]/g) ?? []).length || 1;
      const up = await api({ action: "guide_pdf_upload", post_id: g.id, locale: g.locale });
      const put = await fetch(up.url, {
        method: "PUT",
        headers: { "Content-Type": "application/pdf", "x-upsert": "true" },
        body: pdf,
      });
      if (!put.ok) throw new Error(`upload ${put.status}: ${(await put.text()).slice(0, 200)}`);
      await api({
        action: "guide_pdf_done",
        post_id: g.id,
        locale: g.locale,
        bytes: pdf.length,
        pages,
      });
      console.log(
        `#${g.id} ${g.locale}: ${pages} pages, ${Math.round(pdf.length / 1024)} KB — ${g.title}`,
      );
    } catch (err) {
      failed += 1;
      console.error(`#${g.id} ${g.locale}: not made (${err.message})`);
    }
  }
  await browser.close();
  if (failed) process.exitCode = 1;
}
