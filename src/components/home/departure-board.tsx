import { Icon } from "@/components/icons";
import { board, type BoardRow } from "@/data/gold-estates";
import type { RegionCounts } from "@/lib/listings.server";
import { scrollToId, timeIn, useNow, useReducedMotion, useReveal } from "@/hooks/use-departures";
import { useI18n } from "@/i18n";
import { searchActions } from "@/lib/search-store";
import { AirportPicker } from "@/components/home/airport-picker";
import type { FlightTable } from "@/data/airports";
import { settleAirport, useAirport } from "@/lib/airport";
import { useEffect } from "react";

/** Regions with fewer homes than this stay off the board (they are still searchable). */
const MIN_HOMES = 10;

/**
 * Board rows: Spanish regions from the database (most homes first, with their count), then
 * the Dubai destinations. A region that appears in a feed shows up by itself. Without counts
 * (database unavailable) the board falls back to the fixed list.
 */
function boardRows(counts: RegionCounts): Array<BoardRow & { homes?: number }> {
  const fromDb = (c: "es" | "ae", min: number) =>
    Object.entries(counts[c])
      .filter(([, n]) => n >= min)
      .sort((a, b) => b[1] - a[1])
      .map(([region, homes]) => {
        const meta = board.find((b) => b.region === region);
        return {
          c,
          region,
          known: meta?.known ?? "",
          flight: meta?.flight ?? (c === "ae" ? "6 h 30 · DXB" : ""),
          tz: meta?.tz ?? (c === "ae" ? "Asia/Dubai" : "Europe/Madrid"),
          homes,
        };
      });
  const spain = fromDb("es", MIN_HOMES);
  // Dubai: the communities with the most projects (a project counts as one line).
  const dubai = fromDb("ae", 3).slice(0, 6);
  const fixedSpain = board.filter(
    (b) =>
      b.c === "es" &&
      ["Costa Blanca North", "Costa Blanca South", "Costa del Sol", "Costa de Tenerife"].includes(
        b.region,
      ),
  );
  return [
    ...(spain.length ? spain : fixedSpain),
    ...(dubai.length ? dubai : board.filter((b) => b.c === "ae")),
  ];
}

/** "Departures from Brussels": the region navigation, styled as a departure board. */
export function DepartureBoard({
  counts = { es: {}, ae: {} },
  flights = {},
}: {
  counts?: RegionCounts;
  flights?: FlightTable;
}) {
  const { t, locale } = useI18n();
  const rows = boardRows(counts);
  // Departure airport: largest of the country first, then in turn per visit, or the
  // visitor's own choice (src/lib/airport.ts).
  const airport = useAirport(locale.code);
  useEffect(() => settleAirport(locale.code, flights), [locale.code, flights]);
  const hasTable = Object.keys(flights).length > 0;
  /** "2 h 20 · ALC" from the chosen airport, or "with a connection". */
  const flightFor = (fixed: string) => {
    const to = fixed.match(/([A-Z]{3})\s*$/)?.[1];
    if (!to || !hasTable) return fixed ? `≈ ${fixed}` : "";
    const r = flights[airport.code]?.[to as keyof FlightTable[string]];
    if (!r) return fixed ? `≈ ${fixed}` : "";
    if (!r.direct || !r.minutes) return `${t.board.connection} · ${to}`;
    const h = Math.floor(r.minutes / 60);
    const m = String(r.minutes % 60).padStart(2, "0");
    return `≈ ${h} ${t.board.hourUnit} ${m} · ${to}`;
  };
  const now = useNow(30000);
  const reduce = useReducedMotion();
  const headRef = useReveal<HTMLDivElement>();
  const tableRef = useReveal<HTMLTableElement>();

  const open = (i: number) => {
    const row = rows[i];
    if (!row) return;
    searchActions.region(row.c, row.region);
    scrollToId("results", reduce);
  };

  return (
    <section className="board" id="board">
      <div className="wrap">
        <div className="board-head reveal" ref={headRef}>
          <h2>
            <AirportPicker code={airport.code} />
          </h2>
          <p>{t.board.intro}</p>
        </div>
        <table className="departures reveal" ref={tableRef}>
          <thead>
            <tr>
              <th>{t.board.destination}</th>
              <th>{t.board.region}</th>
              <th className="hide-md">{t.board.knownFor}</th>
              <th className="hide-sm">{t.board.flight}</th>
              <th className="hide-sm board-homes-head">{t.board.homes}</th>
              <th className="hide-sm">{t.board.localTime}</th>
              <th>
                <span className="visually-hidden">{t.board.open}</span>
              </th>
            </tr>
          </thead>
          <tbody>
            {rows.map((r, i) => (
              <tr className="row" key={r.region} onClick={() => open(i)}>
                <td className="dest-cell">
                  <span className="dest">
                    <i />
                    {t.countries[r.c]}
                  </span>
                </td>
                <td>
                  <a
                    href="#results"
                    className="region"
                    onClick={(e) => {
                      e.preventDefault();
                      e.stopPropagation();
                      open(i);
                    }}
                  >
                    {r.region}
                  </a>
                  {r.homes != null && (
                    <span className="board-homes-sm num">
                      {(r.c === "ae" ? t.board.projectsCount : t.board.homesCount)(
                        r.homes.toLocaleString(locale.intl),
                      )}
                    </span>
                  )}
                </td>
                <td className="hide-md">
                  <span className="muted">{t.board.known[r.region] ?? r.known}</span>
                </td>
                <td className="hide-sm">
                  <span className="muted num">{flightFor(r.flight)}</span>
                </td>
                <td className="hide-sm board-homes">
                  <span className="num">
                    {r.homes != null
                      ? (r.c === "ae" ? t.board.projectsCount : t.board.homesCount)(
                          r.homes.toLocaleString(locale.intl),
                        )
                      : ""}
                  </span>
                </td>
                <td className="hide-sm">
                  <span className="num">{timeIn(now, r.tz)}</span>
                </td>
                <td className="go">
                  <span>
                    <Icon name="arrow" />
                  </span>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
        <p className="board-note">{t.board.note}</p>
      </div>
    </section>
  );
}
