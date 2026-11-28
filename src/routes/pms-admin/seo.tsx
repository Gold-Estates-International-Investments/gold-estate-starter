import { keepPreviousData, useQuery } from "@tanstack/react-query";
import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useMemo, useState } from "react";
import { z } from "zod";
import { db } from "@/lib/pms/db";
import { SchemaHint } from "@/lib/pms/schema-hint";

/**
 * PMS → SEO & Content: the Google Search Console figures of gold-estates.com (stored every
 * night by the GitHub Action "SEO", db/pms/051): clicks per day, search terms, opportunities
 * (position 8–15), buyers' questions, pages, kinds of page, languages and countries. A click on
 * a search term shows the pages Google shows for it; a click on a page its search terms
 * (db/pms/061). Plus the weekly list "Wat maken we?".
 */
const searchSchema = z.object({
  days: z.number().int().min(7).max(500).optional().catch(undefined),
  tab: z
    .enum(["queries", "chances", "questions", "pages", "kinds", "langs", "countries"])
    .optional()
    .catch(undefined),
});
type Search = z.infer<typeof searchSchema>;

export const Route = createFileRoute("/pms-admin/seo")({
  validateSearch: searchSchema,
  component: SeoPage,
});

interface Row {
  key: string;
  clicks: number;
  impressions: number;
  ctr: number;
  avg_position: number;
}
interface Day {
  date: string;
  clicks: number;
  impressions: number;
  avg_position: number;
}

const iso = (d: Date) => d.toISOString().slice(0, 10);
const dayAgo = (n: number) => iso(new Date(Date.now() - n * 864e5));
const nf = (n: number) => Math.round(n).toLocaleString("nl-BE");
const pct = (n: number) => `${(n * 100).toLocaleString("nl-BE", { maximumFractionDigits: 1 })}%`;
const pos = (n: number | null) =>
  n ? n.toLocaleString("nl-BE", { minimumFractionDigits: 1, maximumFractionDigits: 1 }) : "–";

const TABS: Array<[NonNullable<Search["tab"]>, string, string]> = [
  ["queries", "Zoekwoorden", "Waarop mensen zochten toen ze ons zagen."],
  [
    "chances",
    "Kansen (positie 8–15)",
    "Google vindt ons hier al relevant, maar we staan onderaan pagina 1 of op pagina 2. Een betere of eigen pagina kan ze naar de top 3 brengen.",
  ],
  [
    "questions",
    "Vragen van kopers",
    "Zoekopdrachten in vraagvorm: onderwerpen voor gidsen en blog.",
  ],
  ["pages", "Pagina's", "Welke pagina's Google toont, en hoe vaak erop geklikt wordt."],
  ["kinds", "Soort pagina", "Woningen, regio's, gidsen, blog, projecten, home."],
  ["langs", "Talen", "Per taalversie van de site."],
  ["countries", "Landen", "Waar de zoekers wonen."],
];
const GROUP: Record<NonNullable<Search["tab"]>, Record<string, unknown>> = {
  queries: { _by: "query" },
  chances: { _by: "query", _min_pos: 8, _max_pos: 15 },
  questions: { _by: "query", _questions: true },
  pages: { _by: "page" },
  kinds: { _by: "kind" },
  langs: { _by: "lang" },
  countries: { _by: "country" },
};

function SeoPage() {
  const search = Route.useSearch();
  const navigate = useNavigate({ from: "/pms-admin/seo" });
  const days = search.days ?? 28;
  const tab = search.tab ?? "queries";
  // Google is 2–3 days behind: the period ends two days ago.
  const to = dayAgo(2);
  const from = dayAgo(days + 1);
  const prevTo = dayAgo(days + 2);
  const prevFrom = dayAgo(days * 2 + 1);
  const [drill, setDrill] = useState<{ query?: string; page?: string } | null>(null);

  const daily = useQuery({
    queryKey: ["pms", "seo", "daily", from, to],
    queryFn: async () => {
      const [now, before] = await Promise.all([
        db.rpc("seo_daily", { _from: from, _to: to }),
        db.rpc("seo_daily", { _from: prevFrom, _to: prevTo }),
      ]);
      if (now.error) throw now.error;
      return { now: (now.data ?? []) as Day[], before: (before.data ?? []) as Day[] };
    },
  });

  const table = useQuery({
    queryKey: ["pms", "seo", "group", tab, from, to],
    placeholderData: keepPreviousData,
    queryFn: async () => {
      const r = await db.rpc("seo_group", { _from: from, _to: to, _limit: 100, ...GROUP[tab] });
      if (r.error) throw r.error;
      return (r.data ?? []) as Row[];
    },
  });

  const detail = useQuery({
    queryKey: ["pms", "seo", "drill", drill, from, to],
    enabled: Boolean(drill),
    queryFn: async () => {
      const r = await db.rpc("seo_drill", {
        _from: from,
        _to: to,
        _query: drill?.query ?? null,
        _page: drill?.page ?? null,
      });
      if (r.error) throw r.error;
      return (r.data ?? []) as Row[];
    },
  });

  const ideas = useQuery({
    queryKey: ["pms", "seo", "ideas"],
    queryFn: async () => {
      const r = await db
        .from("seo_ideas")
        .select("week, items")
        .order("week", { ascending: false })
        .limit(4);
      if (r.error) throw r.error;
      return (r.data ?? []) as Array<{
        week: string;
        items: Array<{
          title: string;
          format: string;
          keyword: string;
          language: string;
          why: string;
        }>;
      }>;
    },
  });

  const totals = (list: Day[]) => {
    const clicks = list.reduce((s, d) => s + d.clicks, 0);
    const impressions = list.reduce((s, d) => s + d.impressions, 0);
    const position = impressions
      ? list.reduce((s, d) => s + (d.avg_position ?? 0) * d.impressions, 0) / impressions
      : null;
    return { clicks, impressions, ctr: impressions ? clicks / impressions : 0, position };
  };
  const now = totals(daily.data?.now ?? []);
  const before = totals(daily.data?.before ?? []);
  const firstDay = daily.data?.now.find((d) => d.impressions > 0)?.date;

  const go = (patch: Partial<Search>) =>
    void navigate({ search: (s) => ({ ...s, ...patch }), replace: true });

  return (
    <div className="wrap py-8 md:py-12">
      <p className="label text-gold-ink">SEO &amp; Content</p>
      <h1 className="mt-2 text-4xl font-light tracking-[-0.03em] md:text-5xl">
        Google-zoekresultaten
      </h1>
      <p className="mt-3 max-w-2xl text-sm text-muted-foreground">
        Cijfers uit Google Search Console, elke nacht bijgewerkt. Google loopt 2 à 3 dagen achter.
        {firstDay
          ? ` Cijfers beschikbaar vanaf ${new Date(firstDay).toLocaleDateString("nl-BE")}.`
          : ""}
      </p>

      <div className="mt-6 flex flex-wrap gap-2" role="group" aria-label="Periode">
        {[7, 28, 90, 365].map((d) => (
          <button
            key={d}
            type="button"
            onClick={() => go({ days: d === 28 ? undefined : d })}
            className={`border px-3 py-1.5 text-sm ${days === d ? "border-ink bg-ink text-white" : "border-line bg-white hover:bg-paper"}`}
          >
            {d === 365 ? "12 maanden" : `${d} dagen`}
          </button>
        ))}
      </div>

      {(daily.error || table.error) && <SchemaHint error={(daily.error ?? table.error)!} />}

      <div className="mt-6 grid grid-cols-2 gap-px border border-line bg-line md:grid-cols-4">
        <Tile label="Klikken" value={nf(now.clicks)} delta={change(now.clicks, before.clicks)} />
        <Tile
          label="Vertoningen"
          value={nf(now.impressions)}
          delta={change(now.impressions, before.impressions)}
        />
        <Tile label="Doorklikratio" value={pct(now.ctr)} />
        <Tile
          label="Gem. positie"
          value={pos(now.position)}
          hint="lager is beter"
          delta={
            now.position && before.position
              ? { text: pos(before.position - now.position), good: now.position <= before.position }
              : null
          }
        />
      </div>

      <ClicksChart days={daily.data?.now ?? []} />

      <div className="mt-10 grid gap-8 xl:grid-cols-[minmax(0,1fr)_380px]">
        <section className="min-w-0">
          <nav
            className="flex flex-wrap gap-x-5 gap-y-2 border-b border-line"
            aria-label="Weergave"
          >
            {TABS.map(([key, label]) => (
              <button
                key={key}
                type="button"
                onClick={() => {
                  setDrill(null);
                  go({ tab: key === "queries" ? undefined : key });
                }}
                className={`border-b-2 pb-2 text-sm font-semibold ${tab === key ? "border-gold text-ink" : "border-transparent text-muted-foreground hover:text-ink"}`}
              >
                {label}
              </button>
            ))}
          </nav>
          <p className="mt-3 text-xs text-muted-foreground">{TABS.find((t) => t[0] === tab)![2]}</p>
          <FigureTable
            rows={table.data ?? []}
            loading={table.isLoading}
            keyLabel={TABS.find((t) => t[0] === tab)![1]}
            onPick={
              tab === "pages"
                ? (key) => setDrill({ page: key })
                : ["queries", "chances", "questions"].includes(tab)
                  ? (key) => setDrill({ query: key })
                  : undefined
            }
            link={tab === "pages"}
          />
        </section>

        <aside className="space-y-6 xl:sticky xl:top-[96px] xl:self-start">
          {drill && (
            <section className="border border-line bg-white p-5">
              <div className="flex items-start justify-between gap-3">
                <h2 className="text-sm font-semibold">
                  {drill.query ? `Pagina's voor “${drill.query}”` : `Zoekwoorden van ${drill.page}`}
                </h2>
                <button type="button" className="text-xs underline" onClick={() => setDrill(null)}>
                  sluiten
                </button>
              </div>
              <FigureTable
                rows={detail.data ?? []}
                loading={detail.isLoading}
                keyLabel={drill.query ? "Pagina" : "Zoekwoord"}
                link={Boolean(drill.query)}
                compact
              />
            </section>
          )}
          <section className="border border-line bg-white p-5">
            <h2 className="text-sm font-semibold">Wat maken we? (elke maandag, door Claude)</h2>
            {!ideas.data?.length && (
              <p className="mt-2 text-xs text-muted-foreground">Nog geen lijst.</p>
            )}
            {ideas.data?.slice(0, 1).map((w) => (
              <div key={w.week} className="mt-2">
                <p className="text-xs text-muted-foreground">
                  Week van {new Date(w.week).toLocaleDateString("nl-BE")}
                </p>
                <ol className="mt-2 list-decimal space-y-3 pl-4 text-sm">
                  {w.items.map((i) => (
                    <li key={i.title}>
                      <strong>{i.title}</strong>
                      <div className="text-xs text-muted-foreground">
                        {i.format} · {i.language} · “{i.keyword}”
                      </div>
                      <div className="text-xs">{i.why}</div>
                    </li>
                  ))}
                </ol>
              </div>
            ))}
          </section>
        </aside>
      </div>
    </div>
  );
}

function change(now: number, before: number) {
  if (!before) return null;
  const d = (now - before) / before;
  return { text: `${d >= 0 ? "+" : ""}${pct(d)}`, good: d >= 0 };
}

function Tile({
  label,
  value,
  delta,
  hint,
}: {
  label: string;
  value: string;
  delta?: { text: string; good: boolean } | null;
  hint?: string;
}) {
  return (
    <div className="bg-white px-5 py-4">
      <div className="label text-muted-foreground">{label}</div>
      <div className="num mt-2 text-4xl font-light">{value}</div>
      <div className="mt-1 text-xs text-muted-foreground">
        {delta ? (
          <span className={delta.good ? "text-[#2e7d4f]" : "text-[#b3261e]"}>
            {delta.good ? "▲" : "▼"} {delta.text} t.o.v. vorige periode
          </span>
        ) : (
          (hint ?? " ")
        )}
      </div>
    </div>
  );
}

/** Clicks per day: one series, thin bars with a rounded top, a tooltip per day. */
function ClicksChart({ days }: { days: Day[] }) {
  const [hover, setHover] = useState<number | null>(null);
  const max = Math.max(1, ...days.map((d) => d.clicks));
  const ticks = useMemo(() => {
    const step = max <= 5 ? 1 : Math.ceil(max / 4 / 5) * 5;
    const out: number[] = [];
    for (let v = 0; v <= max; v += step) out.push(v);
    return out;
  }, [max]);
  if (!days.length) return null;
  const top = Math.max(max, ticks[ticks.length - 1] ?? max);
  const h = 180;
  const d = hover != null ? days[hover] : null;
  return (
    <figure className="mt-8 border border-line bg-white p-5">
      <figcaption className="flex flex-wrap items-baseline justify-between gap-2 text-sm font-semibold">
        Klikken per dag
        <span className="text-xs font-normal text-muted-foreground">
          {d
            ? `${new Date(d.date).toLocaleDateString("nl-BE", { weekday: "short", day: "numeric", month: "short" })}: ${nf(d.clicks)} klikken · ${nf(d.impressions)} vertoningen · positie ${pos(d.avg_position)}`
            : "Wijs een dag aan voor de details"}
        </span>
      </figcaption>
      <div className="relative mt-4" style={{ height: h }} onMouseLeave={() => setHover(null)}>
        {ticks.map((v) => (
          <div
            key={v}
            className="absolute inset-x-0 border-t border-line text-[10px] text-muted-foreground"
            style={{ bottom: (v / top) * h }}
          >
            <span className="absolute -top-3 left-0 bg-white pr-1">{v}</span>
          </div>
        ))}
        <div className="absolute inset-y-0 left-6 right-0 flex items-end" style={{ gap: 2 }}>
          {days.map((day, i) => (
            <button
              key={day.date}
              type="button"
              className="group relative h-full flex-1"
              onMouseEnter={() => setHover(i)}
              onFocus={() => setHover(i)}
              aria-label={`${day.date}: ${day.clicks} klikken`}
            >
              <span
                className="absolute inset-x-0 bottom-0 mx-auto block rounded-t-[4px]"
                style={{
                  height: `${(day.clicks / top) * 100}%`,
                  maxWidth: 18,
                  background: hover === i ? "var(--gold-ink, #73643a)" : "var(--gold, #b6a46e)",
                }}
              />
            </button>
          ))}
        </div>
      </div>
    </figure>
  );
}

function FigureTable({
  rows,
  loading,
  keyLabel,
  onPick,
  link,
  compact,
}: {
  rows: Row[];
  loading: boolean;
  keyLabel: string;
  onPick?: ((key: string) => void) | undefined;
  link?: boolean;
  compact?: boolean;
}) {
  if (loading) return <p className="mt-4 text-sm text-muted-foreground">Laden…</p>;
  if (!rows.length)
    return <p className="mt-4 text-sm text-muted-foreground">Geen cijfers in deze periode.</p>;
  return (
    <div className="mt-3 overflow-x-auto bg-white">
      <table className={`w-full text-sm ${compact ? "" : "min-w-[640px]"}`}>
        <thead className="text-left text-xs text-muted-foreground">
          <tr className="border-b border-line">
            <th className="px-3 py-2 font-medium">{keyLabel}</th>
            <th className="px-3 py-2 text-right font-medium">Klikken</th>
            <th className="px-3 py-2 text-right font-medium">Vertoningen</th>
            {!compact && <th className="px-3 py-2 text-right font-medium">CTR</th>}
            <th className="px-3 py-2 text-right font-medium">Positie</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((r) => (
            <tr key={r.key} className="border-b border-line last:border-0 hover:bg-paper">
              <td className="max-w-[420px] px-3 py-2">
                {onPick ? (
                  <button
                    type="button"
                    className="text-left underline decoration-line underline-offset-4 hover:decoration-gold"
                    onClick={() => onPick(r.key)}
                    title={
                      link
                        ? "Toon de zoekwoorden van deze pagina"
                        : "Toon de pagina's voor dit zoekwoord"
                    }
                  >
                    {r.key}
                  </button>
                ) : link ? (
                  <a
                    href={`https://gold-estates.com${r.key}`}
                    target="_blank"
                    rel="noopener"
                    className="break-all hover:underline"
                  >
                    {r.key}
                  </a>
                ) : (
                  r.key
                )}
              </td>
              <td className="num px-3 py-2 text-right">{nf(r.clicks)}</td>
              <td className="num px-3 py-2 text-right">{nf(r.impressions)}</td>
              {!compact && <td className="num px-3 py-2 text-right">{pct(r.ctr)}</td>}
              <td className="num px-3 py-2 text-right">{pos(r.avg_position)}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
