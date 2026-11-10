import { useCallback, useEffect, useState } from "react";
import { Icon } from "@/components/icons";
import { Talk } from "@/components/home/sections";
import { DescriptionWithNearby, type NearbyLocale } from "@/components/pms/nearby";
import { contact } from "@/data/gold-estates";
import { dictionaries, listingsPath, locales, propertyPath, useI18n, type Locale } from "@/i18n";
import type { PropertyDetail } from "@/lib/listings.server";
import { searchActions } from "@/lib/search-store";

/** <head> for a detail page: SEO title and text, photo for sharing, every language version. */
export function propertyHead(code: Locale, p: PropertyDetail | null) {
  const t = dictionaries[code];
  if (!p)
    return { meta: [{ title: t.detail.notFoundTitle }, { name: "robots", content: "noindex" }] };
  const title = p.text?.seo_title || `${p.text?.title ?? p.reference} | Gold Estates`;
  const description = p.text?.seo_description ?? t.listings.metaDescription;
  const image = p.images[0];
  const canonical = propertyPath(code, p.reference, p.titles[code] ?? p.text?.title);
  return {
    meta: [
      { title },
      { name: "description", content: description },
      { property: "og:title", content: p.text?.title ?? title },
      { property: "og:description", content: description },
      { property: "og:type", content: "website" },
      ...(image ? [{ property: "og:image", content: image }] : []),
      { name: "twitter:card", content: "summary_large_image" },
    ],
    links: [
      { rel: "canonical", href: canonical },
      ...locales.map((l) => ({
        rel: "alternate",
        hrefLang: l.htmlLang,
        href: propertyPath(l.code, p.reference, p.titles[l.code] ?? p.titles["en"]),
      })),
    ],
    scripts: [
      {
        type: "application/ld+json",
        children: JSON.stringify({
          "@context": "https://schema.org",
          "@type": "RealEstateListing",
          name: p.text?.title ?? p.reference,
          description,
          url: canonical,
          image: p.images.slice(0, 6),
          offers: p.price
            ? {
                "@type": "Offer",
                price: p.price,
                priceCurrency: "EUR",
                availability: p.sold ? "https://schema.org/SoldOut" : "https://schema.org/InStock",
              }
            : undefined,
          address: {
            "@type": "PostalAddress",
            addressLocality: p.town ?? undefined,
            addressRegion: p.province ?? undefined,
            addressCountry: "ES",
          },
        }),
      },
    ],
  };
}

function Gallery({ images, title }: { images: string[]; title: string }) {
  const { t } = useI18n();
  const [open, setOpen] = useState<number | null>(null);
  const count = images.length;
  const step = useCallback(
    (d: number) => setOpen((i) => (i == null ? i : (i + d + count) % count)),
    [count],
  );

  useEffect(() => {
    if (open == null) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setOpen(null);
      if (e.key === "ArrowRight") step(1);
      if (e.key === "ArrowLeft") step(-1);
    };
    document.addEventListener("keydown", onKey);
    const overflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.removeEventListener("keydown", onKey);
      document.body.style.overflow = overflow;
    };
  }, [open, step]);

  if (!count) return <div className="pd-gallery pd-gallery-empty" />;
  return (
    <>
      <div className={`pd-gallery${count < 5 ? " is-few" : ""}`}>
        {images.slice(0, 5).map((src, i) => (
          <button
            key={src}
            type="button"
            className={i === 0 ? "pd-photo pd-photo-main" : "pd-photo"}
            onClick={() => setOpen(i)}
            aria-label={`${title} – ${i + 1}/${count}`}
          >
            <img
              src={src}
              alt={i === 0 ? title : ""}
              loading={i === 0 ? "eager" : "lazy"}
              fetchPriority={i === 0 ? "high" : undefined}
              decoding="async"
            />
          </button>
        ))}
        {count > 1 && (
          <button type="button" className="btn btn-line pd-all" onClick={() => setOpen(0)}>
            {t.detail.showAll} · {t.detail.photos(count)}
          </button>
        )}
      </div>
      {open != null && (
        <div
          className="pd-lightbox"
          role="dialog"
          aria-modal="true"
          aria-label={title}
          onClick={() => setOpen(null)}
        >
          <img
            src={images[open]}
            alt={`${title} – ${open + 1}/${count}`}
            onClick={(e) => e.stopPropagation()}
          />
          <span className="pd-lightbox-count num">
            {open + 1} / {count}
          </span>
          <button
            type="button"
            className="pd-lb-close"
            aria-label={t.detail.close}
            onClick={() => setOpen(null)}
          >
            <Icon name="x" />
          </button>
          {count > 1 && (
            <>
              <button
                type="button"
                className="pd-lb-prev"
                aria-label={t.detail.prev}
                onClick={(e) => {
                  e.stopPropagation();
                  step(-1);
                }}
              >
                <Icon name="arrow" />
              </button>
              <button
                type="button"
                className="pd-lb-next"
                aria-label={t.detail.next}
                onClick={(e) => {
                  e.stopPropagation();
                  step(1);
                }}
              >
                <Icon name="arrow" />
              </button>
            </>
          )}
        </div>
      )}
    </>
  );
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

export function PropertyView({ p }: { p: PropertyDetail | null }) {
  const { t, locale, formatPrice } = useI18n();
  const back = listingsPath(locale.code);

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
  const specs: Array<[string, string]> = [];
  if (p.bedrooms) specs.push([t.detail.bedrooms, String(p.bedrooms)]);
  if (p.bathrooms) specs.push([t.detail.bathrooms, String(p.bathrooms)]);
  if (p.built_m2) specs.push([t.detail.built, `${Math.round(p.built_m2)} m²`]);
  if (p.plot_m2) specs.push([t.detail.plot, `${Math.round(p.plot_m2)} m²`]);
  if (p.terrace_m2) specs.push([t.detail.terrace, `${Math.round(p.terrace_m2)} m²`]);
  const status = p.sold ? t.detail.sold : p.reserved ? t.detail.reserved : null;
  const book = () => searchActions.setMessage(t.results.bookMessage(title, p.reference));

  return (
    <>
      <main className="pd-page" id="top">
        <div className="wrap">
          <nav className="pd-crumbs" aria-label="Breadcrumb">
            <a href={back}>
              <span className="pd-back">
                <Icon name="arrow" />
              </span>
              {t.detail.back}
            </a>
            {p.region && (
              <>
                <span aria-hidden="true">/</span>
                <a href={`${back}?q=${encodeURIComponent(p.region)}`}>{p.region}</a>
              </>
            )}
            {p.town && (
              <>
                <span aria-hidden="true">/</span>
                <span>{p.town}</span>
              </>
            )}
          </nav>
          <Gallery images={p.images} title={title} />

          <div className="pd-layout">
            <article className="pd-main">
              <div className="pd-tags">
                <span>{p.condition === "new_build" ? t.detail.newBuild : t.detail.resale}</span>
                {typeLabel && <span>{typeLabel}</span>}
                {status && <span className={p.sold ? "is-sold" : "is-option"}>{status}</span>}
              </div>
              <h1 className="pd-title">{title}</h1>
              <p className="pd-place">{[place, p.region].filter(Boolean).join(" · ")}</p>
              {specs.length > 0 && (
                <dl className="pd-specs">
                  {specs.map(([k, v]) => (
                    <div key={k}>
                      <dt>{k}</dt>
                      <dd className="num">{v}</dd>
                    </div>
                  ))}
                </dl>
              )}
              {p.text?.description && (
                <div className="pd-text">
                  <DescriptionWithNearby
                    html={p.text.description}
                    places={p.nearby}
                    locale={locale.code as NearbyLocale}
                  />
                </div>
              )}
              {p.features.length > 0 && (
                <section className="pd-features">
                  <h2>{t.detail.features}</h2>
                  <ul>
                    {p.features.slice(0, 40).map((f) => (
                      <li key={f}>{f}</li>
                    ))}
                  </ul>
                </section>
              )}
            </article>

            <aside className="pd-side">
              <div className="pd-card">
                <span className="pd-label">{t.detail.price}</span>
                <div className="pd-price num">
                  {p.price ? formatPrice(p.price) : "—"}
                  {p.price_previous && p.price && p.price_previous > p.price ? (
                    <s className="pd-was">{formatPrice(p.price_previous)}</s>
                  ) : null}
                </div>
                {p.project && (
                  <p className="pd-meta">
                    {t.detail.project}: <strong>{p.project}</strong>
                  </p>
                )}
                {p.delivery_date && p.condition === "new_build" && (
                  <p className="pd-meta">
                    {t.detail.delivery}:{" "}
                    <strong>
                      {new Date(p.delivery_date).toLocaleDateString(locale.intl, {
                        month: "long",
                        year: "numeric",
                      })}
                    </strong>
                  </p>
                )}
                <p className="pd-meta">
                  {t.detail.reference}: <strong className="num">{p.reference}</strong>
                </p>
                <a className="btn btn-gold pd-cta" href="#talk" onClick={book}>
                  {t.results.book} <Icon name="arrow" />
                </a>
                <a className="btn btn-line pd-cta" href={contact.vipPhoneHref}>
                  <Icon name="phone" /> {contact.vipPhone}
                </a>
                <p className="pd-small">
                  <strong>{t.detail.interested}</strong> {t.detail.interestedText}
                </p>
              </div>
            </aside>
          </div>
        </div>
        <Talk />
      </main>
      <div className="pd-mobile-cta">
        <span className="num">{p.price ? formatPrice(p.price) : ""}</span>
        <a className="btn btn-gold" href="#talk" onClick={book}>
          {t.results.book} <Icon name="arrow" />
        </a>
      </div>
    </>
  );
}
