import { useNavigate, useSearch } from "@tanstack/react-router";
import { recordSearch } from "@/lib/interest";
import { languageLinks, shareMeta } from "@/lib/seo";
import { useEffect, useState, type FormEvent } from "react";
import { z } from "zod";
import { Icon } from "@/components/icons";
import {
  ListingGrid,
  PlaceNote,
  RelaxNote,
  UnderstoodBar,
  withPlace,
  withoutRelaxed,
} from "@/components/home/results";
import { Talk } from "@/components/home/sections";
import type { Scope } from "@/data/gold-estates";
import { dictionaries, listingsPath, locales, useI18n, type Locale } from "@/i18n";
import { parseQuery, type FilterKey, type Filters } from "@/lib/property-search";
import { loadListings, useListings, type ListingResult, type Sort } from "@/lib/use-listings";

/**
 * Listings page in every language: /properties, /nl/aanbod, /nl-be/aanbod, /fr/biens,
 * /es/propiedades, /pl/nieruchomosci, /de/immobilien. The search lives in the URL
 * (?q=…&scope=…&sort=…&page=…), so every result page can be shared and indexed.
 */
const PAGE_SIZE = 24;
const FILTER_KEYS = ["region", "type", "beds", "max", "sea", "golf", "status", "yield"] as const;

export const searchSchema = z.object({
  q: z.string().max(300).optional().catch(undefined),
  scope: z.enum(["es", "ae", "both"]).optional().catch(undefined),
  sort: z.enum(["match", "asc", "desc"]).optional().catch(undefined),
  page: z.number().int().min(1).max(1000).optional().catch(undefined),
  /** Filters the visitor removed from what the search understood. */
  off: z.string().max(100).optional().catch(undefined),
  /** Arrived from an old link to a home that is no longer online (src/lib/legacy-redirects). */
  gone: z.enum(["sold", "gone"]).optional().catch(undefined),
});
export type Search = z.infer<typeof searchSchema>;

function filtersFor(search: Search): Filters | null {
  const scope: Scope = search.scope ?? "both";
  if (!search.q) return search.scope ? { scope } : null;
  // A scope in the address means the visitor clicked Spain / Dubai / Both: that choice wins.
  const f = parseQuery(search.q, scope, search.scope != null);
  for (const key of (search.off ?? "").split(",")) {
    if ((FILTER_KEYS as readonly string[]).includes(key)) delete f[key as FilterKey];
    if (key === "max") delete f.around;
    // The place chip removed: search without the town as well.
    if (key === "region") delete f.text;
  }
  return f;
}

export function loadListingsPage(locale: Locale, search: Search) {
  const filters = filtersFor(search);
  return loadListings({
    locale,
    scope: filters?.scope ?? search.scope ?? "both",
    // Without a search the page shows everything (not only the featured selection).
    filters: filters ?? { scope: "both" },
    sort: search.sort ?? "match",
    page: search.page ?? 1,
    pageSize: PAGE_SIZE,
  });
}

export function listingsHead(code: Locale, search: Search) {
  const t = dictionaries[code];
  const page = search.page ?? 1;
  return {
    meta: [
      { title: page > 1 ? `${t.listings.metaTitle} (${page})` : t.listings.metaTitle },
      { name: "description", content: t.listings.metaDescription },
      ...shareMeta({
        code,
        title: t.listings.metaTitle,
        description: t.listings.metaDescription,
        path: listingsPath(code),
      }),
      // Search variations are not separate pages for Google; the plain list is.
      ...(search.q ? [{ name: "robots", content: "noindex, follow" }] : []),
    ],
    links: languageLinks(
      code,
      listingsPath,
      undefined,
      page > 1 && !search.q ? `${listingsPath(code)}?page=${page}` : listingsPath(code),
    ),
  };
}

export function ListingsView({ initial }: { initial: ListingResult }) {
  const { t, locale } = useI18n();
  const search = useSearch({ strict: false }) as Search;
  const navigate = useNavigate();
  const filters = filtersFor(search);
  // Remembered for the weekly mail (src/lib/interest.ts).
  useEffect(() => {
    if (filters)
      recordSearch({
        scope: filters.scope,
        region: filters.region,
        type: filters.type,
        beds: filters.beds,
        max: filters.max,
      });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [JSON.stringify(filters)]);
  const scope: Scope = filters?.scope ?? search.scope ?? "both";
  const sort: Sort = search.sort ?? "match";
  const page = search.page ?? 1;
  const [text, setText] = useState(search.q ?? "");
  useEffect(() => setText(search.q ?? ""), [search.q]);

  const req = {
    locale: locale.code,
    scope,
    filters: filters ?? { scope: "both" as Scope },
    sort,
    page,
    pageSize: PAGE_SIZE,
  };
  const data = useListings(req, initial);
  const list = data.data?.items ?? [];
  const total = data.data?.total ?? 0;
  const pages = Math.max(1, Math.ceil(total / PAGE_SIZE));

  const go = (patch: Partial<Search>) =>
    void navigate({
      to: ".",
      // The listings page's own search (other routes use "sort" for other things).
      search: ((s: Search) => ({ ...s, page: undefined, ...patch })) as never,
      resetScroll: false,
    });
  const onSubmit = (e: FormEvent) => {
    e.preventDefault();
    // New words: the country follows the words again (until a country is clicked).
    go({ q: text.trim() || undefined, off: undefined, scope: undefined });
  };
  const removeFilter = (key: FilterKey) => {
    const off = new Set((search.off ?? "").split(",").filter(Boolean));
    off.add(key);
    go({ off: [...off].join(",") });
  };
  const toPage = (p: number) => {
    void navigate({
      to: ".",
      search: ((s: Search) => ({ ...s, page: p > 1 ? p : undefined })) as never,
    });
  };

  const scopes: Array<{ value: Scope; label: string }> = [
    { value: "es", label: t.countries.es },
    { value: "ae", label: t.countries.ae },
    { value: "both", label: t.hero.both },
  ];

  return (
    <>
      <main id="top" className="listings-page">
        {search.gone && (
          <aside className="gone-note wrap" role="status">
            <div>
              <p className="gone-note-title">
                {search.gone === "sold" ? t.gone.sold : t.gone.notAvailable}
              </p>
              <p>
                {total > 0
                  ? t.gone.found(total, search.q ?? "", total.toLocaleString(locale.intl))
                  : t.gone.none(search.q ?? "")}
              </p>
            </div>
            <a className="btn btn-gold" href="#talk">
              {t.gone.cta} <Icon name="arrow" />
            </a>
          </aside>
        )}
        <section className="listings-head wrap">
          <h1>{t.listings.title}</h1>
          <p className="listings-intro">{t.listings.intro(scope)}</p>
          <form className="ask ask-inline" role="search" autoComplete="off" onSubmit={onSubmit}>
            <div className="ask-scope" role="group" aria-label={t.search.searchIn}>
              {scopes.map((b) => (
                <button
                  key={b.value}
                  type="button"
                  aria-pressed={scope === b.value}
                  onClick={() => go({ scope: b.value })}
                >
                  {b.label}
                </button>
              ))}
            </div>
            <label className="ask-field">
              <Icon name="spark" className="spark" />
              <span className="visually-hidden">{t.search.fieldLabel}</span>
              <input
                type="text"
                value={text}
                onChange={(e) => setText(e.target.value)}
                placeholder={t.search.examples[0]}
              />
            </label>
            <button className="btn btn-ink" type="submit">
              {t.search.find} <Icon name="arrow" />
            </button>
          </form>
        </section>

        <section
          className={`results wrap${search.q ? " is-ai" : ""}${data.isFetching ? " is-loading" : ""}`}
          id="results"
          aria-live="polite"
          aria-busy={data.isFetching}
        >
          {search.q && filters && (
            <UnderstoodBar
              filters={withPlace(filters, data.data?.place)}
              query={search.q}
              scope={scope}
              searchId={0}
              onRemove={removeFilter}
            />
          )}
          {search.q && <PlaceNote place={data.data?.place} />}
          {search.q && filters && <RelaxNote filters={filters} relaxed={data.data?.relaxed} />}
          <div className="results-bar">
            <h2>
              {search.q
                ? list.length && !data.data?.relaxed?.length
                  ? t.results.fits
                  : t.results.widen
                : ""}
            </h2>
            <div>
              <span className="count num">{t.results.count(total)}</span> ·{" "}
              <label>
                <span className="visually-hidden">{t.results.sort}</span>
                <select
                  value={sort}
                  onChange={(e) =>
                    go({ sort: e.target.value === "match" ? undefined : (e.target.value as Sort) })
                  }
                >
                  <option value="match">{t.results.sortMatch}</option>
                  <option value="asc">{t.results.sortAsc}</option>
                  <option value="desc">{t.results.sortDesc}</option>
                </select>
              </label>
            </div>
          </div>
          <ListingGrid
            list={list}
            filters={search.q && filters ? withoutRelaxed(filters, data.data?.relaxed) : null}
            query={search.q ?? ""}
            searchId={0}
            eager
          />
          {pages > 1 && (
            <nav className="pager" aria-label={t.listings.page(page, pages)}>
              <button
                type="button"
                className="btn btn-line"
                disabled={page <= 1}
                onClick={() => toPage(page - 1)}
              >
                {t.listings.prev}
              </button>
              <span className="num">{t.listings.page(page, pages)}</span>
              <button
                type="button"
                className="btn btn-line"
                disabled={page >= pages}
                onClick={() => toPage(page + 1)}
              >
                {t.listings.next} <Icon name="arrow" />
              </button>
            </nav>
          )}
        </section>
        <Talk />
      </main>
    </>
  );
}
