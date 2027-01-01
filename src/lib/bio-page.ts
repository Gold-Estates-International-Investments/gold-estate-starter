/**
 * gold-estates.com/links: the page behind the link in the Instagram bio (Bruno, 1 Jan 2027),
 * instead of Linktree. Plain HTML without the site's scripts, so it opens at once in the
 * Instagram app. The posts come from src/lib/bio-page.server.ts; every link carries its own
 * utm codes, so visits and leads are counted per post (sp-…) and per button (bio-…).
 */
import { contact, socialProfiles } from "@/data/gold-estates";
import { guidesPath, listingsPath, localePrefix, projectsPath } from "@/i18n";
import { PHOTO_WIDTHS, resized } from "@/lib/photo";

const SITE = "https://gold-estates.com";

export interface BioPost {
  kind: string;
  title: string;
  link: string;
  image: string | null;
}

const esc = (s: string) =>
  s
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");

/** "Zeker kopen op plan in Spanje: eigendom, …" → the part before the colon, unless too short. */
export function bioTitle(title: string): string {
  const head = title.split(/:\s/)[0]!.trim();
  return head.length >= 20 ? head : title.trim();
}

/** Only links to our own site are shown. */
export const ownLink = (link: string | null): link is string =>
  !!link && link.startsWith(`${SITE}/`);

const button = (path: string, name: string) =>
  `${SITE}${path}?utm_source=instagram&utm_medium=social&utm_campaign=bio-${name}`;

const CTA: Record<string, string> = {
  guide: "Download de gratis gids",
  article: "Lees het artikel",
  property: "Bekijk de woning",
  carousel: "Bekijk de woning",
};

function photo(src: string | null, width: number): string {
  if (!src) return "";
  // The resizing service fails: the original photo (as in src/lib/photo.ts).
  return `<img src="${esc(resized(src, width))}" data-o="${esc(src)}" onerror="this.onerror=null;this.src=this.dataset.o" alt="">`;
}

export function bioPage(posts: BioPost[]): string {
  const [first, ...rest] = posts;
  const news = first
    ? `<h2>Uit onze laatste posts</h2>
<a class="new" href="${esc(first.link)}">${photo(first.image, PHOTO_WIDTHS.md)}<div><b>${esc(bioTitle(first.title))}</b><span class="cta">${CTA[first.kind] ?? "Lees meer"}</span></div></a>
${rest
  .map(
    (p) =>
      `<a class="row" href="${esc(p.link)}">${photo(p.image, PHOTO_WIDTHS.sm)}<b>${esc(bioTitle(p.title))}</b></a>`,
  )
  .join("\n")}`
    : "";
  const whatsapp = `https://wa.me/${contact.botWhatsapp}?text=${encodeURIComponent("Hallo, ik volg jullie op Instagram en heb een vraag.")}`;
  const buttons: Array<[string, string]> = [
    ["Vertel ons wat je zoekt", button("/nl/vragenlijst/costa-blanca-noord", "aanmelden")],
    ["Bekijk ons aanbod", button(listingsPath("nl"), "aanbod")],
    ["Onze projecten", button(projectsPath("nl"), "projecten")],
    ["Alle gratis gidsen", button(guidesPath("nl"), "gidsen")],
    ["Stel je vraag via WhatsApp", whatsapp],
  ];
  const profiles: Array<[string, string]> = [
    ["Website", button(localePrefix("nl") || "/", "website")],
    ...socialProfiles
      .filter((p) => p.name === "Facebook" || p.name === "LinkedIn")
      .map((p): [string, string] => [p.name, p.url]),
    ["YouTube", "https://www.youtube.com/@GoldEstates"],
  ];
  return `<!doctype html>
<html lang="nl">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<meta name="robots" content="noindex">
<title>Gold Estates | International Investments</title>
<meta name="description" content="Jouw woning in Spanje of Dubai, met begeleiding in je eigen taal.">
<meta property="og:title" content="Gold Estates | International Investments">
<meta property="og:description" content="Jouw woning in Spanje of Dubai, met begeleiding in je eigen taal.">
<meta property="og:image" content="${SITE}/assets/spain-cove.jpg">
<link rel="icon" href="/favicon.svg" type="image/svg+xml">
<style>
@font-face{font-family:"Open Sans";src:url(/fonts/open-sans-normal-latin.woff2) format("woff2");font-weight:300 800;font-display:swap}
*{box-sizing:border-box;margin:0}
body{font-family:"Open Sans",sans-serif;background:#f6f5f2;color:#111214}
.page{max-width:480px;margin:auto}
a{color:inherit;text-decoration:none}
a:focus-visible{outline:3px solid #111214;outline-offset:3px}
header{color:#fff;padding:44px 24px 34px;text-align:center;background:#0e0f11 linear-gradient(#0e0f1166,#0e0f11d9);background-image:linear-gradient(#0e0f1166,#0e0f11d9),url(/assets/spain-cove-800.webp);background-size:cover;background-position:center}
header img{width:210px;height:auto}
header p{margin-top:16px;font-size:16px;line-height:1.5}
main{padding:26px 20px 34px}
h2{font-size:18px;font-weight:700;margin-bottom:14px}
.new,.row{background:#fff;border-radius:14px;overflow:hidden;margin-bottom:12px}
.new{display:block}
.new img{display:block;width:100%;height:170px;object-fit:cover}
.new div{padding:16px 18px 18px}
b{display:block;font-size:17px;line-height:1.35;font-weight:700}
.cta{display:block;margin-top:12px;background:#b6a46e;border-radius:99px;padding:13px;text-align:center;font-weight:700;font-size:15px}
.row{display:flex;align-items:center;gap:14px;min-height:88px}
.row img{width:96px;height:88px;object-fit:cover;flex:none}
.row b{font-size:15px;padding:10px 14px 10px 0}
.row b:first-child{padding-left:18px}
nav{margin-top:30px}
nav a{display:flex;align-items:center;justify-content:center;min-height:54px;border-radius:99px;background:#111214;color:#fff;font-weight:600;font-size:16px;margin-bottom:11px}
nav a:first-child{background:#b6a46e;color:#111214;font-weight:700}
footer{text-align:center;font-size:14px;color:#55524a;padding-top:10px}
footer a{display:inline-block;padding:10px 9px;text-decoration:underline;text-underline-offset:3px}
</style>
</head>
<body>
<div class="page">
<header><img src="/assets/logo-negative.svg" alt="Gold Estates | International Investments"><p>Jouw woning in Spanje of Dubai,<br>met begeleiding in je eigen taal.</p></header>
<main>
${news}
<nav aria-label="Snel naar">${buttons.map(([label, href]) => `<a href="${esc(href)}">${label}</a>`).join("")}</nav>
<footer>${profiles.map(([label, href]) => `<a href="${esc(href)}">${label}</a>`).join("")}</footer>
</main>
</div>
</body>
</html>
`;
}
