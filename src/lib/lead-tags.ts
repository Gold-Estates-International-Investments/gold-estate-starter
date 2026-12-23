/**
 * Tags for a website lead in HighLevel, so contacts can be filtered and workflows started:
 *   website-lead                      every lead
 *   form-contact / form-viewing / form-favorites
 *   lang-nl-be, lang-fr, …            site language
 *   interest-spain / interest-dubai / interest-spain-dubai
 *   country-be, country-nl, …         visitor's country (Cloudflare, from the IP; the IP itself
 *                                     is never sent)
 *   page-home / page-property / page-project / page-guide / page-blog / page-listings / page-other
 *   source-google / source-facebook / source-instagram / source-linkedin / source-bing /
 *   source-youtube / source-ai (ChatGPT, Perplexity, …) / source-email / source-other / source-direct
 *   utm-source-…, utm-medium-…, utm-campaign-…   when the visit came from a campaign link
 */
const clean = (s: string) =>
  s
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "")
    .slice(0, 40);

const INTEREST: Record<string, string> = { es: "spain", ae: "dubai", both: "spain-dubai" };

/** Page type from the path, in any site language. */
function pageType(path: string): string {
  const parts = path.split("/").filter(Boolean);
  const lang = /^(nl|nl-be|en|fr|fr-be|es|pl|de)$/.test(parts[0] ?? "") ? parts.shift() : null;
  void lang;
  const [first, second] = parts;
  if (!first) return "home";
  if (first === "blog") return "blog";
  if (/^(guides|gidsen|guias|ratgeber|poradniki)$/.test(first)) return "guide";
  if (/^(projects|projecten|projets|proyectos|projekte|projekty)$/.test(first))
    return second ? "project" : "projects";
  if (second) return "property";
  return "listings";
}

/** Readable names of the sources above and of utm_source values, for the PMS and the CRM note. */
const SOURCE_NAMES: Record<string, string> = {
  google: "Google",
  bing: "Bing",
  ai: "AI-assistent",
  facebook: "Facebook",
  fb: "Facebook",
  instagram: "Instagram",
  ig: "Instagram",
  meta: "Meta",
  youtube: "YouTube",
  linkedin: "LinkedIn",
  tiktok: "TikTok",
  email: "E-mail",
  direct: "Direct",
  other: "Andere site",
  campaign: "Campagne",
};

/** "youtube" → "YouTube"; an unknown source stays as it is, an empty one gives "". */
export function sourceName(source: string | null | undefined): string {
  const s = (source ?? "").trim();
  return SOURCE_NAMES[s.toLowerCase()] ?? s;
}

function source(referrer: string): string {
  const h = referrer.toLowerCase();
  if (!h) return "direct";
  if (/(^|\.)(youtube\.|youtu\.be)/.test(h)) return "youtube";
  if (/google\./.test(h)) return "google";
  if (/facebook\.|fb\.com|messenger/.test(h)) return "facebook";
  if (/instagram\./.test(h)) return "instagram";
  if (/linkedin\./.test(h)) return "linkedin";
  if (/bing\.|duckduckgo|yahoo|ecosia/.test(h)) return "bing";
  if (/chatgpt|openai|perplexity|claude\.ai|gemini|copilot/.test(h)) return "ai";
  if (/mail\.|outlook|gmail/.test(h)) return "email";
  return "other";
}

export function leadTags(input: {
  form: string;
  language: string;
  interest: string;
  country?: string | null | undefined;
  page?: string | undefined;
  referrer?: string | undefined;
  utm_source?: string | undefined;
  utm_medium?: string | undefined;
  utm_campaign?: string | undefined;
}): string[] {
  const tags = [
    `form-${clean(input.form) || "contact"}`,
    `lang-${clean(input.language) || "en"}`,
    `interest-${INTEREST[input.interest] ?? "spain-dubai"}`,
  ];
  const country = (input.country ?? "").toLowerCase();
  if (/^[a-z]{2}$/.test(country) && country !== "xx" && country !== "t1")
    tags.push(`country-${country}`);
  if (input.page) tags.push(`page-${pageType(input.page)}`);
  tags.push(`source-${input.utm_source ? "campaign" : source(input.referrer ?? "")}`);
  for (const k of ["utm_source", "utm_medium", "utm_campaign"] as const) {
    const v = clean(input[k] ?? "");
    if (v) tags.push(`${k.replace("_", "-")}-${v}`);
  }
  return [...new Set(tags)];
}

interface VisitSource {
  referrer?: string | undefined;
  utm_source?: string | undefined;
  utm_medium?: string | undefined;
  utm_campaign?: string | undefined;
}

/**
 * The journey (src/lib/xms-journey.ts) remembers the visitor's FIRST source. When this visit
 * came through a tagged link, that link is where the lead comes from: someone who once saw a
 * Facebook ad and now clicks through from YouTube is a YouTube lead in WhatsApp and GOAT too.
 */
export function withVisitSource<J extends VisitSource>(
  journey: J | undefined,
  visit: VisitSource & { fbclid?: string | undefined },
): J | VisitSource | undefined {
  if (!visit.utm_source && !visit.utm_campaign && !visit.fbclid) return journey;
  return {
    ...journey,
    referrer: visit.referrer || undefined,
    utm_source: visit.utm_source || undefined,
    utm_medium: visit.utm_medium || undefined,
    utm_campaign: visit.utm_campaign || undefined,
  };
}
