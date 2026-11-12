/**
 * Reads the facts of one project page of a Dubai developer's own website, whatever the site's
 * build: meta tags, JSON-LD, the visible text (paragraphs), photos, AED prices, bedrooms,
 * handover and the Dubai community. Regex only, no extra dependencies.
 */

export const decodeHtml = (s) =>
  String(s ?? "")
    .replace(/\\u0026/g, "&")
    .replace(/\\u003c/gi, "<")
    .replace(/\\u003e/gi, ">")
    .replace(/&amp;/g, "&")
    .replace(/&quot;/g, '"')
    .replace(/&#0?39;|&apos;|&#8217;|&rsquo;|&#8216;|&lsquo;/g, "’")
    .replace(/&#8211;|&ndash;/g, "–")
    .replace(/&#8212;|&mdash;/g, "—")
    .replace(/&#038;/g, "&")
    .replace(/&nbsp;|&#160;/g, " ")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&#(\d+);/g, (_, n) => String.fromCharCode(Number(n)))
    .replace(/&#x([0-9a-f]+);/gi, (_, n) => String.fromCharCode(parseInt(n, 16)));

const strip = (html) =>
  decodeHtml(String(html ?? "").replace(/<[^>]+>/g, " "))
    .replace(/\s+/g, " ")
    .trim();

/** Dubai communities, most specific first (the first one named in the page title wins). */
export const COMMUNITIES = [
  ["Jumeirah Village Circle", /jumeirah village circle|\bjvc\b/i],
  ["Jumeirah Village Triangle", /jumeirah village triangle|\bjvt\b/i],
  ["Jumeirah Lake Towers", /jumeirah lake towers|\bjlt\b/i],
  ["Jumeirah Beach Residence", /jumeirah beach residence|\bjbr\b/i],
  ["Jumeirah Golf Estates", /jumeirah golf estates/i],
  ["Jumeirah Park", /jumeirah park/i],
  ["Palm Jumeirah", /palm jumeirah/i],
  ["Dubai Harbour", /dubai harbou?r/i],
  ["Dubai Marina", /dubai marina/i],
  ["Business Bay", /business bay/i],
  ["Downtown Dubai", /downtown dubai|burj khalifa district/i],
  ["Dubai Creek Harbour", /creek harbou?r|dubai creek/i],
  ["Al Jaddaf", /al jaddaf|jaddaf/i],
  ["Culture Village", /culture village/i],
  ["Sobha Hartland", /sobha hartland/i],
  ["Meydan", /meydan|mohammed bin rashid city|\bmbr city\b|district one/i],
  ["Dubai Hills Estate", /dubai hills/i],
  ["Al Barsha", /al barsha/i],
  ["Arjan", /\barjan\b/i],
  ["Al Furjan", /al furjan|furjan/i],
  ["Discovery Gardens", /discovery gardens/i],
  ["Motor City", /motor ?city/i],
  ["Dubai Sports City", /sports city/i],
  ["Dubai Science Park", /science park/i],
  ["Dubai Production City", /production city|\bimpz\b/i],
  ["Dubai Studio City", /studio city/i],
  ["International City", /international city/i],
  ["Dubai Silicon Oasis", /silicon oasis|\bdso\b/i],
  ["Dubai Land Residence Complex", /residence complex|\bdlrc\b/i],
  ["Dubailand", /dubai ?land/i],
  ["Al Warsan", /al warsan|warsan/i],
  ["Damac Hills 2", /damac hills 2|akoya/i],
  ["Damac Hills", /damac hills/i],
  ["Majan", /\bmajan\b/i],
  ["Damac Lagoons", /damac lagoons/i],
  ["Damac Islands", /damac islands/i],
  ["Damac Riverside", /riverside/i],
  ["Damac Sun City", /sun city/i],
  ["Arabian Ranches", /arabian ranches/i],
  ["The Valley", /the valley/i],
  ["The Oasis", /the oasis/i],
  ["Expo City", /expo city|expo valley/i],
  ["Dubai South", /dubai south|emaar south/i],
  ["Al Satwa", /al satwa|satwa/i],
  ["Al Wasl", /al wasl|city walk/i],
  ["Jumeirah", /\bjumeirah\b/i],
  ["Bluewaters", /bluewaters/i],
  ["Dubai Islands", /dubai islands|deira islands/i],
  ["Al Marjan Island", /marjan/i],
  ["Dubai Maritime City", /maritime city/i],
  ["Dubai Investment Park", /investment park|\bdip\b/i],
  ["Jebel Ali", /jebel ali/i],
  ["Nad Al Sheba", /nad al sheba/i],
  ["Ras Al Khor", /ras al khor/i],
  ["Mirdif", /mirdif/i],
  ["Al Quoz", /al quoz/i],
  ["Al Sufouh", /al sufouh|dubai internet city|dubai media city/i],
  ["Al Habtoor City", /al habtoor/i],
  ["Tilal Al Ghaf", /tilal al ghaf/i],
  ["The World Islands", /world islands|heart of europe/i],
  ["Emaar Beachfront", /emaar beachfront/i],
  ["The Lakes", /the lakes|emirates hills/i],
  ["Al Khail", /al khail/i],
  ["Wadi Al Safa", /wadi al safa/i],
];

/** Projects outside Dubai (London, Abu Dhabi, Ras Al Khaimah, Oman …) are left out. */
export const OUTSIDE_DUBAI =
  /\b(london|united kingdom|abu dhabi|saadiyat|yas island|ras al khaimah|sharjah|ajman|umm al quwain|fujairah|oman|muscat|saudi|riyadh|jeddah|qatar|doha|maldives|miami|new york|bali|thailand|turkey|istanbul|egypt|cairo|jordan|amman|lebanon|baku|serbia|belgrade|montenegro|spain|marbella)\b/i;

export function communityOf(...texts) {
  for (const t of texts) {
    if (!t) continue;
    for (const [name, re] of COMMUNITIES) if (re.test(t)) return name;
  }
  return null;
}

/** "AED 2.397 million" → 2397000; "AED 639,000" → 639000; "AED 1.2M" → 1200000. */
export function aedValues(text) {
  const out = [];
  const re = /(?:AED|Dhs?\.?|د\.إ)\s*([0-9][0-9,.]*)\s*(million|mn|m\b|k\b)?/gi;
  for (const m of String(text).matchAll(re)) {
    let n = Number(m[1].replace(/,/g, ""));
    if (!Number.isFinite(n)) continue;
    const unit = (m[2] ?? "").toLowerCase();
    if (unit.startsWith("m")) n *= 1_000_000;
    else if (unit === "k") n *= 1000;
    if (n >= 250_000 && n <= 500_000_000) out.push(Math.round(n));
  }
  return out;
}

/** Starting price: an amount after "starting/from" if there is one, else the lowest. */
export function startingPrice(text) {
  const near = String(text).match(
    /(?:starting|start(?:s|ing)? from|prices? from|from|starting price)[^A-Za-z0-9]{0,20}(?:at\s+)?((?:AED|Dhs?)\s*[0-9][0-9,.]*\s*(?:million|mn|m\b|k\b)?)/i,
  );
  const first = near ? aedValues(near[1])[0] : undefined;
  if (first) return first;
  const all = aedValues(text);
  return all.length ? Math.min(...all) : null;
}

/** "studio, 1 & 2 bedroom" → "Studio–2"; "1-3 bedroom" → "1–3"; "4 bedroom" → "4". */
export function bedroomsOf(text) {
  const s = String(text);
  const range = s.match(/\b(studio|\d)\s*(?:to|-|–|&|and|,)\s*(?:\d\s*(?:,|&|and)\s*)*(\d)[\s-]*(?:bed|br\b)/i);
  if (range) {
    const lo = /studio/i.test(range[1]) ? "Studio" : range[1];
    return lo === range[2] ? lo : `${lo}–${range[2]}`;
  }
  const studio = /\bstudios?\b/i.test(s);
  const nums = [...s.matchAll(/\b(\d)[\s-]*(?:bed(?:room)?s?|br)\b/gi)].map((m) => Number(m[1]));
  if (!nums.length) return studio ? "Studio" : null;
  const lo = Math.min(...nums);
  const hi = Math.max(...nums);
  const from = studio ? "Studio" : String(lo);
  return from === String(hi) ? from : `${from}–${hi}`;
}

export function handoverOf(text) {
  const m = String(text).match(
    /(?:handover|hand-over|completion|completed by|ready by|delivery)[^.]{0,40}?((?:Q[1-4]\s*)?20[2-3]\d)/i,
  );
  return m ? m[1].replace(/\s+/, " ") : null;
}

export function propertyTypeOf(text) {
  const s = String(text);
  if (/\bvillas?\b|mansions?/i.test(s) && !/apartments?/i.test(s.slice(0, 300))) return "Villas";
  if (/townhouses?/i.test(s) && !/apartments?/i.test(s.slice(0, 300))) return "Townhouses";
  if (/penthouses?/i.test(s) && !/apartments?/i.test(s)) return "Penthouses";
  return "Apartments";
}

/** Paragraphs of real text (no menus, cookie banners, forms or footers). */
export function paragraphsOf(html, max = 6) {
  const body = String(html)
    .replace(/<script[\s\S]*?<\/script>|<style[\s\S]*?<\/style>|<noscript[\s\S]*?<\/noscript>/gi, " ")
    .replace(/<(header|footer|nav|form)\b[\s\S]*?<\/\1>/gi, " ");
  const seen = new Set();
  const out = [];
  for (const m of body.matchAll(/<p\b[^>]*>([\s\S]*?)<\/p>/gi)) {
    const t = strip(m[1]);
    if (t.length < 80 || t.length > 1500) continue;
    if (/cookie|privacy|copyright|all rights reserved|subscribe|newsletter|by submitting|terms (and|&) conditions|whatsapp|call us|disclaimer|rera|\bbrn\b/i.test(t)) continue;
    const key = t.slice(0, 60).toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    out.push(t);
    if (out.length >= max) break;
  }
  return out;
}

export function meta(html, name) {
  const re = new RegExp(
    `<meta[^>]+(?:property|name)=["']${name}["'][^>]*content=["']([^"']*)["']|<meta[^>]+content=["']([^"']*)["'][^>]*(?:property|name)=["']${name}["']`,
    "i",
  );
  const m = String(html).match(re);
  return m ? decodeHtml(m[1] ?? m[2]).trim() : null;
}

/** Photos on the developer's own domain(s): og:image first, then the page's large images. */
export function imagesOf(html, hostPattern, max = 30, base = "") {
  const og = meta(html, "og:image");
  const s = String(html).replace(/\\\//g, "/").replace(/&amp;/g, "&");
  const absolute = [...s.matchAll(/https?:\/\/[^"'\s()<>\\,]+?\.(?:jpe?g|webp|png)(?:\?[^"'\s()<>\\,]*)?/gi)].map((m) => m[0]);
  // Relative paths in src/srcset/data-src/url(): resolved against the page.
  const relative = base
    ? [
        ...s.matchAll(/(?:src|srcset|data-src|data-bg|href)=["'](\/[^"'\s,]+?\.(?:jpe?g|webp|png))/gi),
        ...s.matchAll(/["'(]((?:\.\.\/)+[^"'\s,()]+?\.(?:jpe?g|webp|png))/gi),
      ].map((m) => {
        try {
          return new URL(m[1], base).href;
        } catch {
          return null;
        }
      })
    : [];
  const found = [...absolute, ...relative]
    .filter(Boolean)
    // Keep the large version: drop resize parameters that make thumbnails.
    .map((u) => u.replace(/([?&])(w|width|h|height|q)=\d+/gi, "$1").replace(/[?&]+$/, ""))
    .filter((u) => hostPattern.test(u))
    .filter((u) => !/logo|icon|favicon|avatar|flag|sprite|placeholder|qr[-_]?code|whatsapp|badge|award|thumb|ceo|team|new-nav|\/nav\/|menu|founder|chairman|mask_group|-\d{2,3}x\d{2,3}\./i.test(u));
  return [...new Set([og, ...found].filter(Boolean))].slice(0, max);
}

export function geoOf(html) {
  const s = String(html);
  const m =
    s.match(/"lat(?:itude)?"\s*:\s*"?(2[45]\.\d{3,})"?\s*,\s*"(?:lng|lon|long|longitude)"\s*:\s*"?(5[45]\.\d{3,})/i) ??
    s.match(/[@=](2[45]\.\d{4,}),\s*(5[45]\.\d{4,})/) ??
    s.match(/!3d(2[45]\.\d{4,})!4d(5[45]\.\d{4,})/);
  return m ? { lat: Number(m[1]), lng: Number(m[2]) } : { lat: null, lng: null };
}

/** All the facts of a project page; `name` and `url` come from the developer's list. */
export function readProjectPage(html, { url, name, hostPattern, extraText = "" }) {
  const title = meta(html, "og:title") ?? strip(String(html).match(/<title>([\s\S]*?)<\/title>/i)?.[1]);
  const description = meta(html, "description") ?? meta(html, "og:description") ?? "";
  const paragraphs = paragraphsOf(html);
  if (!paragraphs.length && description.length > 60) paragraphs.push(description);
  const text = `${extraText} ${strip(html)}`;
  const head = `${name} ${title} ${description} ${extraText}`;
  const { lat, lng } = geoOf(html);
  return {
    url,
    name,
    title,
    description,
    headText: head,
    community: communityOf(head, paragraphs.join(" ")),
    priceAed: startingPrice(`${description} ${paragraphs.join(" ")} ${text}`),
    bedrooms: bedroomsOf(head) ?? bedroomsOf(paragraphs.join(" ")),
    type: propertyTypeOf(`${head} ${paragraphs.join(" ")}`),
    handover: handoverOf(`${extraText} ${paragraphs.join(" ")} ${text}`),
    paragraphs,
    images: imagesOf(html, hostPattern, 30, url),
    lat,
    lng,
    soldOut: /sold[\s-]?out/i.test(`${title} ${description}`),
  };
}
