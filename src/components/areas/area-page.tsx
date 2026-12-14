import { Link } from "@tanstack/react-router";
import { PlacesNear } from "@/components/listings/places-near";
import { ListingGrid } from "@/components/home/results";
import { Talk } from "@/components/home/sections";
import { Icon } from "@/components/icons";
import { dictionaries, listingsPath, localeHome, useI18n, type Locale } from "@/i18n";
import {
  areasPath,
  REGIONS,
  regionPath,
  townPath,
  typePath,
  type AreaType,
  type Region,
} from "@/lib/areas";
import type {
  AreaFigures,
  AreasOverview,
  RegionPageData,
  TownPageData,
  TypePageData,
} from "@/lib/areas.server";
import { breadcrumbLd, jsonLd, languageLinks, shareMeta, SITE_ORIGIN } from "@/lib/seo";
import type { AreaBlocks } from "@/lib/area-blocks";
import { AREA_LABELS } from "./area-labels";
import { TownRubrics } from "./rubric-page";
import type { Rubric } from "@/lib/rubrics";

/**
 * Region and town pages: /nl-be/regios, /nl-be/regios/costa-blanca-noord,
 * /nl-be/regios/costa-blanca-noord/javea. Title with the search phrase ("Nieuwbouw en woningen
 * te koop in Jávea"), a written introduction, live figures and homes from the PMS, the towns
 * of the region or the towns nearby, and the contact form. Town pages add the market block
 * (live medians per kind of home, db/pms/089 area_market), the approved editorial blocks
 * (location, getting there, advantages, good to know, suited for, questions; PMS → Gemeenten)
 * and schema.org Place and FAQPage data.
 */

const price = (code: Locale, n: number) =>
  new Intl.NumberFormat(localeIntl(code), {
    style: "currency",
    currency: "EUR",
    maximumFractionDigits: 0,
  }).format(n);
const localeIntl = (code: Locale) =>
  ({
    nl: "nl-NL",
    "nl-be": "nl-BE",
    en: "en-GB",
    fr: "fr-FR",
    "fr-be": "fr-BE",
    es: "es-ES",
    pl: "pl-PL",
    de: "de-DE",
  })[code];

// ---- head ---------------------------------------------------------------------------------

export function areasHead(code: Locale) {
  const t = dictionaries[code].areas;
  const path = areasPath(code);
  return {
    meta: [
      { title: `${t.overviewTitle} | Gold Estates` },
      { name: "description", content: t.overviewIntro },
      ...shareMeta({ code, title: t.overviewTitle, description: t.overviewIntro, path }),
    ],
    links: languageLinks(code, areasPath),
  };
}

export function regionHead(code: Locale, r: Region, d: RegionPageData | null) {
  const t = dictionaries[code].areas;
  const title = r.city ? t.cityTitle(r.name[code]) : t.regionTitle(r.name[code]);
  const description = d?.text?.metaDescription ?? t.overviewIntro;
  const path = regionPath(code, r);
  return {
    meta: [
      { title: `${title} | Gold Estates` },
      { name: "description", content: description },
      ...shareMeta({ code, title, description, path, image: d?.homes[0]?.img ?? null }),
    ],
    links: languageLinks(code, (c) => regionPath(c, r)),
    scripts: [
      jsonLd(
        breadcrumbLd([
          { name: t.home, path: localeHome(code) },
          { name: t.regions, path: areasPath(code) },
          { name: r.name[code], path },
        ]),
      ),
    ],
  };
}

export function townHead(code: Locale, r: Region, d: TownPageData | null) {
  const t = dictionaries[code].areas;
  if (!d) return { meta: [{ title: "Gold Estates" }, { name: "robots", content: "noindex" }] };
  const title = t.townTitle(d.name);
  const description = d.text?.metaDescription ?? t.overviewIntro;
  const path = townPath(code, r, d.name);
  return {
    meta: [
      { title: `${title} | Gold Estates` },
      { name: "description", content: description },
      ...shareMeta({ code, title, description, path, image: d.homes[0]?.img ?? null }),
    ],
    links: languageLinks(code, (c) => townPath(c, r, d.name)),
    scripts: [
      jsonLd(
        breadcrumbLd([
          { name: t.home, path: localeHome(code) },
          { name: t.regions, path: areasPath(code) },
          { name: r.name[code], path: regionPath(code, r) },
          { name: d.name, path },
        ]),
      ),
      jsonLd(placeLd(code, r, d, path, description)),
      ...(d.blocks?.faq.length ? [jsonLd(faqLd(d.blocks))] : []),
    ],
  };
}

/** The town as a schema.org Place: centre point, region, and the market figures as text. */
function placeLd(code: Locale, r: Region, d: TownPageData, path: string, description: string) {
  const l = AREA_LABELS[code];
  const m = d.market;
  const facts = m
    ? l.summary(
        m.homes,
        m.median_price ? price(code, m.median_price) : null,
        m.median_m2 ? price(code, m.median_m2) : null,
      )
    : null;
  return {
    "@context": "https://schema.org",
    "@type": "Place",
    "@id": `${SITE_ORIGIN}${path}#place`,
    name: d.name,
    url: `${SITE_ORIGIN}${path}`,
    description: facts ? `${description.replace(/[.!?]?\s*$/, ".")} ${facts}` : description,
    ...(d.geo
      ? {
          geo: {
            "@type": "GeoCoordinates",
            latitude: Number(d.geo.lat.toFixed(5)),
            longitude: Number(d.geo.lng.toFixed(5)),
          },
        }
      : {}),
    containedInPlace: {
      "@type": r.city ? "City" : "AdministrativeArea",
      name: r.name[code],
      url: `${SITE_ORIGIN}${regionPath(code, r)}`,
      ...(r.country === "ae"
        ? { containedInPlace: { "@type": "Country", name: "United Arab Emirates" } }
        : { containedInPlace: { "@type": "Country", name: "Spain" } }),
    },
  };
}

const faqLd = (b: AreaBlocks) => ({
  "@context": "https://schema.org",
  "@type": "FAQPage",
  mainEntity: b.faq.map((f) => ({
    "@type": "Question",
    name: f.q,
    acceptedAnswer: { "@type": "Answer", text: f.a },
  })),
});

const typeTitle = (code: Locale, type: AreaType, name: string) => {
  const a = dictionaries[code].areas;
  return type === "villa"
    ? a.villaTitle(name)
    : type === "penthouse"
      ? a.penthouseTitle(name)
      : a.apartmentTitle(name);
};
const typeKind = (code: Locale, type: AreaType) => {
  const a = dictionaries[code].areas;
  return type === "villa" ? a.villaKind : type === "penthouse" ? a.penthouseKind : a.apartmentKind;
};

export function typeHead(code: Locale, r: Region, d: TypePageData | null) {
  const t = dictionaries[code].areas;
  if (!d) return { meta: [{ title: "Gold Estates" }, { name: "robots", content: "noindex" }] };
  const title = typeTitle(code, d.type, d.name);
  const description = t.typeIntro(typeKind(code, d.type), d.name).slice(0, 155);
  const path = typePath(code, r, d.name, d.type);
  return {
    meta: [
      { title: `${title} | Gold Estates` },
      { name: "description", content: description },
      ...shareMeta({ code, title, description, path, image: d.homes[0]?.img ?? null }),
    ],
    links: languageLinks(code, (c) => typePath(c, r, d.name, d.type)),
    scripts: [
      jsonLd(
        breadcrumbLd([
          { name: t.home, path: localeHome(code) },
          { name: t.regions, path: areasPath(code) },
          { name: r.name[code], path: regionPath(code, r) },
          { name: d.name, path: townPath(code, r, d.name) },
          { name: title, path },
        ]),
      ),
    ],
  };
}

// ---- parts --------------------------------------------------------------------------------

function Crumbs({ items }: { items: Array<{ name: string; href?: string }> }) {
  return (
    <nav className="area-crumbs" aria-label="Breadcrumb">
      {items.map((it, i) => (
        <span key={it.name}>
          {i > 0 && <span aria-hidden="true"> / </span>}
          {it.href ? <Link to={it.href as never}>{it.name}</Link> : <span>{it.name}</span>}
        </span>
      ))}
    </nav>
  );
}

function Figures({ f }: { f: AreaFigures }) {
  const { t, locale } = useI18n();
  const types = (["apartment", "penthouse", "villa"] as const).filter((k) => f.types[k]);
  return (
    <p className="area-figures">
      <strong className="num">{t.areas.homes(f.homes)}</strong>
      {f.fromPrice ? <span> · {t.areas.from(price(locale.code, f.fromPrice))}</span> : null}
      {types.length > 0 && <span> · {types.map((k) => t.areas[k]).join(", ")}</span>}
    </p>
  );
}

function Intro({ html }: { html: string | undefined }) {
  // Written by us (src/data/areas), only <p> paragraphs.
  return html ? (
    <div className="area-intro ge-prose" dangerouslySetInnerHTML={{ __html: html }} />
  ) : null;
}

const pct = (n: number, of: number) => Math.round((100 * n) / Math.max(1, of));

/**
 * "De markt in Finestrat": the homes for sale now, per kind of home (median price, cheapest,
 * median per m²) and what share has sea views, a pool, is near the beach and is new build.
 * Only figures that exist: kinds with too few homes, a share of 0 (often missing data) and
 * beach distances known for too few homes are left out.
 */
function MarketBlock({ data }: { data: TownPageData }) {
  const { locale } = useI18n();
  const code = locale.code;
  const m = data.market;
  if (!m) return null;
  const l = AREA_LABELS[code];
  const rows = m.types.filter((t) => t.homes >= 3);
  const shares: Array<[number, string]> = [];
  if (m.sea_view > 0) shares.push([pct(m.sea_view, m.homes), l.seaView]);
  if (m.beach_1km > 0 && m.beach_known >= Math.max(5, 0.8 * m.homes))
    shares.push([pct(m.beach_1km, m.beach_known), l.beach]);
  if (m.pool > 0) shares.push([pct(m.pool, m.homes), l.pool]);
  const split = m.new_build + m.resale;
  return (
    <section className="wrap area-market" aria-labelledby="area-market-title">
      <h2 id="area-market-title">{l.marketTitle(data.name)}</h2>
      <p className="area-market-lead">{l.marketLead(m.homes, data.name)}</p>
      <div className="area-market-grid">
        <div className="area-market-table">
          <table>
            <thead>
              <tr>
                <th scope="col">{l.kind}</th>
                <th scope="col" className="num">
                  {l.homes}
                </th>
                <th scope="col" className="num">
                  {l.median}
                </th>
                <th scope="col" className="num area-market-from">
                  {l.from}
                </th>
                <th scope="col" className="num">
                  {l.perM2}
                </th>
              </tr>
            </thead>
            <tbody>
              {rows.map((t) => (
                <tr key={t.type}>
                  <th scope="row">{l.kinds[t.type]}</th>
                  <td className="num">{t.homes}</td>
                  <td className="num">{price(code, t.median_price)}</td>
                  <td className="num area-market-from">{price(code, t.from_price)}</td>
                  <td className="num">{t.median_m2 ? price(code, t.median_m2) : "–"}</td>
                </tr>
              ))}
            </tbody>
            {rows.length !== 1 && (
              <tfoot>
                <tr>
                  <th scope="row">{l.all}</th>
                  <td className="num">{m.homes}</td>
                  <td className="num">{m.median_price ? price(code, m.median_price) : "–"}</td>
                  <td className="num area-market-from">
                    {m.types.length
                      ? price(code, Math.min(...m.types.map((t) => t.from_price)))
                      : "–"}
                  </td>
                  <td className="num">
                    {m.median_m2 && m.n_m2 >= 3 ? price(code, m.median_m2) : "–"}
                  </td>
                </tr>
              </tfoot>
            )}
          </table>
        </div>
        {(shares.length > 0 || split > 0) && (
          <dl className="area-market-shares">
            {shares.map(([n, label]) => (
              <div key={label}>
                <dt className="num">{n}%</dt>
                <dd>{label}</dd>
              </div>
            ))}
            {split > 0 && (
              <div className="area-market-split">
                <dt className="num">{pct(m.new_build, split)}%</dt>
                <dd>
                  {l.newBuild}
                  {m.resale > 0 && (
                    <>
                      {" · "}
                      <span className="num">{pct(m.resale, split)}%</span> {l.resale}
                    </>
                  )}
                </dd>
                <span className="area-market-bar" aria-hidden="true">
                  <span style={{ width: `${pct(m.new_build, split)}%` }} />
                </span>
              </div>
            )}
          </dl>
        )}
      </div>
      <p className="area-market-note">{l.marketNote}</p>
    </section>
  );
}

/** The approved editorial blocks: location, getting there, advantages, good to know, for whom. */
function Editorial({ name, b }: { name: string; b: AreaBlocks | null }) {
  const { locale } = useI18n();
  if (!b) return null;
  const l = AREA_LABELS[locale.code];
  const list = (items: string[]) => (
    <ul>
      {items.map((x, i) => (
        <li key={i}>{x}</li>
      ))}
    </ul>
  );
  return (
    <section className="wrap area-story" aria-label={l.location(name)}>
      {b.location.length > 0 && (
        <div className="area-story-part">
          <h2>{l.location(name)}</h2>
          {b.location.map((p, i) => (
            <p key={i}>{p}</p>
          ))}
        </div>
      )}
      {b.access.length > 0 && (
        <div className="area-story-part">
          <h2>{l.access}</h2>
          {b.access.map((p, i) => (
            <p key={i}>{p}</p>
          ))}
        </div>
      )}
      {(b.advantages.length > 0 || b.watchouts.length > 0) && (
        <div className="area-story-pair">
          {b.advantages.length > 0 && (
            <div className="area-story-list area-story-plus">
              <h2>{l.advantages(name)}</h2>
              {list(b.advantages)}
            </div>
          )}
          {b.watchouts.length > 0 && (
            <div className="area-story-list area-story-note">
              <h2>{l.watchouts}</h2>
              {list(b.watchouts)}
            </div>
          )}
        </div>
      )}
      {(b.suited.length > 0 || b.not_suited.length > 0) && (
        <div className="area-story-pair area-story-fit">
          {b.suited.length > 0 && (
            <div className="area-story-list area-story-plus">
              <h3>{l.suited}</h3>
              {list(b.suited)}
            </div>
          )}
          {b.not_suited.length > 0 && (
            <div className="area-story-list area-story-minus">
              <h3>{l.notSuited}</h3>
              {list(b.not_suited)}
            </div>
          )}
        </div>
      )}
    </section>
  );
}

/** Questions and answers (also FAQPage data in the head). */
function TownFaq({ name, b }: { name: string; b: AreaBlocks | null }) {
  const { locale } = useI18n();
  if (!b?.faq.length) return null;
  const l = AREA_LABELS[locale.code];
  return (
    <section className="wrap area-faq" aria-labelledby="area-faq-title">
      <div className="guide-faq">
        <h2 id="area-faq-title">{l.faq(name)}</h2>
        {b.faq.map((f, i) => (
          <details key={i} className="guide-faq-item" open={i === 0}>
            <summary>{f.q}</summary>
            <div>{f.a}</div>
          </details>
        ))}
      </div>
    </section>
  );
}

/** All homes of a place in the listings (the search finds the town and its spellings). */
const searchHref = (code: Locale, q: string) => `${listingsPath(code)}?q=${encodeURIComponent(q)}`;

// ---- pages --------------------------------------------------------------------------------

export function AreasView({ data }: { data: AreasOverview }) {
  const { t, locale } = useI18n();
  const code = locale.code;
  return (
    <>
      <main className="area-page">
        <section className="area-head wrap">
          <Crumbs
            items={[{ name: t.areas.home, href: localeHome(code) }, { name: t.areas.regions }]}
          />
          <h1>{t.areas.overviewTitle}</h1>
          <p className="area-lead">{t.areas.overviewIntro}</p>
        </section>
        <section className="wrap">
          <ul className="area-regions">
            {REGIONS.map((r) => {
              const x = data.regions.find((y) => y.key === r.key);
              if (!x?.homes) return null;
              return (
                <li key={r.key}>
                  <Link to={regionPath(code, r) as never} className="area-region-card">
                    <h2>{r.name[code]}</h2>
                    <p className="num">
                      {t.areas.homes(x.homes)}
                      {x.fromPrice ? ` · ${t.areas.from(price(code, x.fromPrice))}` : ""}
                    </p>
                    {x.towns > 0 && <p>{t.areas.towns(x.towns)}</p>}
                    <Icon name="arrow" />
                  </Link>
                </li>
              );
            })}
          </ul>
        </section>
      </main>
      <Talk />
    </>
  );
}

export function RegionView({ r, data }: { r: Region; data: RegionPageData }) {
  const { t, locale } = useI18n();
  const code = locale.code;
  const name = r.name[code];
  const withPage = data.towns.filter((x) => x.page);
  return (
    <>
      <main className="area-page">
        <section className="area-head wrap">
          <Crumbs
            items={[
              { name: t.areas.home, href: localeHome(code) },
              { name: t.areas.regions, href: areasPath(code) },
              { name },
            ]}
          />
          <h1>{r.city ? t.areas.cityTitle(name) : t.areas.regionTitle(name)}</h1>
          <Figures f={data.figures} />
          <Intro html={data.text?.intro} />
        </section>
        {withPage.length > 0 && (
          <section className="wrap area-towns" aria-labelledby="area-towns-title">
            <h2 id="area-towns-title" className="label">
              {r.city ? t.areas.cityTownsIn(name) : t.areas.townsIn(name)}
            </h2>
            <ul>
              {withPage.map((x) => (
                <li key={x.slug}>
                  <Link to={townPath(code, r, x.name) as never}>
                    <span>{x.name}</span>
                    <span className="num">{x.homes}</span>
                  </Link>
                </li>
              ))}
            </ul>
          </section>
        )}
        <section className="results wrap" aria-labelledby="area-homes-title">
          <div className="results-bar">
            <h2 id="area-homes-title">{t.areas.latest(name)}</h2>
          </div>
          <ListingGrid list={data.homes} filters={null} query="" searchId={0} />
          <p className="area-more">
            <a
              className="btn btn-ink"
              href={r.city ? `${listingsPath(code)}?scope=ae` : searchHref(code, r.db)}
            >
              {r.city ? t.areas.citySeeAll(name) : t.areas.seeRegion(name)} <Icon name="arrow" />
            </a>
          </p>
        </section>
      </main>
      <Talk />
    </>
  );
}

export function TownView({
  r,
  data,
  rubrics = [],
}: {
  r: Region;
  data: TownPageData;
  /** Guide pages of the town ("Hotels in Calpe", src/lib/rubrics.ts). */
  rubrics?: Array<{ rubric: Rubric; places: number }>;
}) {
  const { t, locale } = useI18n();
  const code = locale.code;
  return (
    <>
      <main className="area-page">
        <section className="area-head wrap">
          <Crumbs
            items={[
              { name: t.areas.home, href: localeHome(code) },
              { name: t.areas.regions, href: areasPath(code) },
              { name: r.name[code], href: regionPath(code, r) },
              { name: data.name },
            ]}
          />
          <h1>{t.areas.townTitle(data.name)}</h1>
          <Figures f={data.figures} />
          <Intro html={data.text?.intro} />
          <p className="area-actions">
            {data.figures.homes > 0 && (
              <a className="btn btn-gold" href={searchHref(code, data.name)}>
                {t.areas.seeAll(data.figures.homes, data.name)} <Icon name="arrow" />
              </a>
            )}
            <a className="btn btn-line" href="#talk">
              {t.areas.ask}
            </a>
          </p>
          {data.types.length > 0 && (
            <nav className="area-types" aria-label={t.areas.typeByType}>
              <span className="label">{t.areas.typeByType}</span>
              {data.types.map((x) => (
                <Link key={x.type} to={typePath(code, r, data.name, x.type) as never}>
                  {typeTitle(code, x.type, data.name)} <span className="num">({x.homes})</span>
                </Link>
              ))}
            </nav>
          )}
          <TownRubrics r={r} town={data.name} list={rubrics} />
        </section>
        <MarketBlock data={data} />
        {data.homes.length > 0 && (
          <section className="results wrap" aria-labelledby="area-homes-title">
            <div className="results-bar">
              <h2 id="area-homes-title">{t.areas.latest(data.name)}</h2>
            </div>
            <ListingGrid list={data.homes} filters={null} query="" searchId={0} />
            {data.figures.homes > data.homes.length && (
              <p className="area-more">
                <a className="btn btn-ink" href={searchHref(code, data.name)}>
                  {t.areas.seeAll(data.figures.homes, data.name)} <Icon name="arrow" />
                </a>
              </p>
            )}
          </section>
        )}
        <Editorial name={data.name} b={data.blocks} />
        <TownFaq name={data.name} b={data.blocks} />
        {data.geo && (
          <div className="wrap">
            <PlacesNear lat={data.geo.lat} lng={data.geo.lng} locale={code} />
          </div>
        )}
        {data.nearby.length > 0 && (
          <section className="wrap area-towns" aria-labelledby="area-near-title">
            <h2 id="area-near-title" className="label">
              {t.areas.nearby}
            </h2>
            <ul>
              {data.nearby.map((x) => (
                <li key={x.slug}>
                  <Link to={townPath(code, r, x.name) as never}>
                    <span>{x.name}</span>
                    <span className="num">{x.homes}</span>
                  </Link>
                </li>
              ))}
            </ul>
            <p className="area-more">
              <Link to={regionPath(code, r) as never} className="area-region-link">
                {r.city ? t.areas.citySeeAll(r.name[code]) : t.areas.seeRegion(r.name[code])}{" "}
                <Icon name="arrow" />
              </Link>
            </p>
          </section>
        )}
      </main>
      <Talk />
    </>
  );
}

export function TypeView({ r, data }: { r: Region; data: TypePageData }) {
  const { t, locale } = useI18n();
  const code = locale.code;
  const kind = typeKind(code, data.type);
  return (
    <>
      <main className="area-page">
        <section className="area-head wrap">
          <Crumbs
            items={[
              { name: t.areas.home, href: localeHome(code) },
              { name: t.areas.regions, href: areasPath(code) },
              { name: r.name[code], href: regionPath(code, r) },
              { name: data.name, href: townPath(code, r, data.name) },
              { name: typeTitle(code, data.type, data.name) },
            ]}
          />
          <h1>{typeTitle(code, data.type, data.name)}</h1>
          <p className="area-figures">
            {data.minPrice && data.maxPrice && data.minBeds && data.maxBeds
              ? t.areas.typeSummary(
                  data.total,
                  data.name,
                  kind,
                  price(code, data.minPrice),
                  price(code, data.maxPrice),
                  data.minBeds,
                  data.maxBeds,
                )
              : t.areas.homes(data.total)}
            {data.sea > 0 && <> {t.areas.typeSea(data.sea)}</>}
          </p>
          <p className="area-lead">{t.areas.typeIntro(kind, data.name)}</p>
          <p className="area-actions">
            <Link className="btn btn-line" to={townPath(code, r, data.name) as never}>
              {t.areas.typeBack(data.name)} <Icon name="arrow" />
            </Link>
            <a className="btn btn-line" href="#talk">
              {t.areas.ask}
            </a>
          </p>
          {data.types.length > 1 && (
            <nav className="area-types" aria-label={t.areas.typeByType}>
              <span className="label">{t.areas.typeByType}</span>
              {data.types
                .filter((x) => x.type !== data.type)
                .map((x) => (
                  <Link key={x.type} to={typePath(code, r, data.name, x.type) as never}>
                    {typeTitle(code, x.type, data.name)} <span className="num">({x.homes})</span>
                  </Link>
                ))}
            </nav>
          )}
        </section>
        <section className="results wrap" aria-labelledby="area-homes-title">
          <div className="results-bar">
            <h2 id="area-homes-title">{typeTitle(code, data.type, data.name)}</h2>
          </div>
          <ListingGrid list={data.homes} filters={null} query="" searchId={0} />
        </section>
      </main>
      <Talk />
    </>
  );
}
