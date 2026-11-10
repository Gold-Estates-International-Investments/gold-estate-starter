import { Icon } from "@/components/icons";
import { board } from "@/data/gold-estates";
import { scrollToId, timeIn, useNow, useReducedMotion, useReveal } from "@/hooks/use-departures";
import { useI18n } from "@/i18n";
import { searchActions } from "@/lib/search-store";

/** "Departures from Brussels": the region navigation, styled as a departure board. */
export function DepartureBoard() {
  const { t } = useI18n();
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
              <th className="hide-sm">{t.board.localTime}</th>
              <th>
                <span className="visually-hidden">{t.board.open}</span>
              </th>
            </tr>
          </thead>
          <tbody>
            {board.map((r, i) => (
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
                </td>
                <td className="hide-md">
                  <span className="muted">{t.board.known[r.region] ?? r.known}</span>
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
        <p className="board-note">{t.board.note}</p>
      </div>
    </section>
  );
}
