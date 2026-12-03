#!/usr/bin/env node
/**
 * Guide PDFs (db/pms/071): every published guide, in every language it has, as a designed PDF
 * for the download library. Light, editorial layout in the site's own style:
 *  - cover: full-width photo, white band with the logo, title, summary and date;
 *  - contents, then the guide with its sections, key-point boxes and photos of homes we sell;
 *  - extras only in the PDF, written by Claude from the guide: a worked cost example (Claude
 *    gives the rates found in the guide, this script does the arithmetic), a step checklist
 *    with date fields, a cost overview to fill in and a "your situation" page;
 *  - questions and answers, and how to reach us.
 * Images are embedded (data URIs) so nothing is missing in the PDF. Stored in the private
 * bucket "guide-pdfs"; visitors get a link after the download form. Only guides whose text
 * changed are made again. GitHub Action "Guide PDFs".
 * Env: SITE_URL, IMPORT_TOKEN, ANTHROPIC_API_KEY (opt. ANTHROPIC_WORKSPACE_ID),
 *      SUPABASE_URL + SUPABASE_PUBLISHABLE_KEY (photos of homes), FORCE=1 to make all again.
 */
import { readFileSync, existsSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import Anthropic from "@anthropic-ai/sdk";
import { trackUsage } from "./usage.mjs";

const here = dirname(fileURLToPath(import.meta.url));
const SITE_URL = (process.env.SITE_URL ?? "").replace(/\/$/, "");
const TOKEN = process.env.IMPORT_TOKEN ?? "";
// Copy and translation: Sonnet (half the price of Opus); research and long writing stay on Opus.
const MODEL = "claude-sonnet-5-5";
const SITE = "https://gold-estates.com";

const anthropic = trackUsage(
  new Anthropic({
    maxRetries: 6,
    ...(process.env.ANTHROPIC_WORKSPACE_ID
      ? { defaultHeaders: { "anthropic-workspace-id": process.env.ANTHROPIC_WORKSPACE_ID } }
      : {}),
  }),
  "guide-pdf",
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

// ── words around the guide, per language ──────────────────────────────────────────────────

const W = {
  nl: {
    beds: "slpk",
    free: "Gratis gids",
    contents: "In deze gids",
    faq: "Veelgestelde vragen",
    example: "Rekenvoorbeeld",
    exampleIntro: "Zo loopt het op voor een woning van",
    exampleNote:
      "Een voorbeeld op basis van de tarieven in deze gids. Je eigen bedragen hangen af van je aankoop; je adviseur rekent ze graag voor je uit.",
    price: "Aankoopprijs",
    oneOff: "Bijkomende kosten",
    totalCost: "Totaal met kosten",
    check: "Stap voor stap",
    checkIntro: "Vink af wat klaar is en noteer de datum.",
    date: "Datum",
    costs: "Jouw kostenoverzicht",
    costsIntro: "Vul in wat het voor jouw aankoop wordt.",
    item: "Post",
    note: "Toelichting",
    amount: "Bedrag",
    total: "Totaal",
    me: "Jouw situatie",
    meIntro: "Vul dit in voor je eerste gesprek: zo kan je adviseur meteen gericht zoeken.",
    meFields: [
      "Budget",
      "Regio of wijk",
      "Soort woning",
      "Slaapkamers",
      "Wanneer kopen?",
      "Zelf gebruiken of verhuren?",
      "Financiering nodig?",
      "Wat is voor jou het belangrijkst?",
    ],
    notes: "Notities",
    homes: "Uit ons aanbod",
    homesIntro: "Een greep uit de woningen die we nu aanbieden.",
    from: "Vanaf",
    help: "Vragen over jouw aankoop?",
    helpText:
      "Onze adviseurs kennen Spanje en Dubai en begeleiden je persoonlijk, van de eerste vraag tot de sleutels. Vrijblijvend.",
    stand: "Stand",
    more: "Meer gidsen",
    call: "Bel ons",
    mail: "Mail",
  },
  en: {
    beds: "bed",
    free: "Free guide",
    contents: "In this guide",
    faq: "Frequently asked questions",
    example: "Worked example",
    exampleIntro: "This is how it adds up for a home of",
    exampleNote:
      "An example based on the rates in this guide. Your own amounts depend on your purchase; your adviser will gladly work them out for you.",
    price: "Purchase price",
    oneOff: "Additional costs",
    totalCost: "Total including costs",
    check: "Step by step",
    checkIntro: "Tick off what is done and note the date.",
    date: "Date",
    costs: "Your cost overview",
    costsIntro: "Fill in what applies to your purchase.",
    item: "Item",
    note: "Explanation",
    amount: "Amount",
    total: "Total",
    me: "Your situation",
    meIntro: "Fill this in before your first call, so your adviser can search with focus.",
    meFields: [
      "Budget",
      "Region or area",
      "Type of home",
      "Bedrooms",
      "When to buy?",
      "Own use or rental?",
      "Financing needed?",
      "What matters most to you?",
    ],
    notes: "Notes",
    homes: "From our listings",
    homesIntro: "A few of the homes we offer right now.",
    from: "From",
    help: "Questions about your purchase?",
    helpText:
      "Our advisers know Spain and Dubai and guide you personally, from the first question to the keys. Without obligation.",
    stand: "Status",
    more: "More guides",
    call: "Call us",
    mail: "Email",
  },
  fr: {
    beds: "ch.",
    free: "Guide gratuit",
    contents: "Dans ce guide",
    faq: "Questions fréquentes",
    example: "Exemple chiffré",
    exampleIntro: "Voici le calcul pour un bien de",
    exampleNote:
      "Un exemple basé sur les taux de ce guide. Vos montants dépendent de votre achat ; votre conseiller les calcule volontiers pour vous.",
    price: "Prix d’achat",
    oneOff: "Frais supplémentaires",
    totalCost: "Total frais compris",
    check: "Étape par étape",
    checkIntro: "Cochez ce qui est fait et notez la date.",
    date: "Date",
    costs: "Votre aperçu des coûts",
    costsIntro: "Complétez selon votre achat.",
    item: "Poste",
    note: "Explication",
    amount: "Montant",
    total: "Total",
    me: "Votre situation",
    meIntro:
      "Complétez avant votre premier entretien : votre conseiller pourra chercher de façon ciblée.",
    meFields: [
      "Budget",
      "Région ou quartier",
      "Type de bien",
      "Chambres",
      "Quand acheter ?",
      "Usage propre ou location ?",
      "Financement nécessaire ?",
      "Le plus important pour vous ?",
    ],
    notes: "Notes",
    homes: "Dans notre offre",
    homesIntro: "Quelques biens que nous proposons en ce moment.",
    from: "À partir de",
    help: "Des questions sur votre achat ?",
    helpText:
      "Nos conseillers connaissent l’Espagne et Dubaï et vous accompagnent personnellement, de la première question à la remise des clés. Sans engagement.",
    stand: "Situation",
    more: "Plus de guides",
    call: "Appelez-nous",
    mail: "E-mail",
  },
  es: {
    beds: "dorm.",
    free: "Guía gratuita",
    contents: "En esta guía",
    faq: "Preguntas frecuentes",
    example: "Ejemplo de cálculo",
    exampleIntro: "Así suma para una vivienda de",
    exampleNote:
      "Un ejemplo con los tipos de esta guía. Tus importes dependen de tu compra; tu asesor los calcula contigo.",
    price: "Precio de compra",
    oneOff: "Gastos adicionales",
    totalCost: "Total con gastos",
    check: "Paso a paso",
    checkIntro: "Marca lo que está hecho y anota la fecha.",
    date: "Fecha",
    costs: "Tu resumen de costes",
    costsIntro: "Rellena lo que corresponde a tu compra.",
    item: "Concepto",
    note: "Explicación",
    amount: "Importe",
    total: "Total",
    me: "Tu situación",
    meIntro: "Rellénalo antes de tu primera llamada: así tu asesor busca de forma concreta.",
    meFields: [
      "Presupuesto",
      "Región o zona",
      "Tipo de vivienda",
      "Dormitorios",
      "¿Cuándo comprar?",
      "¿Uso propio o alquiler?",
      "¿Necesitas financiación?",
      "¿Qué es lo más importante?",
    ],
    notes: "Notas",
    homes: "De nuestra oferta",
    homesIntro: "Algunas de las viviendas que ofrecemos ahora.",
    from: "Desde",
    help: "¿Preguntas sobre tu compra?",
    helpText:
      "Nuestros asesores conocen España y Dubái y te acompañan personalmente, desde la primera pregunta hasta las llaves. Sin compromiso.",
    stand: "Situación",
    more: "Más guías",
    call: "Llámanos",
    mail: "Correo",
  },
  de: {
    beds: "Zi.",
    free: "Kostenloser Ratgeber",
    contents: "In diesem Ratgeber",
    faq: "Häufige Fragen",
    example: "Rechenbeispiel",
    exampleIntro: "So rechnet es sich für eine Immobilie von",
    exampleNote:
      "Ein Beispiel mit den Sätzen aus diesem Ratgeber. Ihre Beträge hängen von Ihrem Kauf ab; Ihr Berater rechnet sie gern für Sie aus.",
    price: "Kaufpreis",
    oneOff: "Nebenkosten",
    totalCost: "Gesamt inklusive Kosten",
    check: "Schritt für Schritt",
    checkIntro: "Haken Sie ab, was erledigt ist, und notieren Sie das Datum.",
    date: "Datum",
    costs: "Ihre Kostenübersicht",
    costsIntro: "Tragen Sie ein, was für Ihren Kauf gilt.",
    item: "Posten",
    note: "Erläuterung",
    amount: "Betrag",
    total: "Summe",
    me: "Ihre Situation",
    meIntro: "Füllen Sie das vor dem ersten Gespräch aus: so kann Ihr Berater gezielt suchen.",
    meFields: [
      "Budget",
      "Region oder Viertel",
      "Art der Immobilie",
      "Schlafzimmer",
      "Wann kaufen?",
      "Eigennutzung oder Vermietung?",
      "Finanzierung nötig?",
      "Was ist Ihnen am wichtigsten?",
    ],
    notes: "Notizen",
    homes: "Aus unserem Angebot",
    homesIntro: "Eine Auswahl der Immobilien, die wir gerade anbieten.",
    from: "Ab",
    help: "Fragen zu Ihrem Kauf?",
    helpText:
      "Unsere Berater kennen Spanien und Dubai und begleiten Sie persönlich, von der ersten Frage bis zur Schlüsselübergabe. Unverbindlich.",
    stand: "Stand",
    more: "Weitere Ratgeber",
    call: "Rufen Sie uns an",
    mail: "E-Mail",
  },
  pl: {
    beds: "syp.",
    free: "Bezpłatny poradnik",
    contents: "W tym poradniku",
    faq: "Najczęstsze pytania",
    example: "Przykład wyliczenia",
    exampleIntro: "Tak to wygląda dla nieruchomości za",
    exampleNote:
      "Przykład na podstawie stawek z tego poradnika. Twoje kwoty zależą od zakupu; doradca chętnie je z Tobą wyliczy.",
    price: "Cena zakupu",
    oneOff: "Koszty dodatkowe",
    totalCost: "Razem z kosztami",
    check: "Krok po kroku",
    checkIntro: "Zaznacz, co gotowe, i wpisz datę.",
    date: "Data",
    costs: "Twoje zestawienie kosztów",
    costsIntro: "Uzupełnij dla swojego zakupu.",
    item: "Pozycja",
    note: "Wyjaśnienie",
    amount: "Kwota",
    total: "Razem",
    me: "Twoja sytuacja",
    meIntro: "Uzupełnij przed pierwszą rozmową: doradca od razu poszuka trafnie.",
    meFields: [
      "Budżet",
      "Region lub dzielnica",
      "Rodzaj nieruchomości",
      "Sypialnie",
      "Kiedy kupić?",
      "Na własny użytek czy wynajem?",
      "Potrzebne finansowanie?",
      "Co jest dla Ciebie najważniejsze?",
    ],
    notes: "Notatki",
    homes: "Z naszej oferty",
    homesIntro: "Kilka nieruchomości, które teraz oferujemy.",
    from: "Od",
    help: "Pytania o Twój zakup?",
    helpText:
      "Nasi doradcy znają Hiszpanię i Dubaj i prowadzą Cię osobiście, od pierwszego pytania do kluczy. Bez zobowiązań.",
    stand: "Stan",
    more: "Więcej poradników",
    call: "Zadzwoń do nas",
    mail: "E-mail",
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
const PREFIX = { nl: "/nl", "nl-be": "/nl-be", en: "", fr: "/fr", es: "/es", de: "/de", pl: "/pl" };
const GUIDES = {
  nl: "gidsen",
  "nl-be": "gidsen",
  en: "guides",
  fr: "guides",
  es: "guias",
  de: "ratgeber",
  pl: "poradniki",
};
const LISTINGS = {
  nl: "aanbod",
  "nl-be": "aanbod",
  en: "properties",
  fr: "biens",
  es: "propiedades",
  de: "immobilien",
  pl: "nieruchomosci",
};
const INTL = {
  nl: "nl-NL",
  "nl-be": "nl-BE",
  en: "en-GB",
  fr: "fr-FR",
  es: "es-ES",
  de: "de-DE",
  pl: "pl-PL",
};

// ── extras written by Claude (only in the PDF) ────────────────────────────────────────────

const extrasSchema = {
  type: "object",
  properties: {
    checklistTitle: { type: "string" },
    checklist: {
      type: "array",
      items: {
        type: "object",
        properties: { step: { type: "string" }, detail: { type: "string" } },
        required: ["step", "detail"],
        additionalProperties: false,
      },
    },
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
    example: {
      type: "object",
      properties: {
        use: { type: "boolean" },
        title: { type: "string" },
        price: { type: "number" },
        currency: { type: "string", enum: ["EUR", "AED"] },
        rows: {
          type: "array",
          items: {
            type: "object",
            properties: {
              label: { type: "string" },
              kind: { type: "string", enum: ["percent", "fixed"] },
              value: { type: "number" },
              basis: { type: "string" },
            },
            required: ["label", "kind", "value", "basis"],
            additionalProperties: false,
          },
        },
      },
      required: ["use", "title", "price", "currency", "rows"],
      additionalProperties: false,
    },
    keyPoints: { type: "array", items: { type: "string" } },
  },
  required: ["checklistTitle", "checklist", "costsTitle", "costs", "example", "keyPoints"],
  additionalProperties: false,
};

const plain = (html) =>
  String(html)
    .replace(/<[^>]+>/g, " ")
    .replace(/&nbsp;/g, " ")
    .replace(/\s+/g, " ")
    .trim();

async function extras(g) {
  const msg = await anthropic.messages
    .stream({
      model: MODEL,
      max_tokens: 8000,
      output_config: { effort: "medium", format: { type: "json_schema", schema: extrasSchema } },
      system: `You make practical extras for the PDF of a guide by Gold Estates (homes in Spain and Dubai for Belgian and Dutch buyers), written in ${LANG_NAME[g.locale]}.
- keyPoints: the 4 to 6 most useful facts of the guide in one sentence each (max 120 characters), for a summary box on the first page.
- checklist: 8 to 12 steps in the order they happen. step: short action (max 60 characters); detail: one line on what to check or prepare (max 110 characters).
- costs: 6 to 12 cost items for the reader's own overview, each with a short note (max 100 characters). No amounts.
- example: a worked cost example for a realistic purchase price (use EUR for Spain, AED for Dubai). rows = only costs whose percentage or fixed amount is stated IN THE GUIDE: kind "percent" with value as the percentage (e.g. 4 for 4%), or "fixed" with the amount; basis = where it comes from in one short phrase. Do NOT invent rates. If the guide states no rates, set use=false and rows=[].
- checklistTitle and costsTitle: short titles naming the subject (e.g. "Je aankoop in Dubai in 10 stappen").
No promises of returns; no other companies or agencies.`,
      messages: [
        { role: "user", content: `GUIDE: ${g.title}\n\n${plain(g.html).slice(0, 14000)}` },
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

// ── photos (embedded) and homes from our listings ─────────────────────────────────────────

export async function dataUri(url) {
  if (!url) return null;
  try {
    const res = await fetch(url, { signal: AbortSignal.timeout(20_000) });
    if (!res.ok) return null;
    const type = res.headers.get("content-type") ?? "image/jpeg";
    if (!type.startsWith("image/")) return null;
    const buf = Buffer.from(await res.arrayBuffer());
    return `data:${type};base64,${buf.toString("base64")}`;
  } catch {
    return null;
  }
}

/** Three featured homes with a photo, from the country the guide is about. */
export async function homesFor(country, locale) {
  const url = process.env.SUPABASE_URL;
  const key = process.env.SUPABASE_PUBLISHABLE_KEY;
  if (!url || !key) return [];
  try {
    const res = await fetch(`${url}/rest/v1/rpc/search_properties`, {
      method: "POST",
      headers: { apikey: key, Authorization: `Bearer ${key}`, "Content-Type": "application/json" },
      body: JSON.stringify({
        _locale: locale === "nl-be" ? "nl" : locale,
        _country: country,
        _featured_only: true,
        _limit: 30,
      }),
    });
    let rows = (await res.json()).filter((r) => r.image_path || r.image_url);
    if (rows.length < 15) {
      // Not enough featured homes with a photo: the newest others fill up.
      const more = await fetch(`${url}/rest/v1/rpc/search_properties`, {
        method: "POST",
        headers: {
          apikey: key,
          Authorization: `Bearer ${key}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          _locale: locale === "nl-be" ? "nl" : locale,
          _country: country,
          _limit: 40,
        }),
      });
      const extra = (await more.json()).filter(
        (r) => (r.image_path || r.image_url) && !rows.some((x) => x.id === r.id),
      );
      rows = [...rows, ...extra];
    }
    const pick = rows
      .slice(0, 30)
      .sort(() => Math.random() - 0.5)
      .slice(0, 15);
    return Promise.all(
      pick.map(async (r) => ({
        title: r.title,
        town: r.area ? `${r.area}, ${r.town}` : r.town,
        price: r.price,
        beds: r.bedrooms,
        m2: r.built_m2,
        url: `${SITE}${PREFIX[locale] ?? ""}/${LISTINGS[locale] ?? "properties"}?q=${encodeURIComponent(r.reference)}`,
        img: await dataUri(
          r.image_path
            ? `${url}/storage/v1/object/public/property-images/${r.image_path}`
            : r.image_url,
        ),
      })),
    );
  } catch {
    return [];
  }
}

// ── the document ──────────────────────────────────────────────────────────────────────────

const esc = (s) =>
  String(s ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");

const ICON_CHECK = `<svg viewBox="0 0 16 16" width="11" height="11" aria-hidden="true"><path d="M3 8.5l3 3 7-7" fill="none" stroke="#73643a" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/></svg>`;

/** The guide text with the sections marked: a photo after the 2nd section when there is one. */
/**
 * The guide text with its sections marked, and a photo of one of our homes (name and place
 * below it) in every second section from the third on. The photo sits beside the text of the
 * section (the text flows around it, alternately right and left), right after its first
 * paragraph: it always fits on the page and never leaves an empty gap.
 */
function bodyHtml(html, heads, photos, caption) {
  let n = 0;
  let k = 0;
  let last = 0;
  const marked = html.replace(/<h2>([\s\S]*?)<\/h2>/g, (_, t) => {
    n += 1;
    heads.push(plain(t));
    return `<h2 id="s${n}">${t}</h2>`;
  });
  if (!photos.length) return marked;
  // Split into sections; a photo only in a section long enough to flow around it, right under
  // its heading, every photo once, alternately right and left.
  const parts = marked.split(/(?=<h2 id="s\d+">)/);
  return parts
    .map((part) => {
      const m = part.match(/^<h2 id="s(\d+)">[\s\S]*?<\/h2>/);
      if (!m || k >= photos.length) return part;
      const i = Number(m[1]);
      if (i < 3 || plain(part).length < 700) return part;
      if (k > 0 && i - last < 2) return part;
      const ph = photos[k];
      k += 1;
      last = i;
      const side = k % 2 === 1 ? "right" : "left";
      return `${m[0]}<figure class="inline-photo ${side}"><img src="${ph.img}" alt=""><figcaption>${esc(caption)}: ${esc(ph.title)} · ${esc(ph.town)}</figcaption></figure>${part.slice(m[0].length)}`;
    })
    .join("");
}

export function html(g, x, media) {
  const w = W[g.locale] ?? W.en;
  const intl = INTL[g.locale] ?? "en-GB";
  const logo = readFileSync(join(here, "../../public/assets/logo-positive.svg"), "utf8");
  const heads = [];
  // Homes 1-3 on the "from our listings" page; the others (or, with few, all) as photos in the text.
  // A page with 9 homes (3 × 3); the others for the photos in the text.
  const shown = media.homes.slice(0, 9);
  const pool = (media.homes.length > 9 ? media.homes.slice(9) : media.homes).filter((h) => h.img);
  const body = bodyHtml(g.html, heads, pool, w.homes);
  const date = new Date().toLocaleDateString(intl, { month: "long", year: "numeric" });
  const money = (v, cur) =>
    new Intl.NumberFormat(intl, {
      style: "currency",
      currency: cur,
      maximumFractionDigits: 0,
    }).format(v);
  const ex = x.example?.use && x.example.rows?.length ? x.example : null;
  const exRows = ex
    ? ex.rows.map((r) => ({
        ...r,
        amount: r.kind === "percent" ? (ex.price * r.value) / 100 : r.value,
      }))
    : [];
  const exExtra = exRows.reduce((s, r) => s + r.amount, 0);
  const guidesUrl = `${SITE}${PREFIX[g.locale] ?? ""}/${GUIDES[g.locale] ?? "guides"}`;
  const short = (u) => u.replace(/^https:\/\//, "");

  return `<!doctype html><html lang="${g.locale}"><head><meta charset="utf-8">
<link href="https://fonts.googleapis.com/css2?family=Open+Sans:wght@300;400;600;700&display=swap" rel="stylesheet">
<style>
@page { size: A4; margin: 20mm 18mm 22mm; }
@page :first { margin: 0; }
:root { --gold:#b6a46e; --gold-ink:#73643a; --gold-hi:#cbbb88; --ink:#111214; --ink-2:#4b4e53; --ink-3:#6a6d72; --paper:#f6f5f2; --line:#dcd9d1; }
* { box-sizing: border-box; }
html { -webkit-print-color-adjust: exact; print-color-adjust: exact; }
body { font-family: "Open Sans", Arial, sans-serif; color: var(--ink-2); font-size: 10.2pt; line-height: 1.62; margin: 0; font-variant-numeric: lining-nums; }
strong { color: var(--ink); font-weight: 600; }
a { color: var(--gold-ink); text-decoration-thickness: .5pt; text-underline-offset: 2pt; }
h1, h2, h3 { color: var(--ink); text-wrap: balance; }

/* Cover: photo above, white band with the logo and the title below. */
.cover { height: 297mm; width: 210mm; position: relative; page-break-after: always; background: #fff; }
.cover-photo { position: absolute; inset: 0 0 auto 0; height: 168mm; background: var(--paper) center/cover no-repeat; }
.cover-rule { position: absolute; left: 0; right: 0; top: 168mm; height: 2.2mm; background: var(--gold); }
.cover-body { position: absolute; left: 20mm; right: 20mm; top: 182mm; bottom: 18mm; display: flex; flex-direction: column; }
.cover-logo { width: 58mm; }
.cover-logo svg { width: 100%; height: auto; display: block; }
.cover h1 { font-weight: 300; font-size: 31pt; line-height: 1.08; letter-spacing: -.025em; margin: 9mm 0 4mm; }
.cover p { font-size: 11.5pt; line-height: 1.55; color: var(--ink-2); max-width: 150mm; margin: 0; }
.cover-meta { margin-top: auto; display: flex; justify-content: space-between; align-items: baseline; border-top: .4pt solid var(--line); padding-top: 4mm; font-size: 8.5pt; color: var(--ink-3); }
.cover-meta b { color: var(--gold-ink); font-weight: 700; letter-spacing: .14em; text-transform: uppercase; font-size: 8pt; }

/* Opening spread: contents and the key points. */
.opening { page-break-after: always; display: grid; grid-template-columns: 1fr 1fr; gap: 12mm; }
.opening h2 { font-size: 18pt; font-weight: 300; margin: 0 0 5mm; letter-spacing: -.015em; }
.toc { list-style: none; padding: 0; margin: 0; }
.toc li { display: flex; gap: 3mm; padding: 2.4mm 0; border-bottom: .4pt solid var(--line); color: var(--ink); font-size: 9.6pt; line-height: 1.35; }
.toc li a { color: inherit; text-decoration: none; }
.keys { background: var(--paper); padding: 8mm 8mm 6mm; align-self: start; }
.keys ul { list-style: none; padding: 0; margin: 0; }
.keys li { display: grid; grid-template-columns: 5mm 1fr; gap: 2mm; padding: 2mm 0; color: var(--ink); font-size: 9.8pt; line-height: 1.45; }
.keys li svg { margin-top: 1.4mm; }
.band { grid-column: 1 / -1; break-inside: avoid; height: 92mm; background: var(--paper) center/cover no-repeat; margin-top: 4mm; }
.end-band { height: 78mm; background: var(--paper) center/cover no-repeat; margin-top: 10mm; }

/* The guide. */
main h2 { font-weight: 300; font-size: 19pt; line-height: 1.18; letter-spacing: -.018em; margin: 11mm 0 4mm; padding-top: 4mm; border-top: .6pt solid var(--gold); page-break-after: avoid; break-after: avoid; }
main h2:first-child { margin-top: 0; }
main h3 { font-size: 11.5pt; font-weight: 600; margin: 6mm 0 1.5mm; page-break-after: avoid; break-after: avoid; }
main p { margin: 0 0 3.2mm; max-width: 158mm; }
main > p:first-child { font-size: 12pt; line-height: 1.55; color: var(--ink); }
main ul, main ol { margin: 0 0 4mm; padding: 4mm 6mm 4mm 10mm; background: var(--paper); -webkit-box-decoration-break: clone; box-decoration-break: clone; }
main li { margin: 1.2mm 0; overflow-wrap: anywhere; }
main li::marker { color: var(--gold); }
p, li { orphans: 3; widows: 3; }
.inline-photo { width: 44%; margin: 1mm 0 4mm; break-inside: avoid; }
.inline-photo.right { float: right; margin-left: 6mm; }
.inline-photo.left { float: left; margin-right: 6mm; }
.inline-photo img { width: 100%; height: 52mm; object-fit: cover; display: block; }
.inline-photo figcaption { margin-top: 1.5mm; font-size: 7.5pt; line-height: 1.35; color: var(--ink-3); }
main h2 { clear: both; }
.other-stats { margin: 4mm 0 6mm; }
.other-stats div { border-top: .8pt solid var(--gold); padding: 4mm 0; }
.other-stats b { display: block; font-weight: 300; font-size: 26pt; color: var(--gold-ink); line-height: 1.1; }
.other-stats span { display: block; color: var(--ink); }
.other-stats small { color: var(--ink-3); font-size: 8pt; }
main table { width: 100%; border-collapse: collapse; margin: 3mm 0 4mm; font-size: 9pt; font-variant-numeric: tabular-nums; page-break-inside: avoid; break-inside: avoid; }
main th { text-align: left; font-weight: 600; padding: 2.2mm 2.5mm; border-bottom: 1pt solid var(--gold); font-size: 8.4pt; }
main td { padding: 2mm 2.5mm; border-bottom: .4pt solid var(--line); vertical-align: top; }
main tr:nth-child(even) td { background: var(--paper); }
main p em { color: var(--ink-3); font-size: 8.6pt; }
main ul, main ol { overflow: hidden; }

/* Pages that belong to the reader. */
.sheet { page-break-before: always; }
.sheet h2 { font-weight: 300; font-size: 22pt; line-height: 1.12; letter-spacing: -.02em; margin: 0 0 2mm; }
.sheet .intro { margin: 0 0 7mm; color: var(--ink-2); max-width: 150mm; }

.example { border: .6pt solid var(--line); }
.example-head { background: var(--ink); color: #fff; padding: 6mm 7mm; display: flex; justify-content: space-between; align-items: baseline; }
.example-head span { color: rgba(255,255,255,.72); font-size: 9pt; }
.example-head strong { color: #fff; font-size: 20pt; font-weight: 300; letter-spacing: -.01em; }
.example table { width: 100%; border-collapse: collapse; }
.example td { padding: 3.2mm 7mm; border-bottom: .4pt solid var(--line); vertical-align: top; }
.example td.f { color: var(--ink-3); font-size: 8.8pt; }
.example td.n { text-align: right; white-space: nowrap; color: var(--ink); font-variant-numeric: tabular-nums; }
.example tr.sum td { border-bottom: 0; background: var(--paper); font-weight: 600; color: var(--ink); }
.example tr.sum td.n { font-size: 13pt; }
.example-note { margin-top: 3mm; font-size: 8.6pt; color: var(--ink-3); }

.steps { list-style: none; padding: 0; margin: 0; counter-reset: s; }
.steps li { counter-increment: s; display: grid; grid-template-columns: 9mm 5.5mm 1fr 30mm; gap: 3mm; align-items: start; padding: 3.2mm 0; border-bottom: .4pt solid var(--line); break-inside: avoid; }
.steps li::before { content: counter(s); font-size: 15pt; font-weight: 300; color: var(--gold-ink); line-height: 1; }
.steps .box { width: 5.5mm; height: 5.5mm; border: .9pt solid var(--gold); margin-top: .5mm; }
.steps b { display: block; color: var(--ink); font-weight: 600; font-size: 10pt; }
.steps small { color: var(--ink-3); font-size: 8.8pt; line-height: 1.4; }
.steps .date { border-bottom: .6pt dotted var(--ink-3); height: 6mm; font-size: 7.5pt; color: var(--ink-3); text-transform: uppercase; letter-spacing: .1em; }

.costs { width: 100%; border-collapse: collapse; }
.costs th { text-align: left; font-size: 7.8pt; letter-spacing: .12em; text-transform: uppercase; color: var(--gold-ink); border-bottom: .9pt solid var(--gold); padding: 2mm 2mm 2mm 0; }
.costs td { border-bottom: .4pt solid var(--line); padding: 3.4mm 2mm 3.4mm 0; vertical-align: top; color: var(--ink); }
.costs td.note { color: var(--ink-3); font-size: 8.8pt; width: 48%; }
.costs td.field { width: 34mm; }
.costs td.field div { border: .6pt solid var(--line); height: 7.5mm; background: #fff; }
.costs tr.total td { border-bottom: 0; font-weight: 600; padding-top: 4mm; }
.costs tr.total td.field div { border: .9pt solid var(--ink); }

.me { display: grid; grid-template-columns: 1fr 1fr; gap: 6mm 8mm; }
.me label { display: block; font-size: 8pt; letter-spacing: .1em; text-transform: uppercase; color: var(--gold-ink); font-weight: 700; }
.me div.line { border-bottom: .6pt solid var(--ink-3); height: 9mm; }
.notes { margin-top: 10mm; }
.notes div { border-bottom: .4pt solid var(--line); height: 8.5mm; }

.homes { display: grid; grid-template-columns: repeat(3, 1fr); gap: 5mm; }
.home { break-inside: avoid; }
.home img { width: 100%; height: 34mm; object-fit: cover; display: block; background: var(--paper); }
.homes { row-gap: 6mm; }
.cover-person { display: flex; align-items: center; gap: 4mm; margin-top: 6mm; }
.cover-person img { width: 18mm; height: 18mm; border-radius: 50%; object-fit: cover; border: .8pt solid var(--gold); }
.cover-person small { display: block; font-size: 7.6pt; letter-spacing: .12em; text-transform: uppercase; color: var(--gold-ink); font-weight: 700; }
.cover-person b { display: block; font-size: 12pt; font-weight: 600; color: var(--ink); }
.cover-person span { font-size: 9pt; color: var(--ink-3); }
.person-page { display: grid; grid-template-columns: 62mm 1fr; gap: 10mm; align-items: start; }
.person-page img { width: 62mm; height: 62mm; border-radius: 50%; object-fit: cover; border: 1.2pt solid var(--gold); }
.person-page .role { color: var(--gold-ink); font-size: 11pt; margin: 1mm 0 5mm; }
.person-page p { font-size: 10.6pt; }
.person-contact { margin-top: 8mm; padding: 6mm 7mm; background: var(--paper); }
.person-contact dt { font-size: 7.8pt; letter-spacing: .12em; text-transform: uppercase; color: var(--gold-ink); font-weight: 700; margin-top: 3mm; }
.person-contact dd { margin: 0; font-size: 12pt; color: var(--ink); }
.home h3 { font-size: 9.6pt; font-weight: 600; line-height: 1.3; margin: 2.5mm 0 1mm; }
.home p { margin: 0; font-size: 8.6pt; color: var(--ink-3); }
.home .price { color: var(--ink); font-weight: 600; font-size: 9.6pt; margin-top: 1mm; }
.home a { font-size: 8pt; }

.faq dl { margin: 0; }
.faq dt { font-weight: 600; color: var(--ink); margin-top: 5mm; break-after: avoid; }
.faq dd { margin: 1mm 0 0; }

.contact { margin-top: 0; padding: 9mm 10mm; background: var(--paper); display: grid; grid-template-columns: 1.3fr 1fr; gap: 8mm; align-items: center; break-inside: avoid; }
.contact h2 { font-size: 18pt; margin: 0 0 2mm; }
.contact p { margin: 0; }
.contact dl { margin: 0; display: grid; gap: 3mm; }
.contact dt { font-size: 7.8pt; letter-spacing: .12em; text-transform: uppercase; color: var(--gold-ink); font-weight: 700; }
.contact dd { margin: 0; font-size: 13pt; color: var(--ink); }
.contact dd a { color: var(--ink); text-decoration: none; }
</style></head><body>

<section class="cover">
  <div class="cover-photo" style="${media.cover ? `background-image:url('${media.cover}')` : ""}"></div>
  <div class="cover-rule"></div>
  <div class="cover-body">
    <div class="cover-logo">${logo}</div>
    <h1>${esc(g.title)}</h1>
    <p>${esc(g.excerpt)}</p>
    ${
      g.specialist && media.person && /^nl/.test(g.locale)
        ? `<div class="cover-person"><img src="${media.person}" alt=""><div><small>Samengesteld door je specialist</small><b>${esc(g.specialist.name)}</b><span>${esc(g.specialist.role)}</span></div></div>`
        : ""
    }
    <div class="cover-meta"><b>${esc(/^marktbarometer|^market barometer/i.test(g.title) ? "Marktbarometer" : w.free)}</b><span>${esc(w.stand)}: ${esc(date)} · gold-estates.com</span></div>
  </div>
</section>

<section class="opening">
  <div>
    <h2>${esc(w.contents)}</h2>
    <ol class="toc">
      ${heads.map((h, i) => `<li><a href="#s${i + 1}">${esc(h)}</a></li>`).join("")}
      ${ex ? `<li><a href="#example">${esc(w.example)}</a></li>` : ""}
      <li><a href="#steps">${esc(x.checklistTitle)}</a></li>
      <li><a href="#costs">${esc(x.costsTitle)}</a></li>
      <li><a href="#me">${esc(w.me)}</a></li>
      ${g.faq.length ? `<li><a href="#faq">${esc(w.faq)}</a></li>` : ""}
    </ol>
  </div>
  <aside class="keys">
    <ul>${(x.keyPoints ?? []).map((k) => `<li>${ICON_CHECK}<span>${esc(k)}</span></li>`).join("")}</ul>
  </aside>
  ${(shown[1]?.img || media.cover) && heads.length <= 9 ? `<div class="band" style="background-image:url('${shown[1]?.img ?? media.cover}');background-position:center 70%"></div>` : ""}
</section>

${
  g.specialist && media.person && /^nl/.test(g.locale)
    ? `<section class="sheet"><div class="person-page"><img src="${media.person}" alt=""><div><p class="intro" style="margin:0;letter-spacing:.14em;text-transform:uppercase;font-size:8pt;font-weight:700;color:var(--gold-ink)">Je specialist</p><h2>${esc(g.specialist.name)}</h2><p class="role">${esc(g.specialist.role)}</p><p>${esc(g.specialist.text)}</p><p>Heb je een vraag over de cijfers in deze marktbarometer, of over een aankoop? Plan een vrijblijvend gesprek met ${esc(g.specialist.name.split(" ")[0])}.</p><dl class="person-contact"><dt>Bel ons</dt><dd><a href="tel:+32460256849">+32 460 25 68 49</a></dd><dt>Mail</dt><dd><a href="mailto:info@gold-estates.com">info@gold-estates.com</a></dd></dl></div></div></section>`
    : ""
}
<main>${body}</main>

${
  media.map
    ? `<section class="sheet"><h2>Van Dénia tot Estepona, en Tenerife</h2><p class="intro">De regio's in deze marktbarometer.</p><img src="${media.map}" alt="" style="width:100%;border:.6pt solid var(--line)"></section>`
    : ""
}
${
  g.other
    ? `<section class="sheet"><h2>En in ${g.other.market === "ae" ? "Dubai" : "Spanje"}?</h2><p class="intro">De kerncijfers uit de Marktbarometer ${g.other.market === "ae" ? "Dubai" : "Spanje"} (${esc(g.other.edition)}).</p><div class="other-stats">${g.other.key_stats
        .map(
          (s) =>
            `<div><b>${esc(s.value)}</b><span>${esc(s.label)}</span><small>${esc(s.source)}</small></div>`,
        )
        .join(
          "",
        )}</div><p>Download de volledige marktbarometer gratis op <a href="${SITE}/nl/gidsen/${g.other.market === "ae" ? "marktbarometer-dubai" : "marktbarometer-spanje"}">gold-estates.com/nl/gidsen/${g.other.market === "ae" ? "marktbarometer-dubai" : "marktbarometer-spanje"}</a>.</p></section>`
    : ""
}

${
  ex
    ? `<section class="sheet" id="example">
  <h2>${esc(ex.title || w.example)}</h2>
  <div class="example">
    <div class="example-head"><span>${esc(w.price)}</span><strong>${esc(money(ex.price, ex.currency))}</strong></div>
    <table>
      ${exRows
        .map(
          (r) =>
            `<tr><td>${esc(r.label)}</td><td class="f">${r.kind === "percent" ? `${esc(String(r.value).replace(".", intl.startsWith("en") ? "." : ","))}% × ${esc(money(ex.price, ex.currency))}` : esc(r.basis)}</td><td class="n">${esc(money(r.amount, ex.currency))}</td></tr>`,
        )
        .join("")}
      <tr class="sum"><td>${esc(w.oneOff)}</td><td></td><td class="n">${esc(money(exExtra, ex.currency))}</td></tr>
      <tr class="sum"><td>${esc(w.totalCost)}</td><td></td><td class="n">${esc(money(ex.price + exExtra, ex.currency))}</td></tr>
    </table>
  </div>
  <p class="example-note">${esc(w.exampleNote)}</p>
</section>`
    : ""
}

<section class="sheet" id="steps">
  <h2>${esc(x.checklistTitle)}</h2>
  <p class="intro">${esc(w.checkIntro)}</p>
  <ol class="steps">${x.checklist
    .map(
      (c) =>
        `<li><span class="box"></span><div><b>${esc(c.step)}</b><small>${esc(c.detail)}</small></div><div class="date">${esc(w.date)}</div></li>`,
    )
    .join("")}</ol>
</section>

<section class="sheet" id="costs">
  <h2>${esc(x.costsTitle)}</h2>
  <p class="intro">${esc(w.costsIntro)}</p>
  <table class="costs"><thead><tr><th>${esc(w.item)}</th><th>${esc(w.note)}</th><th>${esc(w.amount)}</th></tr></thead><tbody>
  ${x.costs.map((c) => `<tr><td>${esc(c.label)}</td><td class="note">${esc(c.note)}</td><td class="field"><div></div></td></tr>`).join("")}
  <tr class="total"><td>${esc(w.total)}</td><td></td><td class="field"><div></div></td></tr>
  </tbody></table>
</section>

<section class="sheet" id="me">
  <h2>${esc(w.me)}</h2>
  <p class="intro">${esc(w.meIntro)}</p>
  <div class="me">${w.meFields.map((f) => `<div><label>${esc(f)}</label><div class="line"></div></div>`).join("")}</div>
  <div class="notes"><label class="me-l" style="font-size:8pt;letter-spacing:.1em;text-transform:uppercase;color:var(--gold-ink);font-weight:700">${esc(w.notes)}</label>${"<div></div>".repeat(6)}</div>
</section>

${
  shown.length
    ? `<section class="sheet">
  <h2>${esc(w.homes)}</h2>
  <p class="intro">${esc(w.homesIntro)}</p>
  <div class="homes">${shown
    .map(
      (h) =>
        `<article class="home">${h.img ? `<img src="${h.img}" alt="">` : ""}<h3>${esc(h.title)}</h3><p>${esc(h.town)}${h.beds ? ` · ${esc(h.beds)} ${esc(w.beds)}` : ""}${h.m2 ? ` · ${esc(Math.round(h.m2))} m²` : ""}</p><p class="price">${esc(w.from)} ${esc(money(h.price, "EUR"))}</p><a href="${esc(h.url)}">${esc(short(h.url).split("?")[0])}</a></article>`,
    )
    .join("")}</div>
</section>`
    : ""
}

${
  g.faq.length
    ? `<section class="sheet faq" id="faq"><h2>${esc(w.faq)}</h2><dl>${g.faq
        .map((f) => `<dt>${esc(plain(f.q))}</dt><dd>${f.a}</dd>`)
        .join("")}</dl>
  ${shown[2]?.img || media.cover ? `<div class="end-band" style="background-image:url('${shown[2]?.img ?? media.cover}')"></div>` : ""}
  <div class="contact">
    <div><h2>${esc(w.help)}</h2><p>${esc(w.helpText)}</p></div>
    <dl>
      <div><dt>${esc(w.call)}</dt><dd><a href="tel:+32460256849">+32 460 25 68 49</a></dd></div>
      <div><dt>${esc(w.mail)}</dt><dd><a href="mailto:info@gold-estates.com">info@gold-estates.com</a></dd></div>
      <div><dt>${esc(w.more)}</dt><dd><a href="${esc(guidesUrl)}" style="font-size:10pt">${esc(short(guidesUrl))}</a></dd></div>
    </dl>
  </div>
</section>`
    : ""
}
</body></html>`;
}

/** Renders one PDF (A4; the running footer carries the title and page number). */
export async function render(browser, g, x, media) {
  const page = await browser.newPage();
  await page.setContent(media.html ?? html(g, x, media), {
    waitUntil: "networkidle",
    timeout: 90_000,
  });
  // The magazine fits its pages itself (a script in report-pdf.mjs); wait until it is done.
  await page
    .waitForFunction(() => document.body.dataset.fit !== "wait", null, { timeout: 15_000 })
    .catch(() => {});
  // The page size and margins come from the CSS (@page): the cover has no margins.
  const pdf = await page.pdf({
    preferCSSPageSize: true,
    printBackground: true,
    // The magazine has its own page footers.
    displayHeaderFooter: !media.ownFooter,
    headerTemplate: "<span></span>",
    footerTemplate: `<div style="font-family:Arial,sans-serif;font-size:7pt;color:#6a6d72;width:100%;padding:0 18mm;display:flex;justify-content:space-between;letter-spacing:.02em"><span>Gold Estates · ${esc(g.title).slice(0, 90)}</span><span class="pageNumber"></span></div>`,
  });
  await page.close();
  return pdf;
}

const DUBAI = /dubai|dubaï|dubái|dubaju|emirat/i;

if (process.argv[1]?.endsWith("guide-pdf.mjs")) await main();

async function main() {
  if (!SITE_URL || TOKEN.length < 24) throw new Error("SITE_URL and IMPORT_TOKEN are required.");
  const { chromium } = await import("playwright");
  const all = await api({ action: "guide_pdf_todo", force: process.env.FORCE === "1" });
  // ONLY_REPORTS=1: only the market reports (Marktbarometer).
  // ONLY_MARKET=ae|es: only that market's report (the Market report job of that market).
  const only = process.env.ONLY_MARKET;
  const todo = (process.env.ONLY_REPORTS === "1" ? all.filter((g) => g.report) : all).filter(
    (g) => !only || g.report === only,
  );
  // LANDING_DIR: the landing data (with the magazine) of a Market report run, when the site
  // could not store it yet.
  if (process.env.LANDING_DIR) {
    const file = { ae: "marktbarometer-dubai", es: "marktbarometer-spanje" };
    for (const g of todo) {
      const f = g.report && join(process.env.LANDING_DIR, `${file[g.report]}.json`);
      if (f && existsSync(f)) g.landing = { ...g.landing, ...JSON.parse(readFileSync(f, "utf8")) };
    }
  }
  console.log(`${todo.length} PDF(s) to make.`);
  const browser = await chromium.launch();
  let failed = 0;
  for (const g of todo) {
    try {
      const country = g.topic === "dubai" || DUBAI.test(g.title) ? "ae" : "es";
      const [x, cover, homes] = await Promise.all([
        extras(g),
        dataUri(g.cover),
        homesFor(country, g.locale),
      ]);
      // Marktbarometer Spanje: the map of the coast (public/assets/maps/spain-coast.svg), as a
      // flat image: the SVG uses transparency, which some PDF readers draw in wrong colours.
      const map =
        g.report === "es"
          ? `data:image/png;base64,${(
              await (
                await import("sharp")
              )
                .default(readFileSync(join(here, "../../public/assets/maps/spain-coast.svg")), {
                  density: 220,
                })
                .flatten({ background: "#ffffff" })
                .png()
                .toBuffer()
            ).toString("base64")}`
          : null;
      // The specialist's photo from the team page of the site (market reports).
      const person = g.specialist
        ? await dataUri(
            `${SITE}/team/${g.specialist.name
              .toLowerCase()
              .normalize("NFD")
              .replace(/[\u0300-\u036f]/g, "")
              .replace(/[^a-z]+/g, "-")}.jpg`,
          ).catch(() => null)
        : null;
      // Market reports in Dutch: the magazine layout (report-pdf.mjs), with the team.
      let custom = null;
      if (g.landing && /^nl/.test(g.locale)) {
        const { reportHtml, TEAMS, slugName, localTeamPhoto } = await import("./report-pdf.mjs");
        const team = await Promise.all(
          TEAMS[g.landing.market].map(async (t) => ({
            ...t,
            photo: t.file
              ? localTeamPhoto(t.file)
              : await dataUri(`${SITE}/team/${slugName(t.name)}.jpg`),
          })),
        );
        const more = homes.length >= 9 ? homes : [...homes, ...(await homesFor(country, g.locale))];
        if (g.landing.mag) {
          // The magazine (write-report.mjs): a photo for every author.
          const { magHtml } = await import("./report-pdf.mjs");
          const names = [...new Set(Object.values(g.landing.mag.authors).map((a) => a.name))];
          const photos = Object.fromEntries(
            await Promise.all(
              names.map(async (n) => {
                const local = team.find((t) => t.name === n)?.photo;
                return [n, local ?? (await dataUri(`${SITE}/team/${slugName(n)}.jpg`))];
              }),
            ),
          );
          // Photo treatments baked into the images: no transparency in the PDF.
          const { bakeMagImages } = await import("./report-pdf.mjs");
          const baked = await bakeMagImages(g.landing.market, { cover }).catch((err) => {
            console.warn(`  photos not treated (${err.message})`);
            return {};
          });
          custom = magHtml({
            g,
            report: g.landing,
            mag: g.landing.mag,
            team,
            photos,
            homes: more,
            media: { cover: baked.cover ?? cover, column: baked.column, map },
          });
        } else
          custom = reportHtml({ g, report: g.landing, team, media: { cover, map }, homes: more });
      }
      const pdf = await render(browser, g, x, {
        cover,
        homes,
        map,
        person,
        html: custom,
        ownFooter: !!g.landing?.mag && /^nl/.test(g.locale),
      });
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
