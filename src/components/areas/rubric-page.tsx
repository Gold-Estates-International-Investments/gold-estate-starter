import { Link } from "@tanstack/react-router";
import { Talk } from "@/components/home/sections";
import { Icon } from "@/components/icons";
import { dictionaries, localeHome, useI18n, type Locale } from "@/i18n";
import { areasPath, regionPath, townPath, type Region } from "@/lib/areas";
import { partnerPath } from "@/lib/partner-paths";
import {
  MIN_GUIDES,
  placePath,
  rubricPath,
  rubricTitle,
  rubricWords,
  type Rubric,
} from "@/lib/rubrics";
import type { GuidePlace, RubricPageData } from "@/lib/rubrics.server";
import { breadcrumbLd, jsonLd, languageLinks, shareMeta, SITE_ORIGIN } from "@/lib/seo";

/**
 * Guide pages per town (src/lib/rubrics.ts): "Hotels in Calpe", "Advocaten in Estepona", …
 * A list of places from public data with a free Wikimedia Commons photo (maker and licence
 * under it) or a neutral tile; our own partner pages first. Links back to the town and to the
 * other guide pages of the town.
 */

const SCHEMA: Record<Rubric, string> = {
  hotel: "Hotel",
  restaurant: "Restaurant",
  attractie: "TouristAttraction",
  notaris: "Notary",
  advocaat: "LegalService",
};

export function rubricHead(code: Locale, r: Region, town: string, d: RubricPageData | null) {
  if (!d) return { meta: [{ title: "Gold Estates" }, { name: "robots", content: "noindex" }] };
  const t = dictionaries[code].areas;
  const w = rubricWords(code);
  const title = rubricTitle(code, d.rubric, town);
  const description = w.lead(d.places.length, town).slice(0, 155);
  const path = rubricPath(code, r, town, d.rubric);
  const image = d.places.find((p) => p.image_url)?.image_url ?? null;
  return {
    meta: [
      { title: `${title} | Gold Estates` },
      { name: "description", content: description },
      // Bruno, 14 Dec 2026: a list of names and addresses adds nothing for Google or AI.
      // Indexed (and in the sitemap) only once enough places have a real page of their own.
      ...(d.places.filter((p) => p.guide_slug).length >= MIN_GUIDES
        ? []
        : [{ name: "robots", content: "noindex, follow" }]),
      ...shareMeta({ code, title, description, path, image }),
    ],
    links: languageLinks(code, (c) => rubricPath(c, r, town, d.rubric)),
    scripts: [
      jsonLd(
        breadcrumbLd([
          { name: t.home, path: localeHome(code) },
          { name: t.regions, path: areasPath(code) },
          { name: r.name[code], path: regionPath(code, r) },
          { name: town, path: townPath(code, r, town) },
          { name: title, path },
        ]),
      ),
      jsonLd({
        "@context": "https://schema.org",
        "@type": "ItemList",
        name: title,
        url: `${SITE_ORIGIN}${path}`,
        numberOfItems: d.places.length,
        itemListElement: d.places.map((p, i) => ({
          "@type": "ListItem",
          position: i + 1,
          item: {
            "@type": SCHEMA[d.rubric],
            name: p.name,
            url: p.url,
            ...(p.address
              ? {
                  address: {
                    "@type": "PostalAddress",
                    streetAddress: p.address,
                    addressLocality: town,
                    ...(p.postcode ? { postalCode: p.postcode } : {}),
                  },
                }
              : {}),
            ...(p.phone ? { telephone: p.phone } : {}),
            ...(p.image_url ? { image: p.image_url } : {}),
          },
        })),
      }),
    ],
  };
}

/** "Leven in Calpe: Hotels (8) · Restaurants (12) · …" on the town page and the guide pages. */
export function TownRubrics({
  r,
  town,
  list,
  title,
}: {
  r: Region;
  town: string;
  list: Array<{ rubric: Rubric; places: number }>;
  title?: string;
}) {
  const { locale } = useI18n();
  const code = locale.code;
  if (!list.length) return null;
  return (
    <nav className="area-types" aria-label={title ?? rubricWords(code).living(town)}>
      <span className="label">{title ?? rubricWords(code).living(town)}</span>
      {list.map((x) => (
        <Link key={x.rubric} to={rubricPath(code, r, town, x.rubric) as never}>
          {rubricTitle(code, x.rubric, town)} <span className="num">({x.places})</span>
        </Link>
      ))}
    </nav>
  );
}

function Place({
  p,
  code,
  w,
  guide,
}: {
  p: GuidePlace;
  code: Locale;
  w: ReturnType<typeof rubricWords>;
  /** Our guide page about this place, else null. */
  guide: string | null;
}) {
  const own = guide ?? (p.slug ? partnerPath(code, p.slug) : null);
  const host = (() => {
    try {
      return new URL(p.url).hostname.replace(/^www\./, "");
    } catch {
      return null;
    }
  })();
  return (
    <li className="rubric-place">
      <figure className="rubric-photo">
        {p.image_url ? (
          <>
            <img src={p.image_url} alt={p.name} loading="lazy" decoding="async" />
            {p.image_credit && (
              <figcaption>
                {w.photo}:{" "}
                {p.image_page ? (
                  <a href={p.image_page} target="_blank" rel="noopener nofollow">
                    {p.image_credit}
                  </a>
                ) : (
                  p.image_credit
                )}
              </figcaption>
            )}
          </>
        ) : (
          <span className="rubric-tile" aria-hidden="true">
            {p.name.trim().charAt(0).toUpperCase()}
          </span>
        )}
      </figure>
      <div className="rubric-body">
        <h3>{own ? <a href={own}>{p.name}</a> : p.name}</h3>
        {p.intro && <p className="rubric-intro">{p.intro}</p>}
        {(p.address || p.postcode) && (
          <p className="rubric-addr">{[p.address, p.postcode].filter(Boolean).join(", ")}</p>
        )}
        <p className="rubric-links">
          {p.phone && (
            <a href={`tel:${p.phone.replace(/[^\d+]/g, "")}`}>
              {w.phone} {p.phone}
            </a>
          )}
          {host && (
            <a href={p.url} target="_blank" rel="noopener nofollow">
              {host}
            </a>
          )}
          {own && (
            <a href={own} className="rubric-own">
              {w.ourPage} <Icon name="arrow" />
            </a>
          )}
        </p>
      </div>
    </li>
  );
}

export function RubricView({ r, town, data }: { r: Region; town: string; data: RubricPageData }) {
  const { t, locale } = useI18n();
  const code = locale.code;
  const w = rubricWords(code);
  const title = rubricTitle(code, data.rubric, town);
  const legal = data.rubric === "notaris" || data.rubric === "advocaat";
  return (
    <>
      <main className="area-page">
        <section className="area-head wrap">
          <nav className="area-crumbs" aria-label="Breadcrumb">
            {[
              { name: t.areas.home, href: localeHome(code) },
              { name: t.areas.regions, href: areasPath(code) },
              { name: r.name[code], href: regionPath(code, r) },
              { name: town, href: townPath(code, r, town) },
              { name: title },
            ].map((it, i) => (
              <span key={it.name}>
                {i > 0 && <span aria-hidden="true"> / </span>}
                {it.href ? <Link to={it.href as never}>{it.name}</Link> : <span>{it.name}</span>}
              </span>
            ))}
          </nav>
          <h1>{title}</h1>
          <p className="area-lead">{w.lead(data.places.length, town)}</p>
          {legal && <p className="area-lead">{w.legal}</p>}
          <p className="area-actions">
            <Link className="btn btn-line" to={townPath(code, r, town) as never}>
              {w.back(town)} <Icon name="arrow" />
            </Link>
            <a className="btn btn-line" href="#talk">
              {t.areas.ask}
            </a>
          </p>
          <TownRubrics r={r} town={town} list={data.others} title={w.others} />
        </section>
        <section className="wrap" aria-label={title}>
          <ul className="rubric-list">
            {data.places.map((p) => (
              <Place
                key={`${p.name}-${p.lat ?? ""}`}
                p={p}
                code={code}
                w={w}
                guide={p.guide_slug ? placePath(code, r, town, data.rubric, p.guide_slug) : null}
              />
            ))}
          </ul>
          <p className="rubric-source">{w.source}</p>
        </section>
      </main>
      <Talk />
    </>
  );
}
