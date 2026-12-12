import { Link } from "@tanstack/react-router";
import { SoldPopup } from "@/components/listings/sold-popup";
import { largePhoto, originalPhoto } from "@/lib/photo";
import { areasPath, REGIONS, regionByDb, regionPath, townPath } from "@/lib/areas";

/** The region page of a home: from its town page (Dubai communities too), else its costa. */
const areaOf = (p: { areaTown?: { region: string }; region: string | null }) =>
  p.areaTown ? REGIONS.find((r) => r.key === p.areaTown!.region) : regionByDb(p.region);
import { useEffect } from "react";
import { recordView } from "@/lib/interest";
import { recordXmsView } from "@/lib/xms-journey";
import { Bath, BedDouble, House, LandPlot, Sun, Waves, type LucideIcon } from "lucide-react";
import { PaymentPlan } from "@/components/listings/offer";
import { Icon } from "@/components/icons";
import { favoriteActions, useIsFavorite } from "@/lib/favorites";
import { LocationMap } from "@/components/listings/location-map";
import { PlacesNear } from "@/components/listings/places-near";
import { PropertySlider } from "@/components/listings/property-slider";
import { SimilarHomes } from "@/components/listings/similar-homes";
import { PropertyVideo } from "@/components/listings/property-video";
import { PropertyPlans } from "@/components/listings/property-plans";
import { ViewingForm } from "@/components/listings/viewing-form";
import { DescriptionWithNearby, type NearbyLocale } from "@/components/pms/nearby";
import {
  contentLocale,
  dictionaries,
  getLocale,
  listingsPath,
  localeHome,
  propertyPath,
  useI18n,
  type Locale,
} from "@/i18n";
import { abs, breadcrumbLd, jsonLd, languageLinks, publisherRef, shareMeta } from "@/lib/seo";
import type { PropertyDetail } from "@/lib/listings.server";

const SIX_MONTHS = 182 * 864e5;
function isLongOffMarket(p: PropertyDetail) {
  if (!(p.sold || p.gone) || !p.offMarketSince) return false;
  return Date.now() - Date.parse(p.offMarketSince) > SIX_MONTHS;
}

/** <head> for a detail page: SEO title and text, photo for sharing, every language version. */
export function propertyHead(code: Locale, p: PropertyDetail | null) {
  const t = dictionaries[code];
  if (!p)
    return { meta: [{ title: t.detail.notFoundTitle }, { name: "robots", content: "noindex" }] };
  const title = p.text?.seo_title || `${p.text?.title ?? p.reference} | Gold Estates`;
  const description = p.text?.seo_description ?? t.listings.metaDescription;
  // The fixed address (reference + stored keywords), the same in links, sitemap and hreflang.
  const pathFor = (c: Locale) => propertyPath(c, p.reference, p.urlSlugs);
  const path = pathFor(code);
  const dubai = p.reference.startsWith("DXB-") || /dubai/i.test(p.province ?? "");
  const listing = {
    "@context": "https://schema.org",
    "@type": "RealEstateListing",
    name: p.text?.title ?? p.reference,
    description,
    url: abs(path),
    image: p.images.slice(0, 6).map(originalPhoto),
    inLanguage: getLocale(code).htmlLang,
    offers: p.price
      ? {
          "@type": "Offer",
          price: p.price,
          priceCurrency: "EUR",
          availability: p.sold
            ? "https://schema.org/SoldOut"
            : p.gone
              ? "https://schema.org/Discontinued"
              : "https://schema.org/InStock",
          seller: publisherRef,
        }
      : undefined,
    about: {
      "@type":
        p.type_code === "villa" || p.type_code === "casas" ? "SingleFamilyResidence" : "Apartment",
      numberOfRooms: p.bedrooms ?? undefined,
      numberOfBathroomsTotal: p.bathrooms ?? undefined,
      floorSize: p.built_m2
        ? { "@type": "QuantitativeValue", value: Math.round(p.built_m2), unitCode: "MTK" }
        : undefined,
      address: {
        "@type": "PostalAddress",
        addressLocality: p.town ?? undefined,
        addressRegion: p.province ?? undefined,
        addressCountry: dubai ? "AE" : "ES",
      },
      geo:
        p.lat != null && p.lng != null
          ? { "@type": "GeoCoordinates", latitude: p.lat, longitude: p.lng }
          : undefined,
    },
  };
  return {
    meta: [
      { title },
      { name: "description", content: description },
      // Sold or off the market for more than 6 months: the page stays for visitors and old
      // links (with similar homes), but leaves Google's index.
      ...(isLongOffMarket(p) ? [{ name: "robots", content: "noindex, follow" }] : []),
      ...shareMeta({
        code,
        title: p.text?.title ?? title,
        description,
        path,
        image: p.images[0] ? originalPhoto(p.images[0]) : undefined,
      }),
    ],
    links: [
      ...languageLinks(code, pathFor),
      // The first photo is the largest thing on the page (LCP): fetch it at once.
      ...(p.images[0] ? [photoPreload(p.images[0])] : []),
    ],
    scripts: [
      jsonLd(listing),
      jsonLd(
        breadcrumbLd([
          { name: "Gold Estates", path: localeHome(code) },
          ...(areaOf(p)
            ? [
                { name: t.areas.regions, path: areasPath(code) },
                {
                  name: areaOf(p)!.name[code],
                  path: regionPath(code, areaOf(p)!),
                },
                ...(p.areaTown
                  ? [
                      {
                        name: p.areaTown.name,
                        path: townPath(code, areaOf(p)!, p.areaTown.name),
                      },
                    ]
                  : []),
              ]
            : [{ name: t.nav.properties, path: listingsPath(code) }]),
          { name: p.text?.title ?? p.reference, path },
        ]),
      ),
    ],
  };
}

function photoPreload(src: string) {
  const ph = largePhoto(src);
  return {
    rel: "preload",
    as: "image",
    href: ph.src,
    ...("srcSet" in ph && ph.srcSet ? { imageSrcSet: ph.srcSet, imageSizes: ph.sizes } : {}),
    fetchPriority: "high",
  };
}

const TYPE_GROUPS: Record<string, "apartment" | "penthouse" | "villa"> = {
  apartment: "apartment",
  bungalow: "apartment",
  penthouse: "penthouse",
  atico: "penthouse",
  villa: "villa",
  casas: "villa",
  "country-house": "villa",
};
const typeGroup = (code: string | null) => (code ? TYPE_GROUPS[code] : undefined);

/** "Save" on the detail page: the same favourites as the heart on the cards. */
function SaveButton({ p, title }: { p: PropertyDetail; title: string }) {
  const { t } = useI18n();
  const saved = useIsFavorite(p.reference);
  return (
    <button
      type="button"
      className="pd-save"
      aria-pressed={saved}
      onClick={() =>
        favoriteActions.toggle({
          id: p.reference,
          pid: p.id,
          c: "es",
          region: p.region ?? "",
          town: p.town ?? "",
          type: "apartment",
          status: p.condition === "new_build" ? "new" : "resale",
          title,
          m2: Math.round(p.built_m2 ?? 0),
          beds: p.bedrooms ?? 0,
          studio: p.bedrooms === 0 && p.reference.startsWith("DXB-"),
          baths: p.bathrooms ?? 0,
          price: p.price ?? 0,
          tags: [],
          img: p.images[0] ?? "",
        })
      }
    >
      <Icon name="heart" /> {saved ? t.favorites.saved : t.favorites.saveShort}
    </button>
  );
}

export function PropertyView({
  p,
  projectHref,
}: {
  p: PropertyDetail | null;
  /** Page of the project this home belongs to, when it is on the website. */
  projectHref?: string | null;
}) {
  const { t, locale, formatPrice } = useI18n();
  const back = listingsPath(locale.code);
  // Remembered in the browser for the weekly mail (src/lib/interest.ts).
  useEffect(() => {
    if (!p || p.gone) return;
    const code = (p.type_code ?? "").toLowerCase();
    recordView({
      ref: p.reference,
      c: p.reference.startsWith("DXB-") ? "ae" : "es",
      ...(p.region ? { region: p.region } : {}),
      type: /villa|house|chalet|detached/.test(code)
        ? "villa"
        : /pent/.test(code)
          ? "penthouse"
          : "apartment",
      ...(p.price ? { price: p.price } : {}),
      ...(p.bedrooms ? { beds: p.bedrooms } : {}),
    });
    // For the XMS Messenger lead data: what was looked at (stap 4a, src/lib/xms-journey.ts).
    recordXmsView({
      title: p.text?.title ?? p.reference,
      ref: p.reference,
      ...(p.price ? { price: p.price } : {}),
      url: window.location.href,
    });
  }, [p]);

  if (!p) {
    return (
      <main className="pd-page wrap pd-missing">
        <h1>{t.detail.notFoundTitle}</h1>
        <p>{t.detail.notFoundText}</p>
        <a className="btn btn-ink" href={back}>
          {t.detail.back} <Icon name="arrow" />
        </a>
      </main>
    );
  }

  const title = p.text?.title ?? p.reference;
  // "Catral, Catral" → "Catral": the area is often the same as the town.
  const place = [...new Set([p.area, p.town].filter(Boolean).map((x) => x!.trim()))].join(", ");
  const group = typeGroup(p.type_code);
  const typeLabel = group ? t.search.types[group] : p.type_name;
  const kicker = [typeLabel, p.condition === "new_build" ? t.detail.newBuild : t.detail.resale]
    .filter(Boolean)
    .join(" · ");
  const m2 = (n: number) => `${Math.round(n)} m²`;
  const specs: Array<{ icon: LucideIcon; label: string; value: string }> = [];
  if (p.built_m2) specs.push({ icon: House, label: t.detail.built, value: m2(p.built_m2) });
  if (p.plot_m2) specs.push({ icon: LandPlot, label: t.detail.plot, value: m2(p.plot_m2) });
  if (p.terrace_m2) specs.push({ icon: Sun, label: t.detail.terrace, value: m2(p.terrace_m2) });
  if (p.bedrooms === 0 && p.reference.startsWith("DXB-"))
    specs.push({ icon: BedDouble, label: t.detail.bedrooms, value: t.results.studio });
  else if (p.bedrooms)
    specs.push({ icon: BedDouble, label: t.detail.bedrooms, value: String(p.bedrooms) });
  if (p.bathrooms)
    specs.push({ icon: Bath, label: t.detail.bathrooms, value: String(p.bathrooms) });
  if (p.pool)
    specs.push({
      icon: Waves,
      label: t.detail.pool,
      // Feeds use free text ("Piscina privada climatizada", "comunitaria", "yes").
      value: /priva/i.test(p.pool)
        ? t.detail.poolPrivate
        : /comun|communal|shared/i.test(p.pool)
          ? t.detail.poolCommunal
          : t.detail.yes,
    });
  const offMarket = p.sold || Boolean(p.gone);
  const status = p.sold
    ? t.detail.sold
    : p.gone
      ? t.gone.notAvailable
      : p.reserved
        ? t.detail.reserved
        : null;
  // Links to the region and town pages (src/components/areas) instead of a search.
  const area = p.areaTown
    ? REGIONS.find((r) => r.key === p.areaTown!.region)
    : regionByDb(p.region);
  const similarHref = `${back}?q=${encodeURIComponent(p.town ?? p.region ?? "")}`;
  // The rewritten description has its own highlights; the raw feed features are a fallback.
  const hasHighlights = /<ul/i.test(p.text?.description ?? "");

  return (
    <>
      <main className="pd-page" id="top">
        <PropertySlider images={p.images} title={title} />
        <div className="wrap">
          <nav className="pd-crumbs" aria-label="Breadcrumb">
            <a href={back}>
              <Icon name="left" /> {t.detail.back}
            </a>
            {p.region && (
              <>
                <span aria-hidden="true">/</span>
                {area ? (
                  <Link to={regionPath(locale.code, area) as never}>{area.name[locale.code]}</Link>
                ) : (
                  <a href={`${back}?q=${encodeURIComponent(p.region)}`}>{p.region}</a>
                )}
              </>
            )}
            {p.town && (
              <>
                <span aria-hidden="true">/</span>
                {area && p.areaTown ? (
                  <Link to={townPath(locale.code, area, p.areaTown.name) as never}>
                    {p.areaTown.name}
                  </Link>
                ) : (
                  <span>{p.town}</span>
                )}
              </>
            )}
            <SaveButton p={p} title={title} />
          </nav>

          {offMarket && (
            <>
              <SoldPopup
                reference={p.reference}
                title={p.text?.title ?? p.reference}
                place={p.town ?? p.region ?? ""}
                sold={p.sold}
                dubai={/dubai/i.test(`${p.reference} ${p.province ?? ""} ${p.region ?? ""}`)}
                similarHref={similarHref}
              />
              <aside className="gone-note pd-gone" role="status">
                <div>
                  <p className="gone-note-title">{p.sold ? t.gone.sold : t.gone.notAvailable}</p>
                  <p>{t.gone.pageText}</p>
                </div>
                <a className="btn btn-gold" href={similarHref}>
                  {t.gone.similar(p.town ?? p.region ?? "")} <Icon name="arrow" />
                </a>
              </aside>
            </>
          )}

          <div className="pd-layout">
            <article className="pd-main">
              <header className="pd-head">
                <div>
                  <p className="pd-kicker">
                    <span className="label">{kicker}</span>
                    {status && (
                      <span className={`pd-status ${p.sold ? "is-sold" : "is-option"}`}>
                        {status}
                      </span>
                    )}
                  </p>
                  <h1 className="pd-title">{title}</h1>
                  <p className="pd-place">{[place, p.region].filter(Boolean).join(" · ")}</p>
                </div>
                <div className="pd-price num">
                  {offMarket
                    ? (status ?? "")
                    : p.price
                      ? formatPrice(p.price)
                      : t.results.priceOnRequest}
                  {!offMarket && p.price_previous && p.price && p.price_previous > p.price ? (
                    <s className="pd-was">{formatPrice(p.price_previous)}</s>
                  ) : null}
                </div>
              </header>

              {specs.length > 0 && (
                <dl className="pd-specs">
                  {specs.map(({ icon: SpecIcon, label, value }) => (
                    <div key={label}>
                      <dt>{label}</dt>
                      <dd {...(String(value).length > 9 ? { "data-long": "" } : {})}>
                        <SpecIcon aria-hidden="true" />
                        <span className="num">{value}</span>
                      </dd>
                    </div>
                  ))}
                </dl>
              )}

              <PaymentPlan offer={p.offer} />

              <PropertyVideo
                url={p.video}
                title={`${t.detail.video}: ${title}`}
                poster={p.images[1] ?? p.images[0]}
                shape={p.videoShape}
              />

              {p.text?.description && (
                <div className="pd-text">
                  <DescriptionWithNearby
                    html={p.text.description}
                    places={p.nearby}
                    locale={contentLocale(locale.code) as NearbyLocale}
                  />
                </div>
              )}
              {!hasHighlights && p.features.length > 0 && (
                <section className="pd-features">
                  <h2 className="label">{t.detail.features}</h2>
                  <ul>
                    {p.features.slice(0, 30).map((f) => (
                      <li key={f}>{f}</li>
                    ))}
                  </ul>
                </section>
              )}

              <PropertyPlans plans={p.plans} />

              {p.lat != null && p.lng != null && (
                <section className="pd-location">
                  <h2 className="label">{t.detail.location}</h2>
                  <LocationMap
                    lat={p.lat}
                    lng={p.lng}
                    label={`${t.detail.location}: ${place}`}
                    place={place}
                  />
                </section>
              )}

              {p.lat != null && p.lng != null && (
                <PlacesNear lat={p.lat} lng={p.lng} locale={locale.code} />
              )}

              <dl className="pd-facts">
                <div>
                  <dt>{t.detail.reference}</dt>
                  <dd className="num">{p.unitNumber ?? p.reference}</dd>
                </div>
                {p.project && (
                  <div>
                    <dt>{t.detail.project}</dt>
                    <dd>
                      {projectHref ? (
                        <a className="pd-project-link" href={projectHref}>
                          {p.project} <Icon name="arrow" />
                        </a>
                      ) : (
                        p.project
                      )}
                    </dd>
                  </div>
                )}
                {p.delivery_date && p.condition === "new_build" && (
                  <div>
                    <dt>{t.detail.delivery}</dt>
                    <dd>
                      {new Date(p.delivery_date).toLocaleDateString(locale.intl, {
                        month: "long",
                        year: "numeric",
                      })}
                    </dd>
                  </div>
                )}
              </dl>
            </article>

            <aside className="pd-side">
              <ViewingForm title={title} reference={p.reference} />
            </aside>
          </div>
        </div>
        <SimilarHomes reference={p.reference} region={p.region} town={p.town} price={p.price} />
      </main>
      <div className="pd-mobile-cta">
        <span className="num">
          {offMarket ? (status ?? "") : p.price ? formatPrice(p.price) : ""}
        </span>
        <a className="btn btn-gold" href={offMarket ? similarHref : "#viewing"}>
          {offMarket ? t.projects.view : t.results.book} <Icon name="arrow" />
        </a>
      </div>
    </>
  );
}
