#!/usr/bin/env node
/**
 * Reads the projects of the Dubai developers Gold Estates works with from their own websites
 * and writes data/projects.json (one item per project, in the shape of the feed import).
 * Read-only towards the developers' sites; polite (few requests at a time).
 *
 *   node scrape.mjs                  all developers that have an adapter
 *   node scrape.mjs --only emaar --limit 5
 */
import { createHash } from "node:crypto";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { OUTSIDE_DUBAI, readProjectPage } from "./page.mjs";

const UA =
  "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130.0 Safari/537.36";
const args = process.argv.slice(2);
const arg = (k, d) => (args.includes(k) ? args[args.indexOf(k) + 1] : d);
const ONLY = arg("--only", "");
const LIMIT = Number(arg("--limit", "100000"));
/** Dirhams per euro (prices on the site are in euro). Override with AED_PER_EUR. */
const AED_PER_EUR = Number(process.env.AED_PER_EUR || "4.25");

async function get(url, tries = 3) {
  for (let i = 0; i < tries; i++) {
    try {
      const res = await fetch(url, { headers: { "User-Agent": UA, Accept: "text/html,application/json" } });
      if (res.ok) return res;
      if (res.status === 404 || res.status === 410) return null;
    } catch {
      // retry
    }
    await new Promise((r) => setTimeout(r, 1500 * (i + 1)));
  }
  return null;
}
const text = async (url) => (await get(url))?.text() ?? null;

async function pool(items, size, fn) {
  const out = [];
  let i = 0;
  await Promise.all(
    Array.from({ length: size }, async () => {
      while (i < items.length) {
        const k = i++;
        out[k] = await fn(items[k], k);
      }
    }),
  );
  return out;
}

const sha1 = (v) => createHash("sha1").update(typeof v === "string" ? v : JSON.stringify(v)).digest("hex");
const titleCase = (s) =>
  s.replace(/-/g, " ").replace(/\b([a-z])/g, (m) => m.toUpperCase()).replace(/\bJvc\b/, "JVC").replace(/\bMbr\b/, "MBR");
const decode = (s) =>
  String(s ?? "")
    .replace(/\\u0026/g, "&")
    .replace(/&amp;/g, "&")
    .replace(/&#8217;|&rsquo;/g, "’")
    .replace(/&#8211;|&ndash;/g, "–")
    .replace(/&#038;/g, "&")
    .replace(/&nbsp;/g, " ")
    .replace(/&#(\d+);/g, (_, n) => String.fromCharCode(Number(n)));

function typeCode(t) {
  const s = (t ?? "").toLowerCase();
  if (/penthouse/.test(s)) return ["penthouse", "Penthouse"];
  if (/townhouse|town house/.test(s)) return ["townhouse", "Townhouse"];
  if (/villa|mansion/.test(s)) return ["villa", "Villa"];
  return ["apartment", "Apartment"];
}

/** Lowest number of bedrooms in "1–3", "Studio – 2", "1 to 4 bedroom". */
function minBeds(s) {
  if (!s) return null;
  if (/studio/i.test(s)) return 0;
  const m = String(s).match(/(\d+)/);
  return m ? Number(m[1]) : null;
}
const maxBeds = (s) => {
  const all = [...String(s ?? "").matchAll(/(\d+)/g)].map((m) => Number(m[1]));
  return all.length ? Math.max(...all) : null;
};

function item(dev, p) {
  const [type_code, type_name] = typeCode(p.type);
  const priceEur = p.priceAed ? Math.round(p.priceAed / AED_PER_EUR / 1000) * 1000 : null;
  const description = [
    p.paragraphs.join("\n\n"),
    [
      p.priceAed ? `Starting price: AED ${p.priceAed.toLocaleString("en")}` : "Price on request",
      p.bedrooms ? `Bedrooms: ${p.bedrooms}` : null,
      p.sizes ? `Sizes: ${p.sizes}` : null,
      p.type ? `Property type: ${p.type}` : null,
      p.available != null ? `Units available: ${p.available}` : null,
      p.handover ? `Handover: ${p.handover}` : null,
      p.paymentPlan ? `Payment plan: ${p.paymentPlan}` : null,
      `Developer: ${dev.name}`,
      `Community: ${p.community}`,
    ]
      .filter(Boolean)
      .join("\n"),
  ]
    .filter(Boolean)
    .join("\n\n");
  const out = {
    external_ref: `${dev.key}:${p.slug}`,
    mediaelx_id: null,
    reference: `${dev.prefix}-${p.slug}`.slice(0, 120),
    operation: "sale",
    condition: "new_build",
    type_code,
    type_name,
    country_code: "ae",
    province: "Dubai",
    town: "Dubai",
    area: p.community,
    costa: p.community,
    postal_code: null,
    lat: p.lat ?? null,
    lng: p.lng ?? null,
    price: priceEur,
    currency: "EUR",
    price_freq: null,
    bedrooms: minBeds(p.bedrooms),
    bathrooms: null,
    built_m2: p.minSqft ? Math.round(p.minSqft * 0.092903) : null,
    useful_m2: null,
    plot_m2: null,
    terrace_m2: null,
    solarium_m2: null,
    pool: null,
    energy_consumption: null,
    energy_emissions: null,
    distance_beach_m: null,
    video_url: null,
    tour_url: null,
    translations: [{ locale: "en", title: `${p.name}, ${p.community}`.slice(0, 300), description: description.slice(0, 30000) }],
    images: [...new Set(p.images)].filter((u) => /^https?:\/\//.test(u)).slice(0, 40),
    features: [],
    source_url: p.url,
    developer: dev.name,
    max_bedrooms: maxBeds(p.bedrooms),
  };
  out.text_hash = sha1([out.translations[0].title, out.translations[0].description]);
  out.hash = sha1({ ...out, hash: undefined });
  return out;
}

// --------------------------------------------------------------------------- Emaar
const emaar = {
  key: "emaar",
  name: "Emaar Properties",
  prefix: "DXB-EMR",
  async list() {
    const xml = await text("https://www.emaar.com/sitemap-properties-en.xml");
    return [...(xml ?? "").matchAll(/<loc>([^<]+)<\/loc>/g)].map((m) => m[1].trim());
  },
  async read(url) {
    const raw = await text(url);
    if (!raw) return null;
    const s = raw.replace(/\\"/g, '"');
    const fact = (label) => {
      const m = s.match(new RegExp(`"children":"${label}"\\}\\],\\["\\$","dd",null,\\{"children":"([^"]+)"`));
      return m ? decode(m[1]) : null;
    };
    const name = decode(s.match(/em-hero__h1[^"]*","children":\["([^"]+)"/)?.[1] ?? s.match(/"projectName":"([^"]+)"/)?.[1]);
    const community = decode(s.match(/"communityName":"([^"]+)"/)?.[1] ?? s.match(/em-hero__sub[^"]*","children":"([^"]+)"/)?.[1]);
    if (!name || !community) return null;
    const priceText = fact("Prices from");
    const priceAed = priceText ? Number(priceText.replace(/[^\d]/g, "")) || null : null;
    const availableText = fact("Available");
    const available = availableText ? Number(availableText.match(/\d+/)?.[0] ?? NaN) : null;
    const sizes = fact("Sizes");
    const minSqft = sizes ? Number(sizes.replace(/,/g, "").match(/\d+/)?.[0] ?? NaN) || null : null;
    let paragraphs = [];
    const paras = s.match(/"id":"em-over-copy","paras":(\[[^\]]*\])/);
    if (paras) {
      try {
        paragraphs = JSON.parse(paras[1]).map(decode);
      } catch {
        paragraphs = [];
      }
    }
    const hero = s.match(/"heroImageUrl":"([^"]+)"/)?.[1];
    const uploads = [...s.matchAll(/"url":"(\/uploads\/[^"]+?_prod\.(?:jpg|jpeg|png|webp))"/gi)].map(
      (m) => `https://uae-cms.emaar.com${m[1]}`,
    );
    const geo = s.match(/"lat":(\d+\.\d+),"lng":(\d+\.\d+)/);
    return {
      url,
      slug: url.split("/").filter(Boolean).pop(),
      name,
      community,
      priceAed,
      available: Number.isFinite(available) ? available : null,
      sizes,
      minSqft,
      bedrooms: fact("Bedrooms"),
      type: fact("Property type"),
      handover: fact("Handover"),
      paymentPlan: fact("Payment plan"),
      paragraphs,
      images: [hero, ...uploads].filter(Boolean),
      lat: geo ? Number(geo[1]) : null,
      lng: geo ? Number(geo[2]) : null,
    };
  },
  /** On sale: a published starting price and units left (or no unit count shown). */
  onSale: (p) => Boolean(p.priceAed) && p.available !== 0,
};

// --------------------------------------------------------------------------- Ellington
const ellington = {
  key: "ellington",
  name: "Ellington Properties",
  prefix: "DXB-ELL",
  async list() {
    const res = await get(
      "https://ellingtonproperties.ae/wp-json/wp/v2/property?per_page=100&_fields=id,slug,title,link,featured_media,content,excerpt",
    );
    const items = res ? await res.json() : [];
    // Residential projects only (the commercial towers are offices).
    return items.filter((p) => !/\/commercial\//.test(p.link));
  },
  async read(p) {
    const html = await text(p.link);
    if (!html) return null;
    const _plain = decode(html.replace(/<script[\s\S]*?<\/script>|<style[\s\S]*?<\/style>/g, " ").replace(/<[^>]+>/g, " ")).replace(/\s+/g, " ");
    const desc = decode(html.match(/<meta name="description" content="([^"]+)"/)?.[1] ?? "");
    const content = decode(String(p.content?.rendered ?? "").replace(/<[^>]+>/g, " ")).replace(/\s+/g, " ").trim();
    const paragraphs = [content || desc].filter((x) => x && x.length > 40);
    const slugPart = p.link.split("/").filter(Boolean).pop() ?? "";
    const communitySlug = slugPart.startsWith(p.slug) ? slugPart.slice(p.slug.length).replace(/^-/, "") : "";
    // Facts from the project's own text only (the page menu lists every bedroom type).
    const own = `${p.title?.rendered ?? ""} ${content} ${desc}`;
    const beds =
      own.match(/(studio|\d+)\s*(?:to|-|–|and)\s*(\d+)[\s-]*bed/i) ??
      own.match(/(\d+)[\s-]*bed(?:room)?s?\b/i);
    const handover = own.match(/(?:handover|completion)[^.]{0,40}?((?:Q[1-4]\s*)?20\d\d)/i)?.[1] ?? null;
    const type = /townhouse/i.test(own)
      ? "Townhouses"
      : /villa|mansion/i.test(own)
        ? "Villas"
        : /penthouse/i.test(own) && !/apartment/i.test(own)
          ? "Penthouses"
          : "Apartments";
    const images = [
      html.match(/<meta property="og:image" content="([^"]+)"/)?.[1],
      ...[...html.matchAll(/https:\/\/ellingtonproperties\.ae\/wp-content\/uploads\/[^"' )]+?\.(?:jpg|jpeg|webp|png)/gi)].map((m) => m[0]),
    ].filter((u) => u && !/logo|icon|favicon|-\d+x\d+\./i.test(u));
    if (/ras al khaimah|abu dhabi|sharjah|ajman/i.test(`${communitySlug} ${own}`.slice(0, 400))) return null;
    return {
      url: p.link,
      slug: p.slug,
      name: decode(p.title?.rendered ?? p.slug),
      community: communitySlug ? titleCase(communitySlug) : "Dubai",
      priceAed: null,
      available: null,
      sizes: null,
      minSqft: null,
      bedrooms: beds ? (beds[2] ? `${beds[1]}–${beds[2]}` : beds[1]) : null,
      type,
      handover,
      paymentPlan: null,
      paragraphs,
      images,
      lat: null,
      lng: null,
    };
  },
  onSale: () => true,
};

// --------------------------------------------------------------------------- Other developers
// One shared page reader (page.mjs); per developer only where the list of projects comes from.

const locs = (xml) => [...String(xml ?? "").matchAll(/<loc>([^<]+)<\/loc>/g)].map((m) => decode(m[1].trim()));
const lastSegment = (url) => url.split("?")[0].split("/").filter(Boolean).pop() ?? "";
/** "DAMAC Bay by Cavalli | Dubai Harbour Apartments" → "DAMAC Bay by Cavalli". */
const cleanTitle = (t, dev) =>
  decode(String(t ?? ""))
    .split(/\s*\|\s*|\s[–—-]\s/)[0]
    // "SAMANA Barari Lagoons in Majan, Dubai" → "SAMANA Barari Lagoons"
    .replace(/\s+in\s+[A-Z][\w\s,]*$/, "")
    .replace(/\s+at\s+[A-Z][\w\s]*,\s*Dubai$/, "")
    .replace(new RegExp(`\\s+(?:by|-)\\s+${dev}.*$`, "i"), "")
    .replace(/\s+for sale.*$/i, "")
    .trim();

/** Offices, shops and hotels without homes are not for our buyers. */
const NOT_RESIDENTIAL = /\b(office|offices|workplace|commercial|retail|business park|warehouse)\b/i;
const RESIDENTIAL = /\b(residen\w*|apartments?|homes?|villas?|townhouses?|penthouses?|studios?|bedrooms?)\b/i;

function siteAdapter({ key, name, prefix, host, short, list, nameFromSlug = false }) {
  return {
    key,
    name,
    prefix,
    list,
    async read(entry) {
      const { url, name: listed = "", extraText = "" } = typeof entry === "string" ? { url: entry } : entry;
      const html = typeof entry === "object" && entry.html ? entry.html : await text(url);
      if (!html || /<h1[^>]*>\s*404/i.test(html)) return null;
      const p = readProjectPage(html, { url, name: listed, hostPattern: host, extraText });
      const projectName = nameFromSlug
        ? titleCase(lastSegment(url).replace(new RegExp(`-by-${short}(-\\d+)?$`, "i"), "").replace(/-\d+$/, ""))
            .replace(/\b(Ii|Iii|Iv|Vi)\b/g, (m) => m.toUpperCase())
        : decode(listed) || cleanTitle(p.title, short);
      if (!projectName || OUTSIDE_DUBAI.test(`${projectName} ${p.title} ${p.description}`)) return null;
      const intro = `${p.title} ${p.description} ${p.paragraphs.slice(0, 2).join(" ")}`;
      if (NOT_RESIDENTIAL.test(intro) && !RESIDENTIAL.test(intro)) return null;
      p.paragraphs = p.paragraphs.map((x) => x.replace(/^["“”\s]+|["“”\s]+$/g, ""));
      return {
        ...p,
        slug: lastSegment(url).toLowerCase().replace(/[^a-z0-9-]+/g, "-"),
        name: projectName,
        community: p.community ?? "Dubai",
        available: null,
        sizes: null,
        minSqft: null,
        paymentPlan: null,
      };
    },
    /** On sale: not marked sold out, with real text and at least one photo. */
    onSale: (p) => !p.soldOut && p.paragraphs.length > 0 && p.images.length > 0,
  };
}

const damac = siteAdapter({
  key: "damac",
  name: "DAMAC Properties",
  prefix: "DXB-DMC",
  short: "DAMAC",
  host: /damacproperties\.com|ctfassets\.net/,
  async list() {
    const urls = locs(await text("https://www.damacproperties.com/en/sitemap.xml"));
    return [...new Set(urls.filter((u) => /\/en\/projects\/[^/]+\/$/.test(u)))];
  },
});

const binghatti = siteAdapter({
  key: "binghatti",
  name: "Binghatti",
  prefix: "DXB-BNG",
  short: "Binghatti",
  host: /binghatti/,
  async list() {
    const urls = locs(await text("https://www.binghatti.com/sitemap.xml"));
    return [...new Set(urls.filter((u) => /\/en\/projects\/[^/]+$/.test(u)))];
  },
});

const samana = siteAdapter({
  key: "samana",
  name: "Samana Developers",
  prefix: "DXB-SMN",
  short: "SAMANA",
  host: /samanadevelopers\.com/,
  async list() {
    const urls = locs(await text("https://www.samanadevelopers.com/sitemap.xml"));
    return [...new Set(urls.filter((u) => /\/projects\/[^/]+$/.test(u)))];
  },
});

const imtiaz = siteAdapter({
  key: "imtiaz",
  name: "Imtiaz Developments",
  prefix: "DXB-IMZ",
  short: "Imtiaz",
  host: /imtiaz\.ae/,
  nameFromSlug: true,
  async list() {
    const html = await text("https://imtiaz.ae/properties");
    return [...new Set([...String(html ?? "").matchAll(/href="(https:\/\/imtiaz\.ae\/property\/[^"#?]+)"/g)].map((m) => m[1]))];
  },
});

const danube = siteAdapter({
  key: "danube",
  name: "Danube Properties",
  prefix: "DXB-DNB",
  short: "Danube",
  host: /danubeproperties\.com/,
  async list() {
    const out = [];
    for (let page = 1; page <= 5; page++) {
      const res = await get(
        `https://www.danubeproperties.com/wp-json/wp/v2/osf_portfolio?per_page=100&page=${page}&_fields=link,title,content,excerpt,yoast_head_json`,
      );
      if (!res) break;
      const items = await res.json();
      if (!Array.isArray(items) || !items.length) break;
      for (const p of items) {
        const url = String(p.link ?? "").replace("://danubeproperties.com", "://www.danubeproperties.com");
        if (!/\/portfolio\//.test(url) || /\/(ar|de|ru|fr|zh)\//.test(url)) continue;
        out.push({
          url,
          name: decode(String(p.title?.rendered ?? p.title ?? "")).trim(),
          extraText: decode(String(p.excerpt?.rendered ?? "").replace(/<[^>]+>/g, " ")),
          // The pages themselves redirect to another host; the API carries the same content.
          html: `<title>${p.yoast_head_json?.title ?? ""}</title><meta name="description" content="${String(
            p.yoast_head_json?.description ?? "",
          ).replace(/"/g, "&quot;")}"><meta property="og:image" content="${
            p.yoast_head_json?.og_image?.[0]?.url ?? ""
          }">${p.content?.rendered ?? ""}`,
        });
      }
      if (items.length < 100) break;
    }
    return out;
  },
});

const beyond = siteAdapter({
  key: "beyond",
  name: "Beyond Developments",
  prefix: "DXB-BYD",
  short: "Beyond",
  host: /beyonddevelopments\.ae/,
  async list() {
    const urls = locs(await text("https://beyonddevelopments.ae/sitemap.xml"));
    return [...new Set(urls.filter((u) => /\/Projects\/[^/]+$/i.test(u)).map((u) => `${u}/`))];
  },
});

// Sobha blocks automated visitors: its projects are kept by hand in sobha.json.
const sobha = {
  key: "sobha",
  name: "Sobha Realty",
  prefix: "DXB-SBH",
  async list() {
    return JSON.parse(readFileSync(new URL("./sobha.json", import.meta.url), "utf8")).projects;
  },
  async read(p) {
    return {
      ...p,
      url: "https://www.sobharealty.com",
      available: null,
      sizes: null,
      minSqft: null,
      paymentPlan: null,
      images: [],
      lat: null,
      lng: null,
    };
  },
  onSale: () => true,
};

const DEVELOPERS = [emaar, ellington, damac, binghatti, samana, imtiaz, danube, beyond, sobha].filter((d) => !ONLY || ONLY.split(",").includes(d.key));
const all = [];
for (const dev of DEVELOPERS) {
  const list = (await dev.list()).slice(0, LIMIT);
  console.log(`${dev.name}: ${list.length} project pages`);
  const read = await pool(list, 4, async (entry) => {
    try {
      return await dev.read(entry);
    } catch (err) {
      console.warn(`  skipped ${entry.link ?? entry}: ${err.message}`);
      return null;
    }
  });
  const ok = read.filter(Boolean);
  const onSale = ok.filter(dev.onSale);
  console.log(`  read ${ok.length}, on sale ${onSale.length}`);
  all.push(...onSale.map((p) => item(dev, p)));
}
mkdirSync(new URL("./data/", import.meta.url), { recursive: true });
writeFileSync(new URL("./data/projects.json", import.meta.url), JSON.stringify(all, null, 1));
console.log(`Done: ${all.length} projects → data/projects.json`);
