import { useQuery } from "@tanstack/react-query";
import { Link } from "@tanstack/react-router";
import { useState } from "react";
import { getDayOverview } from "./day-overview.functions";
import type { DayCounts, OverviewDay } from "./day-overview.server";

const CONTENT: Array<[keyof DayCounts, string]> = [
  ["guides", "Gidsen"],
  ["articles", "Nieuwe blogs"],
  ["refreshed", "Blogs vernieuwd"],
  ["boosts", "Pagina's aangevuld (Top 3)"],
  ["towns", "Gemeenteteksten"],
  ["places", "Bedrijfspagina's"],
  ["social", "Social posts"],
  ["partnerMails", "Partnermails"],
  ["homeMails", "Woningmails"],
];

const noon = (day: string) => new Date(`${day}T12:00:00Z`);
const short = (day: string) =>
  noon(day).toLocaleDateString("nl-BE", { weekday: "short", day: "numeric", timeZone: "UTC" });
const long = (day: string) =>
  noon(day).toLocaleDateString("nl-BE", {
    weekday: "long",
    day: "numeric",
    month: "long",
    timeZone: "UTC",
  });

const problemsOf = (d: OverviewDay) => d.import.problems.length + (d.tasks?.length ?? 0);

/** The feeds import at 22:17: before that, today's column has nothing to show yet. */
const importPending = (d: OverviewDay) =>
  d.today && d.import.ok === 0 && d.import.problems.length === 0;

/** What went online per day (00:00-24:00), the property import and the tasks: the last 7 days. */
export function DayOverview() {
  const [picked, setPicked] = useState<string | null>(null);
  const q = useQuery({
    queryKey: ["pms", "day-overview"],
    queryFn: () => getDayOverview(),
    staleTime: 5 * 60_000,
    refetchInterval: 15 * 60_000,
  });
  // Today first: on a phone only the first columns are in view.
  const days = [...(q.data ?? [])].reverse();
  const sel = days.find((d) => d.day === picked) ?? days[0];

  const cell = (d: OverviewDay, value: string | number, bad = false) => (
    <td
      key={d.day}
      className={`num px-2 py-2 text-right md:px-3 ${d.day === sel?.day ? "bg-[var(--ap-gold-soft)]" : ""} ${
        bad ? "font-semibold text-[var(--ap-red)]" : value === 0 ? "text-muted-foreground" : ""
      }`}
    >
      {value}
    </td>
  );
  const head = (label: string) => (
    <th
      scope="row"
      className="sticky left-0 max-w-36 bg-white py-2 pl-5 pr-2 text-left font-normal md:max-w-none"
    >
      {label}
    </th>
  );
  const group = (label: string) => (
    <tr className="border-t border-line">
      <th
        scope="colgroup"
        colSpan={days.length + 1}
        className="px-5 pb-1 pt-4 text-left text-xs font-semibold text-muted-foreground"
      >
        {label}
      </th>
    </tr>
  );

  return (
    <>
      <div className="ap-sect">
        <h2 id="days-h">Per dag</h2>
        <span>{q.isLoading ? "laden…" : "van 0 tot 24 uur, laatste 7 dagen"}</span>
      </div>
      <section className="ap-list" aria-labelledby="days-h">
        {q.error ? <p className="ap-empty">Kon het dagoverzicht niet laden.</p> : null}
        {q.isLoading ? <p className="ap-empty">Laden…</p> : null}
        {sel ? (
          <>
            <div className="overflow-x-auto">
              <table className="w-full min-w-[560px] md:min-w-[680px] text-sm">
                <thead>
                  <tr>
                    <td className="sticky left-0 bg-white" />
                    {days.map((d) => (
                      <th key={d.day} scope="col" className="px-1 pt-3 text-right">
                        <button
                          type="button"
                          aria-pressed={d.day === sel.day}
                          onClick={() => setPicked(d.day)}
                          className={`min-h-11 rounded-lg px-2 font-semibold hover:bg-[var(--ap-gold-soft)] ${
                            d.day === sel.day ? "bg-[var(--ap-gold-soft)]" : ""
                          }`}
                        >
                          {d.today ? "vandaag" : short(d.day)}
                        </button>
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {group("Online gezet en verstuurd")}
                  {CONTENT.map(([k, label]) => (
                    <tr key={k}>
                      {head(label)}
                      {days.map((d) => cell(d, d.counts[k]))}
                    </tr>
                  ))}
                  {group("Import van de panden (22:17)")}
                  {(
                    [
                      ["created", "Nieuw"],
                      ["updated", "Gewijzigd"],
                      ["removed", "Verwijderd"],
                    ] as const
                  ).map(([k, label]) => (
                    <tr key={k}>
                      {head(label)}
                      {days.map((d) => cell(d, importPending(d) ? "–" : d.import[k]))}
                    </tr>
                  ))}
                  <tr>
                    {head("Feeds goed gelopen")}
                    {days.map((d) =>
                      cell(
                        d,
                        importPending(d) ? "–" : `${d.import.ok}/${d.import.feeds}`,
                        d.import.problems.length > 0,
                      ),
                    )}
                  </tr>
                  {group("Taken")}
                  <tr>
                    {head("Mislukt of niet gestart")}
                    {days.map((d) =>
                      cell(d, d.tasks ? d.tasks.length : "?", (d.tasks?.length ?? 0) > 0),
                    )}
                  </tr>
                </tbody>
              </table>
            </div>
            <div className="border-t border-line px-5 py-4" aria-live="polite">
              <div className="ap-t first-letter:uppercase">{long(sel.day)}</div>
              {sel.titles.map((t) => (
                <div key={t} className="ap-d">
                  {t}
                </div>
              ))}
              {sel.import.problems.map((t) => (
                <div key={t} className="ap-s is-red">
                  Import {t}
                </div>
              ))}
              {(sel.tasks ?? []).map((t) => (
                <div key={t.label} className="ap-s is-red">
                  {t.url ? (
                    <a href={t.url} target="_blank" rel="noreferrer" className="underline">
                      {t.label}: {t.problem}
                    </a>
                  ) : (
                    `${t.label}: ${t.problem}`
                  )}
                </div>
              ))}
              {sel.tasks === null ? (
                <div className="ap-d">
                  De taken konden niet bij GitHub nagekeken worden. Zie{" "}
                  <Link to="/pms-admin/planning" className="underline">
                    Planning
                  </Link>
                  .
                </div>
              ) : problemsOf(sel) === 0 ? (
                <div className="ap-s is-grn">
                  {sel.today ? "Tot nu toe liep alles goed." : "Alles liep goed."}
                </div>
              ) : null}
            </div>
          </>
        ) : null}
      </section>
    </>
  );
}
