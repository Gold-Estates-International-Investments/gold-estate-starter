/**
 * Before the first partner mail: is the place really what we call it in the mail ("law firm",
 * "notary", "hotel", …)? OpenStreetMap files tax advisers (asesorías) and even estate agencies
 * under lawyers, so we check the place's own website and, when a key is set, its Google
 * business profile (Places API (New), Text Search Pro: 5,000 free requests a month per Google's
 * pricing list, March 2025 model; we use at most 25 per run, about 300 a month).
 * In doubt we do not mail: the place goes to the list "Te contacteren" with the reason
 * (Bruno, 23 Dec 2026).
 */

const WORDS = {
  advocaat:
    /\b(abogad[oa]s?|lawyers?|law firm|solicitors?|attorneys?|advoca(?:at|ten|tes?)|avocats?|rechtsanw[aä]lt|legal consultants?|despacho jur[ií]dico|bufete)\b/i,
  notaris: /\bnot(?:ar[iy]a?|aire|aris|ary|ar[ií]a|ariskantoor|ary public)\b/i,
  hotel:
    /\b(hotel|hostal|hostel|aparthotel|resort|rooms?|habitaci[oó]n(?:es)?|alojamiento|accommodation|guest ?house|b&b|bed and breakfast)\b/i,
  restaurant:
    /\b(restaurant[e]?|men[uú]|carta|cocina|tapas|bar|brasserie|chiringuito|grill|bistro|pizzer[ií]a|tasca|marisquer[ií]a|cuisine)\b/i,
};

/** Kinds of business we never call a lawyer, notary, hotel or restaurant. */
const OTHER = [
  {
    label: "asesoría / boekhouder / economist",
    re: /\b(asesor[ií]a|gestor[ií]a|asesores|contabilidad|contable|economistas?|accountan(?:ts?|cy)|bookkeeping|tax advis[eo]rs?|n[oó]minas)\b/i,
  },
  {
    label: "makelaar (vastgoedkantoor)",
    re: /\b(real estate agen(?:t|cy)|estate agen(?:t|cy)|inmobiliaria|fastighet(?:er)?|makelaar|immobilien(?:makler)?|properties for sale|viviendas en venta|sell your property)\b/i,
  },
];

/** Google types that confirm a kind, and those that point elsewhere. */
const G_OK = {
  advocaat: ["lawyer", "legal_services"],
  notaris: ["notary", "lawyer", "legal_services"],
  hotel: [
    "lodging",
    "hotel",
    "resort_hotel",
    "motel",
    "bed_and_breakfast",
    "guest_house",
    "hostel",
  ],
  restaurant: ["restaurant", "bar", "cafe", "food", "meal_takeaway", "bakery"],
};
const G_OTHER = {
  real_estate_agency: "makelaar (vastgoedkantoor)",
  accounting: "asesoría / boekhouder / economist",
  insurance_agency: "verzekeringskantoor",
};

const stripTags = (html) =>
  html
    .replace(/<script[\s\S]*?<\/script>|<style[\s\S]*?<\/style>/gi, " ")
    .replace(/<[^>]+>/g, " ")
    .replace(/&nbsp;|&#160;/g, " ")
    .replace(/\s+/g, " ");

/** The words that say what a site is: title, meta description, headings, first text. */
export function siteText(html) {
  const pick = (re) => [...html.matchAll(re)].map((m) => m[1]).join(" ");
  const title = pick(/<title[^>]*>([\s\S]*?)<\/title>/gi);
  const meta = pick(
    /<meta[^>]+(?:name|property)=["'](?:description|og:title|og:description)["'][^>]*content=["']([^"']*)/gi,
  );
  const heads = pick(/<h[12][^>]*>([\s\S]*?)<\/h[12]>/gi);
  const body = stripTags(html).slice(0, 6000);
  return stripTags(`${title} ${meta} ${heads}`) + " " + body;
}

/**
 * The verdict for one place. `text` is siteText of its homepage ("" when unknown), `google`
 * the Google match ({ primaryType, types } or null).
 */
export function classify(kind, text, google) {
  const expected = WORDS[kind];
  const siteSays = expected ? expected.test(text) : true;
  const other = OTHER.find((o) => o.re.test(text));
  const gTypes = google ? [google.primaryType, ...(google.types ?? [])].filter(Boolean) : [];
  const googleSays = google && G_OK[kind] ? gTypes.some((t) => G_OK[kind].includes(t)) : false;
  const googleOther = google?.primaryType ? G_OTHER[google.primaryType] : undefined;

  // Google names it something else (estate agency, accountant) and the site does not say
  // otherwise: never mail it as a lawyer or a hotel.
  if (googleOther && !siteSays) return { ok: false, why: `Google: ${googleOther}` };

  if (!expected) {
    // Places to visit vary too much to confirm; only a clear estate agency is held.
    return other?.label.startsWith("makelaar") && !googleSays
      ? { ok: false, why: `website: ${other.label}` }
      : { ok: true };
  }
  if (siteSays || googleSays) {
    // A lawyer's site may also mention tax advice or property: the profession words win.
    // Only Google calling it an estate agency still stops the mail.
    if (google?.primaryType === "real_estate_agency" && !googleSays)
      return { ok: false, why: `Google: ${G_OTHER.real_estate_agency}` };
    return { ok: true, by: siteSays ? (googleSays ? "website + Google" : "website") : "Google" };
  }
  if (other) return { ok: false, why: `website: ${other.label}, geen ${kind}` };
  return { ok: false, why: `niet bevestigd als ${kind} (website${google ? " en Google" : ""})` };
}

const km = (a, b, c, d) => {
  const r = Math.PI / 180;
  const x =
    Math.sin(((c - a) * r) / 2) ** 2 +
    Math.cos(a * r) * Math.cos(c * r) * Math.sin(((d - b) * r) / 2) ** 2;
  return 12742 * Math.asin(Math.sqrt(x));
};
const norm = (s) =>
  String(s ?? "")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, " ")
    .trim();

/** At most this many Google lookups per run; with 300 first mails a month this stays far
 * below the 5,000 free Text Search Pro requests (shared with the place-pages photos). */
const GOOGLE_PER_RUN = 25;
let googleCalls = 0;

/**
 * The place on Google: the result within 300 m of our point, else (no point) a result with
 * the same name. Only Pro fields (primaryType, types, location, displayName): no websiteUri,
 * which would make it the Enterprise SKU with a free cap of only 1,000 a month.
 */
async function googleMatch(m, key) {
  if (!key || googleCalls >= GOOGLE_PER_RUN) return null;
  googleCalls++;
  const body = { textQuery: `${m.name}, ${m.page_town ?? ""}`, maxResultCount: 3 };
  if (m.lat != null && m.lng != null)
    body.locationBias = {
      circle: { center: { latitude: m.lat, longitude: m.lng }, radius: 300 },
    };
  const r = await fetch("https://places.googleapis.com/v1/places:searchText", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "X-Goog-Api-Key": key,
      "X-Goog-FieldMask": "places.primaryType,places.types,places.location,places.displayName",
    },
    body: JSON.stringify(body),
    signal: AbortSignal.timeout(15000),
  });
  if (!r.ok) throw new Error(`Google ${r.status}`);
  const places = (await r.json()).places ?? [];
  if (m.lat != null && m.lng != null)
    return (
      places.find(
        (p) => p.location && km(m.lat, m.lng, p.location.latitude, p.location.longitude) <= 0.3,
      ) ?? null
    );
  return places.find((p) => norm(p.displayName?.text) === norm(m.name)) ?? null;
}

/** Checks one place before its first mail. Never throws. */
export async function verifyKind(m, { key } = {}) {
  const kind = m.place_type ?? m.kind;
  let text = "";
  try {
    const r = await fetch(m.url, {
      redirect: "follow",
      headers: { "User-Agent": "Mozilla/5.0 (compatible; GoldEstatesLinkCheck/1.0)" },
      signal: AbortSignal.timeout(15000),
    });
    if (r.ok) text = siteText((await r.text()).slice(0, 400000));
  } catch {
    text = "";
  }
  let google = null;
  try {
    google = await googleMatch(m, key);
  } catch (e) {
    console.log(`  Google lookup failed: ${e.message}`);
  }
  return { kind, ...classify(kind, text, google) };
}
