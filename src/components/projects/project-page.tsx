import { Icon } from "@/components/icons";
import { LocationMap } from "@/components/listings/location-map";
import { ViewingForm } from "@/components/listings/viewing-form";
import { ProjectFade } from "@/components/projects/project-fade";
import { projectSlug } from "@/components/projects/projects-page";
import {
  dictionaries,
  getLocale,
  localeHome,
  projectPath,
  projectsPath,
  propertyPath,
  useI18n,
  type Locale,
} from "@/i18n";
import { cardPhoto } from "@/lib/photo";
import { useMemo, useState } from "react";
import type { SiteProjectDetail } from "@/lib/projects.server";
import { abs, breadcrumbLd, jsonLd, languageLinks, publisherRef, shareMeta } from "@/lib/seo";

export function projectHead(code: Locale, p: SiteProjectDetail | null) {
  const t = dictionaries[code];
  if (!p)
    return { meta: [{ title: t.detail.notFoundTitle }, { name: "robots", content: "noindex" }] };
  const title = p.seo_title || `${p.title} | Gold Estates`;
  const description = p.seo_description ?? t.projects.metaDescription;
  const pathFor = (c: Locale) => projectPath(c, projectSlug(p, c));
  const path = pathFor(code);
  const image = p.images[0]?.url ?? null;
  return {
    meta: [
      { title },
      { name: "description", content: description },
      ...shareMeta({ code, title: p.title, description, path, image }),
    ],
    links: languageLinks(code, pathFor),
    scripts: [
      jsonLd({
        "@context": "https://schema.org",
        "@type": "ApartmentComplex",
        name: p.title,
        description,
        url: abs(path),
        image: p.images
          .slice(0, 6)
          .map((i) => i.url)
          .filter(Boolean),
        inLanguage: getLocale(code).htmlLang,
        numberOfAvailableAccommodationUnits: p.units.filter((u) => u.status === "available").length,
        address: {
          "@type": "PostalAddress",
          addressLocality: p.town ?? undefined,
          addressRegion: p.province ?? undefined,
          addressCountry: (p.country_code ?? "es").toUpperCase(),
        },
        geo:
          p.lat != null && p.lng != null
            ? { "@type": "GeoCoordinates", latitude: p.lat, longitude: p.lng }
            : undefined,
        provider: publisherRef,
      }),
      jsonLd(
        breadcrumbLd([
          { name: "Gold Estates", path: localeHome(code) },
          { name: t.projects.title, path: projectsPath(code) },
          { name: p.title, path },
        ]),
      ),
    ],
  };
}

const m2 = (n: number | null) => (n ? `${Math.round(n)} m²` : "—");

export function ProjectView({ p }: { p: SiteProjectDetail | null }) {
  const { t, locale, formatPrice } = useI18n();
  const tp = t.projects;
  const back = projectsPath(locale.code);

  if (!p) {
    return (
      <main className="pd-page wrap pd-missing">
        <h1>{t.detail.notFoundTitle}</h1>
        <a className="btn btn-ink" href={back}>
          {tp.back} <Icon name="arrow" />
        </a>
      </main>
    );
  }

  const images = p.images.map((i) => i.url).filter((u): u is string => Boolean(u));
  const available = p.units.filter((u) => u.status === "available").length;
  const place = [p.town, p.province].filter(Boolean).join(" · ");
  const label = { available: tp.available, option: tp.option, sold: tp.sold } as const;

  return (
    <main className="pd-page project-page" id="top">
      <ProjectFade images={images} alt={p.title} className="project-hero" eager interval={6000} />
      <div className="wrap">
        <nav className="pd-crumbs" aria-label="Breadcrumb">
          <a href={back}>
            <Icon name="left" /> {tp.back}
          </a>
          {place && (
            <>
              <span aria-hidden="true">/</span>
              <span>{place}</span>
            </>
          )}
        </nav>

        <div className="pd-layout">
          <article className="pd-main">
            <header className="pd-head">
              <div>
                <p className="pd-kicker">
                  <span className="label">{place}</span>
                </p>
                <h1 className="pd-title">{p.title}</h1>
                {p.units.length > 0 && (
                  <p className="pd-place num">{tp.availability(available, p.units.length)}</p>
                )}
              </div>
              {p.price_from ? (
                <div className="pd-price num">
                  <small>{tp.from}</small> {formatPrice(p.price_from)}
                </div>
              ) : null}
            </header>

            {p.content && (
              <div className="pd-text">
                <div className="ge-prose" dangerouslySetInnerHTML={{ __html: p.content }} />
              </div>
            )}
          </article>
          <aside className="pd-side">
            <ViewingForm title={p.title} reference={p.slug} />
          </aside>
        </div>

        {p.units.length > 0 && <UnitsTable p={p} />}

        {p.lat != null && p.lng != null && (
          <section className="pd-location">
            <h2 className="label">{tp.location}</h2>
            <LocationMap
              lat={p.lat}
              lng={p.lng}
              label={`${tp.location}: ${p.title}`}
              place={place}
            />
          </section>
        )}
      </div>
    </main>
  );
}

type UnitSort = "number" | "price-asc" | "price-desc";
type UnitFilter = "all" | "available" | "option" | "sold";
/** Natural order of our numbering: "GE-ICO_2 - 4.02" before "4.10", before "5.01". */
const byNumber = (a: string, b: string) =>
  a.localeCompare(b, "en", { numeric: true, sensitivity: "base" });

/**
 * The units of a project: sorted by our numbering (default), or by price; filtered by status.
 * The heading always says how many units are available, and how many the current choice shows.
 */
function UnitsTable({ p }: { p: SiteProjectDetail }) {
  const { t, locale, formatPrice } = useI18n();
  const tp = t.projects;
  const [sort, setSort] = useState<UnitSort>("number");
  const [filter, setFilter] = useState<UnitFilter>("all");
  const label = { available: tp.available, option: tp.option, sold: tp.sold } as const;
  const available = p.units.filter((u) => u.status === "available").length;
  const shown = useMemo(() => {
    const list = p.units.filter((u) => filter === "all" || u.status === filter);
    const key = (u: (typeof list)[number]) => u.number ?? u.reference;
    const price = (u: (typeof list)[number]) => (u.status === "sold" ? null : u.price);
    return [...list].sort((a, b) => {
      if (sort === "number") return byNumber(key(a), key(b));
      const pa = price(a);
      const pb = price(b);
      // Units without a price (sold, on request) last.
      if (pa == null && pb == null) return byNumber(key(a), key(b));
      if (pa == null) return 1;
      if (pb == null) return -1;
      return sort === "price-asc" ? pa - pb : pb - pa;
    });
  }, [p.units, sort, filter]);
  const counts = {
    all: p.units.length,
    available,
    option: p.units.filter((u) => u.status === "option").length,
    sold: p.units.filter((u) => u.status === "sold").length,
  };

  return (
    <section className="project-units" aria-labelledby="units-title">
      <h2 id="units-title" className="label">
        {tp.units}
      </h2>
      <div className="project-units-bar">
        <p className="project-units-count num" role="status">
          {filter === "all"
            ? tp.availability(available, p.units.length)
            : tp.shown(shown.length, p.units.length)}
        </p>
        <div className="project-units-tools">
          <label>
            <span className="visually-hidden">{tp.sortLabel}</span>
            <select value={sort} onChange={(e) => setSort(e.target.value as UnitSort)}>
              <option value="number">{tp.sortNumber}</option>
              <option value="price-asc">{tp.sortPriceAsc}</option>
              <option value="price-desc">{tp.sortPriceDesc}</option>
            </select>
          </label>
          <label>
            <span className="visually-hidden">{tp.filterLabel}</span>
            <select value={filter} onChange={(e) => setFilter(e.target.value as UnitFilter)}>
              <option value="all">
                {tp.filterAll} ({counts.all})
              </option>
              <option value="available">
                {tp.available} ({counts.available})
              </option>
              {counts.option > 0 && (
                <option value="option">
                  {tp.option} ({counts.option})
                </option>
              )}
              <option value="sold">
                {tp.sold} ({counts.sold})
              </option>
            </select>
          </label>
        </div>
      </div>
      <div className="project-units-scroll">
        <table>
          <thead>
            <tr>
              <th scope="col">{tp.unit}</th>
              <th scope="col">{tp.floor}</th>
              <th scope="col" className="num-col">
                {tp.beds}
              </th>
              <th scope="col" className="num-col">
                {tp.built}
              </th>
              <th scope="col" className="num-col">
                {tp.terrace}
              </th>
              <th scope="col" className="num-col">
                {tp.solarium}
              </th>
              <th scope="col" className="num-col">
                {tp.price}
              </th>
              <th scope="col">{tp.status}</th>
            </tr>
          </thead>
          <tbody>
            {shown.map((u) => {
              const href =
                u.status !== "sold" ? propertyPath(locale.code, u.reference, u.title) : undefined;
              const photo = u.image?.url;
              return (
                <tr key={u.id} className={`is-${u.status}`}>
                  <td>
                    <div className="project-unit">
                      {photo ? (
                        <img
                          {...cardPhoto(photo)}
                          sizes="96px"
                          alt=""
                          loading="lazy"
                          decoding="async"
                        />
                      ) : (
                        <span className="project-unit-ph" />
                      )}
                      <span className="project-unit-name">
                        {u.number && <span className="project-unit-no">{u.number}</span>}
                        {href ? <a href={href}>{u.title}</a> : <span>{u.title}</span>}
                      </span>
                    </div>
                  </td>
                  <td>{u.floor ?? "—"}</td>
                  <td className="num num-col">{u.bedrooms ?? "—"}</td>
                  <td className="num num-col">{m2(u.built_m2)}</td>
                  <td className="num num-col">{m2(u.terrace_m2)}</td>
                  <td className="num num-col">{m2(u.solarium_m2)}</td>
                  <td className="num num-col">
                    {u.status === "sold"
                      ? "—"
                      : u.price
                        ? formatPrice(u.price)
                        : t.results.priceOnRequest}
                  </td>
                  <td>
                    <span className={`project-status is-${u.status}`}>{label[u.status]}</span>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </section>
  );
}
