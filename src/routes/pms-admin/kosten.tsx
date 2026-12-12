import { useQuery } from "@tanstack/react-query";
import { createFileRoute } from "@tanstack/react-router";
import { useMemo, useState } from "react";
import { db } from "@/lib/pms/db";

export const Route = createFileRoute("/pms-admin/kosten")({
  component: CostsPage,
});

/**
 * PMS → Kosten (db/pms/083): what the automatic tasks cost at Anthropic, per day, per month and
 * per task, from what every script saves after a run (scripts/pms-import/usage.mjs). List
 * prices in dollars; the invoice can differ a little (taxes, rounding).
 */
interface Row {
  day: string;
  task: string;
  model: string;
  calls: number;
  input_tokens: number;
  output_tokens: number;
  web_searches: number;
  cost_usd: number;
}

const TASKS: Record<string, string> = {
  "property-texts": "Woningteksten (uniek, 7 talen)",
  // Old and new articles are one job with one monthly budget (scripts/pms-import/blog-match.mjs).
  "blog-refresh": "Blogartikels (oud en nieuw)",
  "write-blog": "Blogartikels (oud en nieuw)",
  "write-guide": "Nieuwe gidsen",
  "expand-guides": "Gidsen uitbreiden",
  "guides-translate": "Gidsen vertalen",
  "guide-pdf": "Gids-pdf's",
  "market-report": "Marktbarometer",
  social: "Social posts",
  top3: "Top 3",
  "area-texts": "Gemeenteteksten (7 talen)",
  "blog-targets": "Blogindeling",
  "blog-cta": "Blog-CTA's",
  "seo-ideas": "SEO-ideeën",
  "fix-covers": "Coverfoto's",
};
const MODELS: Record<string, string> = {
  "claude-opus-5-5": "Opus",
  "claude-sonnet-5-5": "Sonnet",
  "claude-haiku-5-5": "Haiku",
};
const usd = (n: number) =>
  `$${n.toLocaleString("nl-BE", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;

function CostsPage() {
  const [days, setDays] = useState(31);
  const q = useQuery({
    queryKey: ["pms", "costs", days],
    queryFn: async () => {
      const r = await db.rpc("api_usage_daily" as never, { _days: days } as never);
      if (r.error) throw new Error(r.error.message);
      return ((r.data ?? []) as Row[]).map((x) => ({ ...x, cost_usd: Number(x.cost_usd) }));
    },
  });
  const rows = useMemo(() => q.data ?? [], [q.data]);
  const total = rows.reduce((s, r) => s + r.cost_usd, 0);
  const perDay = useMemo(() => {
    const m = new Map<string, number>();
    for (const r of rows) m.set(r.day, (m.get(r.day) ?? 0) + r.cost_usd);
    return [...m.entries()].sort((a, b) => b[0].localeCompare(a[0]));
  }, [rows]);
  const perTask = useMemo(() => {
    const m = new Map<string, { cost: number; calls: number; models: Set<string> }>();
    for (const r of rows) {
      const label = TASKS[r.task] ?? r.task;
      const t = m.get(label) ?? { cost: 0, calls: 0, models: new Set<string>() };
      t.cost += r.cost_usd;
      t.calls += Number(r.calls);
      t.models.add(MODELS[r.model] ?? r.model);
      m.set(label, t);
    }
    return [...m.entries()].sort((a, b) => b[1].cost - a[1].cost);
  }, [rows]);
  const daysWithData = perDay.length || 1;
  const perMonth = (total / daysWithData) * 30;
  const maxDay = Math.max(...perDay.map(([, c]) => c), 0.01);

  return (
    <div className="wrap py-8 md:py-12">
      <p className="label text-gold-ink">Automatisering</p>
      <h1 className="mt-2 text-4xl font-light tracking-[-0.03em] md:text-5xl">Kosten</h1>
      <p className="mt-2 max-w-2xl text-sm text-muted-foreground">
        Wat de automatische taken (blogs, gidsen, marktbarometer, woningteksten, social, Top 3)
        kosten bij Anthropic, aan de lijstprijs in dollar. Elke taak noteert dit na elke run. Het
        werk met Claude Code zelf (bouwen en aanpassen) staat hier niet in.
      </p>
      <div className="mt-6 flex gap-2 text-sm">
        {[7, 31, 90].map((d) => (
          <button
            key={d}
            type="button"
            onClick={() => setDays(d)}
            className={`border px-3 py-1.5 ${days === d ? "border-ink bg-ink text-white" : "border-line bg-white"}`}
          >
            {d} dagen
          </button>
        ))}
      </div>
      {q.error && (
        <p className="mt-4 text-sm text-red-700">
          Nog niet beschikbaar: laat db/pms/083_api_usage.sql uitvoeren in AI Studio.
        </p>
      )}
      {!q.error && !rows.length && !q.isLoading && (
        <p className="mt-4 text-sm text-muted-foreground">
          Nog geen gegevens. Na de eerste nachtelijke runs verschijnen hier de kosten.
        </p>
      )}
      {rows.length > 0 && (
        <>
          <div className="mt-6 grid gap-3 sm:grid-cols-3">
            <div className="border border-line bg-white p-4">
              <p className="text-xs text-muted-foreground">Totaal ({days} dagen)</p>
              <p className="mt-1 text-2xl font-light">{usd(total)}</p>
            </div>
            <div className="border border-line bg-white p-4">
              <p className="text-xs text-muted-foreground">Gemiddeld per dag</p>
              <p className="mt-1 text-2xl font-light">{usd(total / daysWithData)}</p>
            </div>
            <div className="border border-line bg-white p-4">
              <p className="text-xs text-muted-foreground">Verwacht per maand</p>
              <p className="mt-1 text-2xl font-light">{usd(perMonth)}</p>
            </div>
          </div>

          <section className="mt-8 border border-line bg-white">
            <h2 className="border-b border-line px-4 py-3 font-medium">Per taak</h2>
            <table className="w-full text-sm">
              <thead className="text-left text-xs text-muted-foreground">
                <tr>
                  <th className="px-4 py-2">Taak</th>
                  <th className="px-2 py-2">Model</th>
                  <th className="px-2 py-2 text-right">Oproepen</th>
                  <th className="px-4 py-2 text-right">Kost</th>
                </tr>
              </thead>
              <tbody>
                {perTask.map(([task, t]) => (
                  <tr key={task} className="border-t border-line">
                    <td className="px-4 py-2">{task}</td>
                    <td className="px-2 py-2 text-muted-foreground">{[...t.models].join(", ")}</td>
                    <td className="num px-2 py-2 text-right">{t.calls.toLocaleString("nl-BE")}</td>
                    <td className="num px-4 py-2 text-right">{usd(t.cost)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </section>

          <section className="mt-8 border border-line bg-white">
            <h2 className="border-b border-line px-4 py-3 font-medium">Per dag</h2>
            <ul className="px-4 py-3">
              {perDay.map(([day, cost]) => (
                <li
                  key={day}
                  className="grid grid-cols-[96px_1fr_72px] items-center gap-3 py-1 text-sm"
                >
                  <span className="text-muted-foreground">
                    {new Date(day).toLocaleDateString("nl-BE")}
                  </span>
                  <span className="h-2 bg-paper">
                    <span
                      className="block h-2 bg-gold"
                      style={{ width: `${Math.max(2, (cost / maxDay) * 100)}%` }}
                    />
                  </span>
                  <span className="num text-right">{usd(cost)}</span>
                </li>
              ))}
            </ul>
          </section>
        </>
      )}
    </div>
  );
}
