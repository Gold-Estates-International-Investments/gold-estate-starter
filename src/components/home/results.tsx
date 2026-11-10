import { useMemo, useState, type ReactNode } from "react";
import { Icon } from "@/components/icons";
import { contact, countryName, listings, type Listing } from "@/data/gold-estates";
import { filterChips, formatPrice, matches, whyItFits, type Filters } from "@/lib/property-search";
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
  const [saved, setSaved] = useState(false);
  return (
    <article className="card" style={{ animationDelay: `${70 * index + 40}ms` }}>
      <div className="card-media">
        <img src={l.img} alt={`${l.title}, ${l.town}`} loading="lazy" />
        <span className="card-country">{countryName[l.c]}</span>
        <button
          className="fav"
          type="button"
          aria-pressed={saved}
          aria-label={`Save ${l.title}`}
          onClick={() => setSaved((s) => !s)}
        >
          <Icon name="heart" />
        </button>
        {l.sample && <span className="card-sample">Sample listing</span>}
      </div>
      <div className="card-body">
        <div className="card-ref">
          <span>{l.town}</span>
          <span>{l.region}</span>
        </div>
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
            <span>{whyItFits(l, filters)}</span>
          </p>
        ) : (
          <span />
        )}
        <div className="card-foot">
          <span className="price num">{formatPrice(l.price)}</span>
          <a
            className="btn btn-gold"
            href="#talk"
            onClick={() =>
              searchActions.setMessage(
                `I’d like to book a viewing for “${l.title}” (ref. ${l.id}).`,
              )
            }
          >
            Book a viewing <Icon name="arrow" />
          </a>
        </div>
      </div>
    </article>
  );
}

function AdvisorBlock({ hasResults, query }: { hasResults: boolean; query: string }) {
  return (
    <aside className="advisor">
      <div>
        <h3>
          {hasResults
            ? "Not quite it? We search off-market too."
            : "Nothing online yet. That’s where we come in."}
        </h3>
        <p>
          Not every property we sell is on the website. Leave your wish list and an advisor comes
          back with a shortlist within two working days.
        </p>
      </div>
      <div className="advisor-actions">
        <a
          className="btn btn-ink"
          href="#talk"
          onClick={() => query && searchActions.setMessage(`I’m looking for: ${query}`)}
        >
          Let an advisor search <Icon name="arrow" />
        </a>
        <a className="btn btn-line" href={contact.vipPhoneHref}>
          <Icon name="phone" /> VIP line
        </a>
      </div>
    </aside>
  );
}

export function Results() {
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
      ? "Here’s what fits"
      : "Let’s widen the search"
    : scope === "both"
      ? "This week’s selection"
      : "Selected in " + countryName[scope];

  const items: ReactNode[] = list.map((l, i) => (
    <PropertyCard key={`${searchId}-${l.id}`} l={l} filters={filters} index={i} />
  ));
  if (!list.length) {
    items.push(
      <div className="empty" key="empty">
        <h3>No exact match online.</h3>
        <p>Remove a filter above, or let us look for you.</p>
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
          <q>
            {query || "Everything in " + (scope === "both" ? "Spain & Dubai" : countryName[scope])}
          </q>
          <div className="understood-row">
            <span className="understood-label">
              <Icon name="spark" className="spark" />
              Understood
            </span>
            {filterChips(filters).map(([key, label], i) => (
              <span
                className="fchip"
                key={`${searchId}-${key}`}
                style={{ animationDelay: `${i * 90}ms` }}
              >
                {label}
                {key !== "scope" && (
                  <button
                    type="button"
                    aria-label={`Remove ${label}`}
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
          <span className="count num">
            {list.length} {list.length === 1 ? "property" : "properties"}
          </span>{" "}
          ·{" "}
          <label>
            <span className="visually-hidden">Sort</span>
            <select value={sort} onChange={(e) => setSort(e.target.value as Sort)}>
              <option value="match">Best match</option>
              <option value="asc">Price, low to high</option>
              <option value="desc">Price, high to low</option>
            </select>
          </label>
        </div>
      </div>
      <div className="listing-grid">{items}</div>
      <div className="results-more">
        <a className="btn btn-line" href="#results">
          View all properties <Icon name="arrow" />
        </a>
      </div>
    </section>
  );
}
