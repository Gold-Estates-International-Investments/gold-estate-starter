import { useMemo, useState, type ReactNode } from "react";
import { Icon } from "@/components/icons";
import { contact, listings, type Listing } from "@/data/gold-estates";
import { useI18n } from "@/i18n";
import { filterChips, matches, whyItFits, type Filters } from "@/lib/property-search";
import { searchActions, useSearch } from "@/lib/search-store";

type Sort = "match" | "asc" | "desc";

function PropertyCard({
  l,
  filters,
  index,
}: {
  l: Listing;
  filters: Filters | null;
  index: number;
}) {
  const { t, formatPrice } = useI18n();
  const [saved, setSaved] = useState(false);
  return (
    <article className="card" style={{ animationDelay: `${70 * index + 40}ms` }}>
      <div className="card-media">
        <img src={l.img} alt={`${l.title}, ${l.town}`} loading="lazy" />
        <span className="card-country">{t.countries[l.c]}</span>
        <button
          className="fav"
          type="button"
          aria-pressed={saved}
          aria-label={t.results.save(l.title)}
          onClick={() => setSaved((s) => !s)}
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
        <h3 className="card-title">{l.title}</h3>
        <div className="card-specs num">
          <span>
            <Icon name="area" />
            {l.m2} m²
          </span>
          <span>
            <Icon name="bed" />
            {l.beds}
          </span>
          <span>
            <Icon name="bath" />
            {l.baths}
          </span>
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
          <span className="price num">{formatPrice(l.price)}</span>
          <a
            className="btn btn-gold"
            href="#talk"
            onClick={() => searchActions.setMessage(t.results.bookMessage(l.title, l.id))}
          >
            {t.results.book} <Icon name="arrow" />
          </a>
        </div>
      </div>
    </article>
  );
}

function AdvisorBlock({ hasResults, query }: { hasResults: boolean; query: string }) {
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
        <a className="btn btn-line" href={contact.vipPhoneHref}>
          <Icon name="phone" /> {t.contact.vipLine}
        </a>
      </div>
    </aside>
  );
}

export function Results() {
  const { t, formatPrice } = useI18n();
  const scope = useSearch((s) => s.scope);
  const filters = useSearch((s) => s.filters);
  const query = useSearch((s) => s.query);
  const searchId = useSearch((s) => s.searchId);
  const [sort, setSort] = useState<Sort>("match");

  const list = useMemo(() => {
    let out = listings.filter((l) =>
      filters ? matches(l, filters) : scope === "both" || l.c === scope,
    );
    if (sort === "asc") out = [...out].sort((a, b) => a.price - b.price);
    if (sort === "desc") out = [...out].sort((a, b) => b.price - a.price);
    return filters ? out : out.slice(0, 6);
  }, [filters, scope, sort]);

  const title = filters
    ? list.length
      ? t.results.fits
      : t.results.widen
    : scope === "both"
      ? t.results.selection
      : t.results.selectedIn(t.countries[scope]);

  const items: ReactNode[] = list.map((l, i) => (
    <PropertyCard key={`${searchId}-${l.id}`} l={l} filters={filters} index={i} />
  ));
  if (!list.length) {
    items.push(
      <div className="empty" key="empty">
        <h3>{t.results.emptyTitle}</h3>
        <p>{t.results.emptyText}</p>
      </div>,
      <AdvisorBlock key="advisor" hasResults={false} query={query} />,
    );
  } else {
    items.splice(
      Math.min(list.length, 3),
      0,
      <AdvisorBlock key="advisor" hasResults query={query} />,
    );
  }

  return (
    <section className={`results wrap${filters ? " is-ai" : ""}`} id="results" aria-live="polite">
      {filters && (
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
                    onClick={() => searchActions.removeFilter(key)}
                  >
                    <Icon name="x" />
                  </button>
                )}
              </span>
            ))}
          </div>
        </div>
      )}
      <div className="results-bar">
        <h2>{title}</h2>
        <div>
          <span className="count num">{t.results.count(list.length)}</span> ·{" "}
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
      <div className="listing-grid">{items}</div>
      <div className="results-more">
        <a className="btn btn-line" href="#results">
          {t.results.viewAll} <Icon name="arrow" />
        </a>
      </div>
    </section>
  );
}
