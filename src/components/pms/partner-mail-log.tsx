import { useQuery } from "@tanstack/react-query";
import { useState } from "react";
import { db } from "@/lib/pms/db";
import { mailDays, mailProblem, type MailLogRow } from "@/lib/pms/partner-mail-log";

/** PMS → SEO & Content → Links: which partner got which mail, per day. Loaded when opened. */

const dayName = (day: string) =>
  new Date(`${day}T12:00:00Z`).toLocaleDateString("nl-BE", {
    weekday: "long",
    day: "numeric",
    month: "long",
    year: "numeric",
  });
const head = "cursor-pointer py-2 text-xs";

export function PartnerMailLog() {
  const [open, setOpen] = useState(false);
  const q = useQuery({
    queryKey: ["pms", "links", "mail-log"],
    enabled: open,
    queryFn: async () => {
      const rows: MailLogRow[] = [];
      for (let from = 0; ; from += 1000) {
        const r = await db
          .from("link_prospects")
          .select("id, name, email, page_town, mailed_at, reminded_at, outreach_error")
          .or("mailed_at.not.is.null,outreach_error.not.is.null")
          .order("id")
          .range(from, from + 999);
        if (r.error) throw r.error;
        rows.push(...((r.data ?? []) as MailLogRow[]));
        if ((r.data ?? []).length < 1000) return rows;
      }
    },
  });
  const days = mailDays(q.data ?? []);
  const problems = (q.data ?? []).filter((r) => r.outreach_error);
  const row = "border-t border-line align-top";
  return (
    <details
      className="bg-white p-3"
      onToggle={(e) => {
        if (e.target === e.currentTarget) setOpen(e.currentTarget.open);
      }}
    >
      <summary className="cursor-pointer text-sm">
        <strong>Verzendlogboek van de partnermails</strong>
      </summary>
      <p className="mt-1 text-xs text-muted-foreground">
        Alleen zichtbaar voor wie in het PMS is aangemeld.
      </p>
      {q.isLoading && <p className="mt-2 text-xs text-muted-foreground">Laden…</p>}
      {q.error && (
        <p className="mt-2 text-xs text-[#b3261e]" role="alert">
          Het logboek kan niet geladen worden: {(q.error as { message?: string }).message}
        </p>
      )}
      {q.data && days.length === 0 && (
        <p className="mt-2 text-xs text-muted-foreground">Nog geen mails verstuurd.</p>
      )}
      <div className="mt-2 divide-y divide-line">
        {days.map(({ day, mails }, i) => (
          <details key={day} open={i === 0}>
            <summary className={head}>
              <strong className="capitalize">{dayName(day)}</strong>
              <span className="text-muted-foreground">
                {" "}
                · {mails.length} verstuurd ({mails.filter((m) => m.step === "eerste mail").length}{" "}
                eerste mails, {mails.filter((m) => m.step === "herinnering").length} herinneringen)
              </span>
            </summary>
            <div className="overflow-x-auto pb-3">
              <table className="w-full text-xs">
                <tbody>
                  {mails.map((m) => (
                    <tr key={m.key} className={row}>
                      <td className="py-1 pr-3">{m.name}</td>
                      <td className="py-1 pr-3">{m.town}</td>
                      <td className="py-1 pr-3">{m.email}</td>
                      <td className="whitespace-nowrap py-1">{m.step}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </details>
        ))}
        {problems.length > 0 && (
          <details>
            <summary className={head}>
              <strong>Niet verstuurd of teruggekomen</strong>
              <span className="text-muted-foreground"> · {problems.length} partners</span>
            </summary>
            <div className="overflow-x-auto pb-3">
              <table className="w-full text-xs">
                <tbody>
                  {problems.map((r) => (
                    <tr key={r.id} className={row}>
                      <td className="py-1 pr-3">{r.name}</td>
                      <td className="py-1 pr-3">{r.page_town}</td>
                      <td className="py-1 pr-3">{r.email}</td>
                      <td className="py-1">{mailProblem(r.outreach_error ?? "")}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </details>
        )}
      </div>
    </details>
  );
}
