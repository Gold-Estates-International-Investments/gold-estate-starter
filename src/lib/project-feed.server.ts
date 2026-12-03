/**
 * XML feed of the available units of our own projects, for partner agents (Kyero v3, the
 * format Spanish portals and agency software read): /feeds/iconic.xml, /feeds/pure-sea.xml, …
 * Built from the PMS on every request (cached 15 minutes), so sold or new units show up by
 * themselves. Only units "available" (and "option" when asked with ?option=1).
 */
import { projectPath, type Locale } from "@/i18n";
import {
  photoUrl,
  siteProject,
  siteProjects,
  unitPhotos,
  type SiteProjectDetail,
} from "./projects.server";
import { memo } from "./memo.server";

const SITE = "https://gold-estates.com";
const LANGS: Array<[string, Locale, string]> = [
  ["en", "en", "en"],
  ["nl", "nl", "nl"],
  ["es", "es", "es"],
  ["de", "de", "de"],
  ["fr", "fr", "fr"],
];
const esc = (s: unknown) =>
  String(s ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
const plain = (html: string | null | undefined) =>
  String(html ?? "")
    .replace(/<\/(p|h[1-6]|li)>/gi, "\n")
    .replace(/<[^>]+>/g, " ")
    .replace(/&nbsp;/g, " ")
    .replace(/[ \t]+/g, " ")
    .replace(/\n\s*\n+/g, "\n\n")
    .trim();
const KYERO_TYPE: Record<string, string> = {
  apartment: "apartment",
  penthouse: "penthouse",
  villa: "villa",
  townhouse: "town house",
  bungalow: "bungalow",
  duplex: "duplex",
  studio: "studio",
};

async function build(name: string, withOption: boolean): Promise<string | null> {
  const key = name.toLowerCase().replace(/[^a-z0-9-]/g, "");
  if (!key) return null;
  const list = (await siteProjects("en")).filter(
    (p) =>
      p.slug.toLowerCase().startsWith(key) ||
      p.name
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, "-")
        .startsWith(key),
  );
  if (!list.length) return null;
  const props: string[] = [];
  for (const p of list) {
    const per = new Map<string, SiteProjectDetail>();
    for (const [, code] of LANGS) {
      const d = await siteProject(p.slug, code);
      if (d) per.set(code, d);
    }
    const base = per.get("en") ?? [...per.values()][0];
    if (!base) continue;
    const projectImages = base.images.map((i) => photoUrl(i)).filter(Boolean) as string[];
    // Every unit's own photo series (as on its property page), then the project's photos.
    const photos = await unitPhotos(base.units.map((u) => u.id));
    for (const u of base.units) {
      if (u.status === "sold" || (u.status === "option" && !withOption)) continue;
      const images = [
        ...new Set(
          [...(photos.get(u.id) ?? []), photoUrl(u.image), ...projectImages].filter(
            (x): x is string => !!x,
          ),
        ),
      ].slice(0, 30);
      const desc = LANGS.map(([tag, code]) => {
        const d = per.get(code);
        if (!d) return "";
        const intro = `${d.title}${u.floor ? ` · ${u.floor}` : ""}${u.bedrooms != null ? ` · ${u.bedrooms} bed` : ""}`;
        return `<${tag}>${esc(`${intro}\n\n${plain(d.content)}`.slice(0, 30000))}</${tag}>`;
      }).join("");
      const urls = LANGS.map(([tag, code]) => {
        const slug = base.slug_i18n?.[code] ?? base.slug;
        return `<${tag}>${esc(`${SITE}${projectPath(code, slug)}`)}</${tag}>`;
      }).join("");
      props.push(`<property>
<id>${esc(u.id)}</id>
<date>${new Date().toISOString().slice(0, 19).replace("T", " ")}</date>
<ref>${esc(u.reference)}</ref>
<price>${u.price ? Math.round(u.price) : ""}</price>
<currency>EUR</currency>
<price_freq>sale</price_freq>
<new_build>1</new_build>
<type>${esc(KYERO_TYPE[u.type_code ?? ""] ?? u.type_code ?? "apartment")}</type>
<town>${esc(base.town ?? "")}</town>
<province>${esc(base.province ?? "")}</province>
<country>${esc((base.country_code ?? "es").toUpperCase() === "ES" ? "Spain" : (base.country_code ?? ""))}</country>
${base.lat && base.lng ? `<location><latitude>${base.lat}</latitude><longitude>${base.lng}</longitude></location>` : ""}
<beds>${u.bedrooms ?? ""}</beds>
<baths>${u.bathrooms ?? ""}</baths>
<pool>1</pool>
<surface_area><built>${u.built_m2 ? Math.round(u.built_m2) : ""}</built>${u.terrace_m2 ? `<terrace>${Math.round(u.terrace_m2)}</terrace>` : ""}</surface_area>
<status>${u.status}</status>
<development>${esc(base.title)}</development>
<url>${urls}</url>
<desc>${desc}</desc>
<images>${images.map((src, i) => `<image id="${i + 1}"><url>${esc(src)}</url></image>`).join("")}</images>
</property>`);
    }
  }
  return `<?xml version="1.0" encoding="UTF-8"?>
<root>
<kyero><feed_version>3</feed_version></kyero>
${props.join("\n")}
</root>
`;
}

export function projectFeed(name: string, withOption: boolean) {
  return memo(`project-feed:${name}:${withOption}`, 15 * 60_000, () => build(name, withOption));
}
