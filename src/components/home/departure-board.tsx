import { Icon } from "@/components/icons";
import { board, type BoardRow } from "@/data/gold-estates";
import { scrollToId, timeIn, useNow, useReducedMotion, useReveal } from "@/hooks/use-departures";
import { useI18n } from "@/i18n";
import { searchActions } from "@/lib/search-store";

/** Regions with fewer homes than this stay off the board (they are still searchable). */
const MIN_HOMES = 10;

/**
 * Board rows: Spanish regions from the database (most homes first, with their count), then
 * the Dubai destinations. A region that appears in a feed shows up by itself. Without counts
 * (database unavailable) the board falls back to the fixed list.
 */
function boardRows(counts: Record<string, number>): Array<BoardRow & { homes?: number }> {
  const spain = Object.entries(counts)
    .filter(([, n]) => n >= MIN_HOMES)
    .sort((a, b) => b[1] - a[1])
    .map(([region, homes]) => {
      const meta = board.find((b) => b.region === region);
      return {
        c: "es" as const,
        region,
        known: meta?.known ?? "",
        flight: meta?.flight ?? "",
        tz: meta?.tz ?? "Europe/Madrid",
        homes,
      };
    });
  const fixedSpain = board.filter(
    (b) =>
      b.c === "es" &&
      ["Costa Blanca North", "Costa Blanca South", "Costa del Sol", "Costa de Tenerife"].includes(
        b.region,
      ),
  );
  return [...(spain.length ? spain : fixedSpain), ...board.filter((b) => b.c === "ae")];
}

/** "Departures from Brussels": the region navigation, styled as a departure board. */
export function DepartureBoard({ counts = {} }: { counts?: Record<string, number> }) {
  const { t, locale } = useI18n();
  const rows = boardRows(counts);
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
          <h2>{t.board.title}</h2>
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
                      {t.board.homesCount(r.homes.toLocaleString(locale.intl))}
                    </span>
                  )}
                </td>
                <td className="hide-md">
                  <span className="muted">{t.board.known[r.region] ?? r.known}</span>
                </td>
                <td className="hide-sm">
                  <span className="muted num">{r.flight ? `≈ ${r.flight}` : ""}</span>
                </td>
                <td className="hide-sm board-homes">
                  {r.homes != null ? (
                    <span className="num">
                      {t.board.homesCount(r.homes.toLocaleString(locale.intl))}
                    </span>
                  ) : (
                    <span className="muted">—</span>
                  )}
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
