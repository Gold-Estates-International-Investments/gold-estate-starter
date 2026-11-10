import { Icon } from "@/components/icons";
import { board, countryName } from "@/data/gold-estates";
import { scrollToId, timeIn, useNow, useReducedMotion, useReveal } from "@/hooks/use-departures";
import { searchActions } from "@/lib/search-store";

/** "Departures from Brussels": the region navigation, styled as a departure board. */
export function DepartureBoard() {
  const now = useNow(30000);
  const reduce = useReducedMotion();
  const headRef = useReveal<HTMLDivElement>();
  const tableRef = useReveal<HTMLTableElement>();

  const open = (i: number) => {
    const row = board[i];
    if (!row) return;
    searchActions.browse(row.c);
    searchActions.run(row.region);
    scrollToId("results", reduce);
  };

  return (
    <section className="board" id="board">
      <div className="wrap">
        <div className="board-head reveal" ref={headRef}>
          <h2>Departures from Brussels</h2>
          <p>
            Every region we work in, at a glance. Choose a line to see the homes we offer there.
          </p>
        </div>
        <table className="departures reveal" ref={tableRef}>
          <thead>
            <tr>
              <th>Destination</th>
              <th>Region</th>
              <th className="hide-md">Known for</th>
              <th className="hide-sm">Flight</th>
              <th className="hide-sm">Local time</th>
              <th>
                <span className="visually-hidden">Open</span>
              </th>
            </tr>
          </thead>
          <tbody>
            {board.map((r, i) => (
              <tr className="row" key={r.region} onClick={() => open(i)}>
                <td className="dest-cell">
                  <span className="dest">
                    <i />
                    {countryName[r.c]}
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
                </td>
                <td className="hide-md">
                  <span className="muted">{r.known}</span>
                </td>
                <td className="hide-sm">
                  <span className="muted num">≈ {r.flight}</span>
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
        <p className="board-note">
          Flight times are approximate direct flights. Dubai regions are placeholders until Gold
          Estates confirms its selection.
        </p>
      </div>
    </section>
  );
}
