import { Link } from "@tanstack/react-router";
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
import { breadcrumbLd, jsonLd, languageLinks, shareMeta } from "@/lib/seo";

/**
 * Region and town pages: /nl-be/regios, /nl-be/regios/costa-blanca-noord,
 * /nl-be/regios/costa-blanca-noord/javea. Title with the search phrase ("Nieuwbouw en woningen
 * te koop in Jávea"), a written introduction, live figures and homes from the PMS, the towns
 * of the region or the towns nearby, and the contact form.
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
    ],
  };
}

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

export function TownView({ r, data }: { r: Region; data: TownPageData }) {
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
        </section>
        {data.homes.length > 0 && (
          <section className="results wrap" aria-labelledby="area-homes-title">
            <div className="results-bar">
              <h2 id="area-homes-title">{t.areas.latest(data.name)}</h2>
            </div>
            <ListingGrid list={data.homes} filters={null} query="" searchId={0} />
          </section>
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
