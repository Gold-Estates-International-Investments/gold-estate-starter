import type { PlaceResult, RelaxKey } from "@/lib/listings.server";
import { Link } from "@tanstack/react-router";
import { useState, type ReactNode, useEffect } from "react";
import { OfferChips } from "@/components/listings/offer";
import { useCtaCards } from "@/components/listings/cta-cards";
import { cardPhoto } from "@/lib/photo";
import { Icon } from "@/components/icons";
import { contact, type Listing } from "@/data/gold-estates";
import { usePhone } from "@/lib/phone";
import { listingsPath, propertyPath, useI18n } from "@/i18n";
import { filterChips, whyItFits, type FilterKey, type Filters } from "@/lib/property-search";
import { favoriteActions, useIsFavorite } from "@/lib/favorites";
import { searchActions, useSearch, restoreAfterBack } from "@/lib/search-store";
import { useListings, type ListingResult, type Sort } from "@/lib/use-listings";

export function PropertyCard({
  l,
  filters,
  index,
  bookOnDetail = false,
  eager = false,
}: {
  l: Listing;
  filters: Filters | null;
  index: number;
  /** Only where the cards are the first thing on the page (the listings page). */
  eager?: boolean;
  /** "Book a viewing" opens the form on the home's own page (used where there is no #talk). */
  bookOnDetail?: boolean;
}) {
  const { t, formatPrice, locale } = useI18n();
  const saved = useIsFavorite(l.id);
  // Every home on the site comes from the PMS and has a detail page.
  const href = l.pid ? propertyPath(locale.code, l.id, l.slug) : undefined;
  // On the listings page the first cards are in view at once (often the largest image of the
  // page): no lazy loading there. Elsewhere the cards sit below the fold: an eager card made
  // the server preload its photo, which then competed with the real LCP image on phones.
  const load = {
    loading: eager && index < 2 ? ("eager" as const) : ("lazy" as const),
    decoding: "async" as const,
  };
  return (
    <article className="card" style={{ animationDelay: `${70 * index + 40}ms` }}>
      <div className="card-media">
        {l.img ? (
          href ? (
            <Link to={href as never} tabIndex={-1} aria-hidden="true">
              <img {...cardPhoto(l.img)} alt="" {...load} />
            </Link>
          ) : (
            <img {...cardPhoto(l.img)} alt={`${l.title}, ${l.town}`} {...load} />
          )
        ) : null}
        <span className="card-country">{t.countries[l.c]}</span>
        <OfferChips offer={l.offer} />
        <button
          className="fav"
          type="button"
          aria-pressed={saved}
          aria-label={t.results.save(l.title)}
          onClick={() => favoriteActions.toggle(l)}
        >
          <Icon name="heart" />
        </button>
        {l.sample && <span className="card-sample">{t.results.sample}</span>}
      </div>
      <div className="card-body">
        <div className="card-ref">
          <span>{l.town}</span>
          <span>{l.region}</span>
        </div>
        {/* Listing titles will come from the CMS in each language. */}
        <h3 className="card-title">
          {href ? (
            <Link to={href as never} className="card-link">
              {l.title}
            </Link>
          ) : (
            l.title
          )}
        </h3>
        <div className="card-specs num">
          {l.m2 > 0 && (
            <span>
              <Icon name="area" />
              {l.m2} m²
            </span>
          )}
          {(l.beds > 0 || l.studio) && (
            <span>
              <Icon name="bed" />
              {l.beds > 0 ? l.beds : t.results.studio}
            </span>
          )}
          {l.baths > 0 && (
            <span>
              <Icon name="bath" />
              {l.baths}
            </span>
          )}
        </div>
        {filters ? (
          <p className="card-why">
            <Icon name="spark" className="spark" />
            <span>{whyItFits(l, filters, t, formatPrice)}</span>
          </p>
        ) : (
          <span />
        )}
        <div className="card-foot">
          <span className="price num">
            {l.price ? formatPrice(l.price) : t.results.priceOnRequest}
          </span>
          {bookOnDetail && href ? (
            <Link className="btn btn-gold" to={href as never} hash="viewing">
              {t.results.book} <Icon name="arrow" />
            </Link>
          ) : (
            <a
              className="btn btn-gold"
              href="#talk"
              onClick={() => searchActions.setMessage(t.results.bookMessage(l.title, l.id))}
            >
              {t.results.book} <Icon name="arrow" />
            </a>
          )}
        </div>
      </div>
    </article>
  );
}

export function AdvisorBlock({ hasResults, query }: { hasResults: boolean; query: string }) {
  const phone = usePhone();
  const { t } = useI18n();
  return (
    <aside className="advisor">
      <div>
        <h3>{hasResults ? t.results.advisorSome : t.results.advisorNone}</h3>
        <p>{t.results.advisorText}</p>
      </div>
      <div className="advisor-actions">
        <a
          className="btn btn-ink"
          href="#talk"
          onClick={() => query && searchActions.setMessage(t.results.lookingFor(query))}
        >
          {t.results.advisorCta} <Icon name="arrow" />
        </a>
        <a className="btn btn-line" href={phone.href}>
          <Icon name="phone" /> {t.contact.vipLine}
        </a>
      </div>
    </aside>
  );
}

/** "Understood" chips of the AI search, each removable. */
/** The chips show the town the search found instead of its whole region. */
export function withPlace(filters: Filters, place: PlaceResult | undefined): Filters {
  return place?.mode === "town" ? { ...filters, region: place.name } : filters;
}

/** "Nothing left for sale in X, but nearby: …" when the town itself has nothing (any more). */
export function PlaceNote({ place }: { place: PlaceResult | undefined }) {
  const { t } = useI18n();
  if (!place || place.mode === "town" || !place.near?.length) return null;
  return (
    <p className="place-note" role="status">
      {place.mode === "near"
        ? t.results.placeNear(place.name, place.near.join(", "))
        : t.results.placeRegion(place.name, place.near[0]!)}
    </p>
  );
}

/** The filters that still apply after the search was widened (src/lib/listings.server.ts). */
export function withoutRelaxed(filters: Filters, relaxed: RelaxKey[] | undefined): Filters {
  if (!relaxed?.length) return filters;
  const out = { ...filters } as Record<string, unknown>;
  for (const k of relaxed) delete out[k];
  return out as unknown as Filters;
}

/** "No exact match. These come closest, without: penthouse." */
export function RelaxNote({
  filters,
  relaxed,
}: {
  filters: Filters;
  relaxed: RelaxKey[] | undefined;
}) {
  const { t, formatPrice } = useI18n();
  if (!relaxed?.length) return null;
  const labels = filterChips(filters, t, formatPrice)
    .filter(([key]) => (relaxed as string[]).includes(key))
    .map(([, label]) => label.toLowerCase());
  if (!labels.length) return null;
  return (
    <p className="place-note" role="status">
      {t.results.relaxed(labels.join(", "))}
    </p>
  );
}

export function UnderstoodBar({
  filters,
  query,
  scope,
  searchId,
  onRemove,
}: {
  filters: Filters;
  query: string;
  scope: Filters["scope"];
  searchId: number;
  onRemove: (key: FilterKey) => void;
}) {
  const { t, formatPrice } = useI18n();
  return (
    <div className="understood">
      <q>{query || t.search.everythingIn(t.countries[scope])}</q>
      <div className="understood-row">
        <span className="understood-label">
          <Icon name="spark" className="spark" />
          {t.search.understood}
        </span>
        {filterChips(filters, t, formatPrice).map(([key, label], i) => (
          <span
            className="fchip"
            key={`${searchId}-${key}`}
            style={{ animationDelay: `${i * 90}ms` }}
          >
            {label}
            {key !== "scope" && (
              <button
                type="button"
                aria-label={t.search.remove(label)}
                onClick={() => onRemove(key)}
              >
                <Icon name="x" />
              </button>
            )}
          </span>
        ))}
      </div>
    </div>
  );
}

/** Cards with the advisor block after the third one (or alone when nothing fits). */
export function ListingGrid({
  list,
  filters,
  query,
  searchId,
  eager = false,
}: {
  list: Listing[];
  filters: Filters | null;
  query: string;
  searchId: number;
  /** The grid is the first thing on the page: load the first photos at once. */
  eager?: boolean;
}) {
  const { t, locale } = useI18n();
  const dutch = locale.code.startsWith("nl");
  const ctas = useCtaCards({ count: list.length, filters, query, enabled: dutch });
  const items: ReactNode[] = list.map((l, i) => (
    <PropertyCard key={`${searchId}-${l.id}`} l={l} filters={filters} index={i} eager={eager} />
  ));
  if (!list.length) {
    items.push(
      <div className="empty" key="empty">
        <h3>{t.results.emptyTitle}</h3>
        <p>{t.results.emptyText}</p>
      </div>,
      <AdvisorBlock key="advisor" hasResults={false} query={query} />,
    );
  } else if (ctas.length) {
    // From the back, so the earlier positions stay right.
    for (const c of [...ctas].reverse()) items.splice(c.at, 0, c.node);
  } else {
    items.splice(
      Math.min(list.length, 3),
      0,
      <AdvisorBlock key="advisor" hasResults query={query} />,
    );
  }
  return <div className="listing-grid">{items}</div>;
}

/** Homepage results: the featured selection, or the AI search results. */
export function Results({ initial }: { initial?: ListingResult | undefined }) {
  const { t, locale } = useI18n();
  const scope = useSearch((s) => s.scope);
  const filters = useSearch((s) => s.filters);
  const query = useSearch((s) => s.query);
  const searchId = useSearch((s) => s.searchId);
  const [sort, setSort] = useState<Sort>("match");
  // Back from a property page: the search from before (src/lib/search-store.ts).
  useEffect(() => restoreAfterBack(), []);

  const req = { locale: locale.code, scope, filters, sort, page: 1, pageSize: filters ? 12 : 6 };
  // The server-rendered selection only fits the first, unfiltered view.
  const isInitial = !filters && scope === "both" && sort === "match";
  const data = useListings(req, isInitial ? initial : undefined);
  const list = data.data?.items ?? [];
  const total = data.data?.total ?? 0;

  const relaxed = data.data?.relaxed;
  const title = filters
    ? list.length && !relaxed?.length
      ? t.results.fits
      : t.results.widen
    : scope === "both"
      ? t.results.selection
      : t.results.selectedIn(t.countries[scope]);

  const params = new URLSearchParams();
  if (query) params.set("q", query);
  if (scope !== "both") params.set("scope", scope);
  const allHref = `${listingsPath(locale.code)}${params.size ? `?${params}` : ""}`;

  return (
    <section
      className={`results wrap${filters ? " is-ai" : ""}${data.isFetching ? " is-loading" : ""}`}
      id="results"
      aria-live="polite"
      aria-busy={data.isFetching}
    >
      {filters && (
        <UnderstoodBar
          filters={withPlace(filters, data.data?.place)}
          query={query}
          scope={scope}
          searchId={searchId}
          onRemove={(key) => searchActions.removeFilter(key)}
        />
      )}
      {filters && <PlaceNote place={data.data?.place} />}
      {filters && <RelaxNote filters={filters} relaxed={relaxed} />}
      <div className="results-bar">
        <h2>{title}</h2>
        <div>
          {filters && (
            <>
              <span className="count num">{t.results.count(total)}</span> ·{" "}
            </>
          )}
          <label>
            <span className="visually-hidden">{t.results.sort}</span>
            <select value={sort} onChange={(e) => setSort(e.target.value as Sort)}>
              <option value="match">{t.results.sortMatch}</option>
              <option value="asc">{t.results.sortAsc}</option>
              <option value="desc">{t.results.sortDesc}</option>
            </select>
          </label>
        </div>
      </div>
      <ListingGrid
        list={list}
        filters={filters && withoutRelaxed(filters, relaxed)}
        query={query}
        searchId={searchId}
      />
      <div className="results-more">
        <a className="btn btn-line" href={allHref}>
          {filters && total > list.length
            ? `${t.results.viewAll} (${total.toLocaleString(locale.intl)})`
            : t.results.viewAll}{" "}
          <Icon name="arrow" />
        </a>
      </div>
    </section>
  );
}
