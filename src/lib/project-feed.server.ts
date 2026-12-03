/**
 * XML feed of the available units of our own projects, for partner agents (Kyero v3, the
 * format Spanish portals and agency software read): /feeds/iconic.xml, /feeds/pure-sea.xml, …
 * Built from the PMS on every request (cached 15 minutes), so sold or new units show up by
 * themselves. Only units "available" (and "option" when asked with ?option=1).
 *
 * Everything the PMS has goes in: all photos, floor plans (also as images), video and virtual
 * tour, price, every surface, energy rating, features, distances, delivery date, the unit's own
 * texts in every language (else the project's), and the project's photos and text. Fields
 * Kyero has no element for (plans, videos, delivery …) are extra elements; readers that do not
 * know them skip them.
 */
import { projectPath, type Locale } from "@/i18n";
import {
  photoUrl,
  siteProject,
  siteProjects,
  unitDetails,
  type SiteProjectDetail,
} from "./projects.server";
import { memo } from "./memo.server";

const SITE = "https://gold-estates.com";
// Feed language tag, site locale, text locale in the PMS.
const LANGS: Array<[string, Locale, string]> = [
  ["en", "en", "en"],
  ["nl", "nl", "nl"],
  ["es", "es", "es"],
  ["de", "de", "de"],
  ["fr", "fr", "fr"],
  ["pl", "pl", "pl"],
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
    .replace(/<br\s*\/?>/gi, "\n")
    .replace(/<[^>]+>/g, " ")
    .replace(/&nbsp;/g, " ")
    .replace(/&amp;/g, "&")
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
const num = (v: unknown) => (v == null || v === "" ? "" : Math.round(Number(v)));
const el = (tag: string, v: unknown) =>
  v == null || v === "" ? "" : `<${tag}>${esc(v)}</${tag}>\n`;
const yes = (v: unknown) =>
  v === true || (typeof v === "string" && /^(s[ií]|yes|ja|true|1|priv|comun|com[uú]n)/i.test(v))
    ? 1
    : v == null || v === ""
      ? ""
      : 0;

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
    // In the order of our numbering (GE-ICO_2 - 4.01, 4.02 …), as on the project page.
    const units = base.units
      .filter((u) => u.status === "available" || (u.status === "option" && withOption))
      .sort((a, b) =>
        (a.number ?? a.reference).localeCompare(b.number ?? b.reference, "en", {
          numeric: true,
          sensitivity: "base",
        }),
      );
    const details = await unitDetails(units.map((u) => ({ id: u.id, reference: u.reference })));
    for (const u of units) {
      const d = details.get(u.id);
      const row = d?.row ?? {};
      const plans = d?.plans ?? [];
      const images = [
        ...new Set(
          [
            ...(d?.photos ?? []),
            photoUrl(u.image),
            ...plans.map((x) => x.url),
            ...projectImages,
          ].filter((x): x is string => !!x),
        ),
      ];
      const desc = LANGS.map(([tag, code, textLocale]) => {
        const own = d?.texts[textLocale] ?? (textLocale === "nl" ? d?.texts["nl-be"] : undefined);
        const proj = per.get(code);
        const head = `${u.number ? `${u.number} · ` : ""}${own?.title ?? proj?.title ?? base.title}`;
        const body = own?.description ? plain(own.description) : plain(proj?.content);
        const about =
          own?.description && proj?.content ? `\n\n${proj.title}\n${plain(proj.content)}` : "";
        if (!body && !about) return "";
        return `<${tag}>${esc(`${head}\n\n${body}${about}`.slice(0, 60000))}</${tag}>`;
      }).join("");
      const titles = LANGS.map(([tag, , textLocale]) => {
        const t = d?.texts[textLocale]?.title;
        return t ? `<${tag}>${esc(t)}</${tag}>` : "";
      }).join("");
      const urls = LANGS.map(([tag, code]) => {
        const slug = base.slug_i18n?.[code] ?? base.slug;
        return `<${tag}>${esc(`${SITE}${projectPath(code, slug)}`)}</${tag}>`;
      }).join("");
      const features = (d?.features ?? [])
        .map((f) => f["en"] ?? f["nl"] ?? Object.values(f)[0])
        .filter(Boolean);
      const lat = row["lat"] ?? base.lat;
      const lng = row["lng"] ?? base.lng;
      const updated = new Date(String(row["updated_at"] ?? new Date().toISOString()));
      const country =
        (base.country_code ?? "es").toUpperCase() === "ES" ? "Spain" : (base.country_code ?? "");
      props.push(
        [
          "<property>",
          el("id", u.id),
          el("date", updated.toISOString().slice(0, 19).replace("T", " ")),
          // Units of our projects are known by our numbering (GE-ICO_3 - 6.01).
          el("ref", u.number ?? u.reference),
          el("unit_number", u.number),
          el("price", num(u.price ?? row["price"])),
          "<currency>EUR</currency>",
          "<price_freq>sale</price_freq>",
          "<new_build>1</new_build>",
          el("type", KYERO_TYPE[u.type_code ?? ""] ?? u.type_code ?? "apartment"),
          el("town", row["town"] ?? base.town),
          el("province", row["province"] ?? base.province),
          el("country", country),
          lat && lng
            ? `<location><latitude>${lat}</latitude><longitude>${lng}</longitude></location>`
            : "",
          el("location_detail", row["area"]),
          el("beds", u.bedrooms ?? row["bedrooms"]),
          el("baths", u.bathrooms ?? row["bathrooms"]),
          el("pool", yes(row["pool"])),
          `<surface_area>${el("built", num(u.built_m2 ?? row["built_m2"]))}${el("plot", num(row["plot_m2"]))}</surface_area>`,
          row["energy_consumption"] || row["energy_emissions"]
            ? `<energy_rating>${el("consumption", row["energy_consumption"])}${el("emissions", row["energy_emissions"])}</energy_rating>`
            : "",
          `<url>${urls}</url>`,
          titles ? `<title>${titles}</title>` : "",
          `<desc>${desc}</desc>`,
          features.length
            ? `<features>${features.map((f) => `<feature>${esc(f)}</feature>`).join("")}</features>`
            : "",
          `<images>${images.map((src, i) => `<image id="${i + 1}"><url>${esc(src)}</url></image>`).join("")}</images>`,
          plans.length
            ? `<plans>${plans
                .map(
                  (x, i) =>
                    `<plan id="${i + 1}"><url>${esc(x.url)}</url>${x.title ? `<title>${esc(x.title)}</title>` : ""}</plan>`,
                )
                .join("")}</plans>`
            : "",
          el("video_url", row["video_url"]),
          el("virtual_tour_url", row["tour_url"]),
          el("status", u.status),
          el("development", base.title),
          el("floor", u.floor ?? row["floor"]),
          el("useful_area", num(row["useful_m2"])),
          el("terrace_area", num(u.terrace_m2 ?? row["terrace_m2"])),
          el("solarium_area", num(u.solarium_m2 ?? row["solarium_m2"])),
          el("garden_area", num(row["garden_m2"])),
          el("parking", row["parking"]),
          el("delivery_date", row["delivery_date"]),
          el("year_built", row["year_built"]),
          el("distance_beach_m", row["distance_beach_m"]),
          el("distance_golf_m", row["distance_golf_m"]),
          el("distance_airport_m", row["distance_airport_m"]),
          "</property>",
        ]
          .filter(Boolean)
          .join("\n"),
      );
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
