import { useRef } from "react";
import { PropertyCard } from "@/components/home/results";
import { Icon } from "@/components/icons";
import { useI18n } from "@/i18n";
import { useListings } from "@/lib/use-listings";

/** Homes in the same town (or nearby, or region) and price range, as a row you can scroll or swipe. */
export function SimilarHomes({
  reference,
  region,
  town,
  price,
}: {
  reference: string;
  region: string | null;
  /** In the same town first, else nearby, else the region (src/lib/places.ts). */
  town?: string | null;
  price: number | null;
}) {
  const { t, locale } = useI18n();
  const row = useRef<HTMLDivElement>(null);
  // Dubai homes get similar Dubai homes, Spanish homes Spanish ones.
  const scope = /dubai/i.test(`${reference} ${region ?? ""}`) ? "ae" : "es";
  const { data } = useListings({
    locale: locale.code,
    scope,
    filters: {
      scope,
      ...(region ? { region } : {}),
      ...(town ? { text: town } : {}),
      ...(price ? { max: Math.round(price * 1.5) } : {}),
    },
    sort: "match",
    page: 1,
    pageSize: 10,
  });
  const items = (data?.items ?? []).filter((l) => l.id !== reference).slice(0, 8);
  if (!items.length) return null;

  const go = (d: number) => {
    const el = row.current;
    const card = el?.firstElementChild as HTMLElement | undefined;
    if (el && card) el.scrollBy({ left: d * (card.offsetWidth + 24), behavior: "smooth" });
  };

  return (
    <section className="pd-similar" aria-labelledby="similar-title">
      <div className="wrap">
        <div className="results-bar">
          <h2 id="similar-title">{t.detail.similar}</h2>
          <div className="pd-similar-nav">
            <button type="button" aria-label={t.detail.prev} onClick={() => go(-1)}>
              <Icon name="left" />
            </button>
            <button type="button" aria-label={t.detail.next} onClick={() => go(1)}>
              <Icon name="arrow" />
            </button>
          </div>
        </div>
      </div>
      <div className="pd-similar-row" ref={row}>
        {items.map((l, i) => (
          <PropertyCard key={l.id} l={l} filters={null} index={i} bookOnDetail />
        ))}
      </div>
    </section>
  );
}
