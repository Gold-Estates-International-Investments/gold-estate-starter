import { keepPreviousData, useQuery } from "@tanstack/react-query";
import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { Fragment, useMemo, useState } from "react";
import { z } from "zod";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { usePmsAuth } from "@/lib/pms/auth";
import { getPageChances } from "@/lib/pms/security.functions";
import { db } from "@/lib/pms/db";
import { TrafficPanel } from "@/components/pms/traffic-panel";
import { SocialPanel } from "@/components/pms/social-panel";
import { LinksPanel } from "@/components/pms/links-panel";
import { Top3Panel } from "@/components/pms/top3-panel";
import { SeoHealthPanel } from "@/components/pms/seo-health-panel";
import { AREAS_WORD, REGIONS } from "@/lib/areas";
import { locales } from "@/i18n/locales";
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
    .enum([
      "health",
      "traffic",
      "social",
      "content",
      "chances-pages",
      "top3",
      "links",
      "queries",
      "chances",
      "questions",
      "pages",
      "kinds",
      "langs",
      "countries",
    ])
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
  [
    "health",
    "Dashboard",
    "SEO & Site Health op eigen data: leads tegenover het doel van 50 per maand, de 10 acties van deze week, leads per pagina en zoekwoord, indexering, snelheid, posities, AI-zichtbaarheid, Bing, GA4 en beschikbaarheid. Elke nacht bijgewerkt (PMS → Planning → SEO-data).",
  ],
  [
    "social",
    "Social",
    "Wat er gepland en verstuurd is naar Facebook, Instagram, LinkedIn en Google Business (via de Social Planner van HighLevel).",
  ],
  [
    "traffic",
    "Verkeer",
    "Hoeveel verzoeken de site per uur kreeg van mensen, van Google en van andere bots, en hoeveel daarvan traag waren of mislukten. Zo zie je meteen of drukte de oorzaak is van een trage site.",
  ],
  [
    "links",
    "Links",
    "Sites die naar gold-estates.com kunnen linken: wie we contacteren, waar elke site staat, en of een geplaatste link er nog staat.",
  ],
  [
    "chances-pages",
    "Kansen voor pagina's",
    "Zoektermen uit Search Console met een gemeente, wijk of regio waarvoor we nog geen pagina hebben. Kies wat geschreven wordt; afgewezen kansen komen 3 maanden niet terug.",
  ],
  [
    "top3",
    "Top 3",
    "Elke week schrijft Claude een aanvulling voor pagina's die Google al toont op positie 4 tot 20: de antwoorden die zoekers willen, een korte FAQ en links. Lees, pas aan en keur goed; na goedkeuring staat het binnen 10 minuten onder de pagina. Onderaan: wat het opleverde.",
  ],
  [
    "content",
    "Nieuwe pagina's",
    "De regio- en gemeentepagina's (sinds 28/11/2026): of Google ze toont, wat ze aan klikken en aanvragen opleveren. Per pagina alle taalversies samen; klik op een pagina voor de talen apart.",
  ],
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
/** The tabs in four jobs, so the page shows 4 choices instead of 14. */
const TAB_GROUPS: Array<{ label: string; tabs: Array<NonNullable<Search["tab"]>> }> = [
  { label: "Dashboard", tabs: ["health"] },
  {
    label: "Google-cijfers",
    tabs: ["queries", "chances", "questions", "pages", "kinds", "langs", "countries"],
  },
  { label: "Content maken", tabs: ["top3", "chances-pages", "content"] },
  { label: "Bereik", tabs: ["links", "social", "traffic"] },
];
const GROUP: Record<
  Exclude<
    NonNullable<Search["tab"]>,
    "content" | "chances-pages" | "top3" | "links" | "traffic" | "social" | "health"
  >,
  Record<string, unknown>
> = {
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
  const tab = search.tab ?? "health";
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
    enabled:
      tab !== "content" &&
      tab !== "chances-pages" &&
      tab !== "top3" &&
      tab !== "links" &&
      tab !== "traffic" &&
      tab !== "social" &&
      tab !== "health",
    queryFn: async () => {
      if (
        tab === "content" ||
        tab === "chances-pages" ||
        tab === "top3" ||
        tab === "links" ||
        tab === "traffic" ||
        tab === "social" ||
        tab === "health"
      )
        return [];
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
      <div className="flex flex-wrap items-end justify-between gap-x-6 gap-y-3">
        <div>
          <h1 className="text-3xl font-light tracking-[-0.03em] md:text-4xl">SEO &amp; content</h1>
          <p className="mt-1 text-xs text-muted-foreground">
            Google Search Console, elke nacht bijgewerkt; Google loopt 2 à 3 dagen achter.
            {firstDay ? ` Cijfers vanaf ${new Date(firstDay).toLocaleDateString("nl-BE")}.` : ""}
          </p>
        </div>
        <div className="flex flex-wrap gap-1" role="group" aria-label="Periode">
          {[7, 28, 90, 365].map((d) => (
            <button
              key={d}
              type="button"
              aria-pressed={days === d}
              onClick={() => go({ days: d === 28 ? undefined : d })}
              className={`min-h-9 border px-3 text-sm ${days === d ? "border-ink bg-ink text-white" : "border-line bg-white hover:bg-paper"}`}
            >
              {d === 365 ? "12 mnd" : `${d} d`}
            </button>
          ))}
        </div>
      </div>

      {(daily.error || table.error) && <SchemaHint error={(daily.error ?? table.error)!} />}

      <div className="mt-5 grid grid-cols-2 gap-px border border-line bg-line md:grid-cols-4">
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
          <nav className="flex flex-wrap gap-1" aria-label="Onderdeel">
            {TAB_GROUPS.map((g) => {
              const on = g.tabs.includes(tab);
              return (
                <button
                  key={g.label}
                  type="button"
                  aria-pressed={on}
                  onClick={() => {
                    if (on) return;
                    setDrill(null);
                    const first = g.tabs[0]!;
                    go({ tab: first === "health" ? undefined : first });
                  }}
                  className={`min-h-9 border px-3 text-sm font-semibold ${on ? "border-ink bg-ink text-white" : "border-line bg-white hover:bg-paper"}`}
                >
                  {g.label}
                </button>
              );
            })}
          </nav>
          {(() => {
            const g = TAB_GROUPS.find((x) => x.tabs.includes(tab));
            if (!g || g.tabs.length < 2) return null;
            return (
              <nav
                className="mt-3 flex flex-wrap gap-x-5 gap-y-2 border-b border-line"
                aria-label="Weergave"
              >
                {g.tabs.map((key) => (
                  <button
                    key={key}
                    type="button"
                    aria-current={tab === key ? "page" : undefined}
                    onClick={() => {
                      setDrill(null);
                      go({ tab: key === "health" ? undefined : key });
                    }}
                    className={`-mb-px border-b-2 pb-2 text-sm font-semibold ${tab === key ? "border-gold text-ink" : "border-transparent text-muted-foreground hover:text-ink"}`}
                  >
                    {TABS.find((t) => t[0] === key)![1]}
                  </button>
                ))}
              </nav>
            );
          })()}
          <p className="mt-3 text-xs text-muted-foreground">{TABS.find((t) => t[0] === tab)![2]}</p>
          {tab === "health" ? (
            <SeoHealthPanel />
          ) : tab === "content" ? (
            <ContentPanel from={from} to={to} />
          ) : tab === "chances-pages" ? (
            <ChancesPanel days={days} />
          ) : tab === "top3" ? (
            <Top3Panel />
          ) : tab === "links" ? (
            <LinksPanel />
          ) : tab === "traffic" ? (
            <TrafficPanel />
          ) : tab === "social" ? (
            <SocialPanel />
          ) : (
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
          )}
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

interface ContentRow {
  page: string;
  clicks: number;
  impressions: number;
  avg_position: number | null;
  first_seen: string | null;
  leads: number;
  google_leads: number;
}

/** "/nl-be/regios/costa-blanca-noord/javea" → region and town (any language), or null. */
function areaOf(path: string): { key: string; label: string; lang: string } | null {
  const parts = path.split("?")[0]!.split("/").filter(Boolean);
  const loc = locales.find((l) => l.path && l.path === parts[0]);
  const code = loc?.code ?? "en";
  const rest = loc ? parts.slice(1) : parts;
  if (rest[0] !== AREAS_WORD[code]) return null;
  if (rest.length === 1) return { key: "overview", label: "Overzicht regio's", lang: code };
  const r = REGIONS.find((x) => x.slug[code] === rest[1]);
  if (!r) return null;
  if (rest.length === 2) return { key: r.key, label: r.name["nl-be"], lang: code };
  const town = rest[2]!;
  const name = town.replace(/-/g, " ").replace(/\b\w/g, (c) => c.toUpperCase());
  return { key: `${r.key}/${town}`, label: `${name} · ${r.name["nl-be"]}`, lang: code };
}

/** What the region and town pages bring: all published pages, merged per page over languages. */
function ContentPanel({ from, to }: { from: string; to: string }) {
  const [open, setOpen] = useState<string | null>(null);
  const live = useQuery({
    queryKey: ["pms", "seo", "areas-sitemap"],
    staleTime: 10 * 60_000,
    queryFn: async () => {
      const xml = await (await fetch("/sitemaps/areas.xml")).text();
      return [...xml.matchAll(/<loc>([^<]+)<\/loc>/g)].map((m) =>
        m[1]!.replace(/^https?:\/\/[^/]+/, ""),
      );
    },
  });
  const figures = useQuery({
    queryKey: ["pms", "seo", "content", from, to],
    queryFn: async () => {
      const r = await db.rpc("seo_content", { _from: from, _to: to, _kind: "regio" });
      if (r.error) throw r.error;
      return (r.data ?? []) as ContentRow[];
    },
  });
  if (figures.error) return <SchemaHint error={figures.error} />;
  if (live.isLoading || figures.isLoading)
    return <p className="mt-4 text-sm text-muted-foreground">Laden…</p>;

  type Agg = {
    key: string;
    label: string;
    langs: number;
    seen: number;
    clicks: number;
    impressions: number;
    posSum: number;
    leads: number;
    googleLeads: number;
    first: string | null;
    rows: Array<ContentRow & { lang: string }>;
  };
  const byKey = new Map<string, Agg>();
  const get = (path: string) => {
    const a = areaOf(path);
    if (!a) return null;
    let x = byKey.get(a.key);
    if (!x) {
      x = {
        key: a.key,
        label: a.label,
        langs: 0,
        seen: 0,
        clicks: 0,
        impressions: 0,
        posSum: 0,
        leads: 0,
        googleLeads: 0,
        first: null,
        rows: [],
      };
      byKey.set(a.key, x);
    }
    return { x, lang: a.lang };
  };
  for (const path of live.data ?? []) {
    const g = get(path);
    if (g) g.x.langs++;
  }
  for (const r of figures.data ?? []) {
    const g = get(r.page);
    if (!g) continue;
    const x = g.x;
    x.rows.push({ ...r, lang: g.lang });
    if (r.impressions > 0) x.seen++;
    x.clicks += r.clicks;
    x.impressions += r.impressions;
    x.posSum += (r.avg_position ?? 0) * r.impressions;
    x.leads += r.leads;
    x.googleLeads += r.google_leads;
    if (r.first_seen && (!x.first || r.first_seen < x.first)) x.first = r.first_seen;
  }
  const list = [...byKey.values()].sort(
    (a, b) =>
      b.leads - a.leads ||
      b.clicks - a.clicks ||
      b.impressions - a.impressions ||
      a.label.localeCompare(b.label),
  );
  const total = list.reduce(
    (t, x) => ({
      pages: t.pages + 1,
      seen: t.seen + (x.impressions > 0 ? 1 : 0),
      clicks: t.clicks + x.clicks,
      impressions: t.impressions + x.impressions,
      leads: t.leads + x.leads,
    }),
    { pages: 0, seen: 0, clicks: 0, impressions: 0, leads: 0 },
  );

  return (
    <div className="mt-4">
      <div className="grid grid-cols-2 gap-px border border-line bg-line md:grid-cols-5">
        <Tile
          label="Pagina's online"
          value={nf(total.pages)}
          hint={`${nf(live.data?.length ?? 0)} taalversies`}
        />
        <Tile
          label="Getoond door Google"
          value={nf(total.seen)}
          hint={`van ${nf(total.pages)} pagina's`}
        />
        <Tile label="Vertoningen" value={nf(total.impressions)} />
        <Tile label="Klikken" value={nf(total.clicks)} />
        <Tile label="Aanvragen" value={nf(total.leads)} hint="via deze pagina's" />
      </div>
      <div className="mt-3 overflow-x-auto bg-white">
        <table className="w-full min-w-[760px] text-sm">
          <thead className="text-left text-xs text-muted-foreground">
            <tr className="border-b border-line">
              <th className="px-3 py-2 font-medium">Pagina</th>
              <th className="px-3 py-2 text-right font-medium">Talen</th>
              <th className="px-3 py-2 text-right font-medium">In Google</th>
              <th className="px-3 py-2 text-right font-medium">Vertoningen</th>
              <th className="px-3 py-2 text-right font-medium">Klikken</th>
              <th className="px-3 py-2 text-right font-medium">Positie</th>
              <th className="px-3 py-2 text-right font-medium">Aanvragen</th>
              <th className="px-3 py-2 font-medium">Eerst getoond</th>
            </tr>
          </thead>
          <tbody>
            {list.map((x) => (
              <Fragment key={x.key}>
                <tr className="border-b border-line hover:bg-paper">
                  <td className="px-3 py-2">
                    <button
                      type="button"
                      className="text-left underline decoration-line underline-offset-4 hover:decoration-gold"
                      onClick={() => setOpen(open === x.key ? null : x.key)}
                    >
                      {x.label}
                    </button>
                  </td>
                  <td className="num px-3 py-2 text-right">{x.langs}</td>
                  <td className="num px-3 py-2 text-right">
                    {x.seen ? `${x.seen} talen` : "nog niet"}
                  </td>
                  <td className="num px-3 py-2 text-right">{nf(x.impressions)}</td>
                  <td className="num px-3 py-2 text-right">{nf(x.clicks)}</td>
                  <td className="num px-3 py-2 text-right">
                    {pos(x.impressions ? x.posSum / x.impressions : null)}
                  </td>
                  <td className="num px-3 py-2 text-right">
                    {x.leads
                      ? `${x.leads}${x.googleLeads ? ` (${x.googleLeads} Google)` : ""}`
                      : "–"}
                  </td>
                  <td className="px-3 py-2 text-xs text-muted-foreground">
                    {x.first ? new Date(x.first).toLocaleDateString("nl-BE") : "–"}
                  </td>
                </tr>
                {open === x.key &&
                  x.rows.map((r) => (
                    <tr key={r.page} className="border-b border-line bg-paper text-xs">
                      <td className="px-3 py-1.5 pl-8" colSpan={3}>
                        <a
                          href={`https://gold-estates.com${r.page}`}
                          target="_blank"
                          rel="noopener"
                          className="break-all hover:underline"
                        >
                          {r.page}
                        </a>
                      </td>
                      <td className="num px-3 py-1.5 text-right">{nf(r.impressions)}</td>
                      <td className="num px-3 py-1.5 text-right">{nf(r.clicks)}</td>
                      <td className="num px-3 py-1.5 text-right">{pos(r.avg_position)}</td>
                      <td className="num px-3 py-1.5 text-right">{r.leads || "–"}</td>
                      <td />
                    </tr>
                  ))}
              </Fragment>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}

const KIND_LABEL: Record<string, string> = {
  town: "Gemeente (met aanbod)",
  zone: "Wijk / community (met aanbod)",
  nearby: "Geen aanbod, wel in de buurt",
  compare: "Andere regio: vergelijking",
  type: "Type woning",
};
const STATUS_LABEL: Record<string, string> = {
  gekozen: "Gekozen",
  schrijven: "Wordt geschreven",
  te_keuren: "Te keuren",
  goedgekeurd: "Goedgekeurd",
  online: "Online",
  afgewezen: "Afgewezen",
};

/** Content engine, step 1: chances for new pages, and what was chosen (db/pms/063). */
function ChancesPanel({ days }: { days: number }) {
  const auth = usePmsAuth();
  const qc = useQueryClient();
  const fetchChances = useServerFn(getPageChances);
  const chances = useQuery({
    queryKey: ["pms", "seo", "page-chances", days],
    queryFn: () => fetchChances({ data: { days: Math.max(days, 28) } }),
    staleTime: 5 * 60_000,
  });
  const chosen = useQuery({
    queryKey: ["pms", "seo", "content-ideas"],
    queryFn: async () => {
      const r = await db
        .from("content_ideas")
        .select("id, subject, kind, region, impressions, homes, status, decided_at")
        .neq("status", "afgewezen")
        .order("decided_at", { ascending: false })
        .limit(100);
      if (r.error) throw r.error;
      return (r.data ?? []) as Array<{
        id: number;
        subject: string;
        kind: string;
        region: string | null;
        impressions: number;
        homes: number;
        status: string;
        decided_at: string;
      }>;
    },
  });
  const decide = useMutation({
    mutationFn: async (v: {
      c: Awaited<ReturnType<typeof fetchChances>>[number];
      status: "gekozen" | "afgewezen";
    }) => {
      const { c, status } = v;
      const r = await db.from("content_ideas").upsert(
        {
          subject: c.subject,
          kind: c.kind,
          region: c.region,
          queries: c.queries,
          impressions: c.impressions,
          position: c.position,
          homes: c.homes,
          status,
          decided_by: auth.session?.user.id ?? null,
          decided_at: new Date().toISOString(),
        },
        { onConflict: "subject,kind" },
      );
      if (r.error) throw r.error;
    },
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: ["pms", "seo", "page-chances"] });
      void qc.invalidateQueries({ queryKey: ["pms", "seo", "content-ideas"] });
    },
  });

  if (chances.error) return <SchemaHint error={chances.error} />;
  return (
    <div className="mt-4 space-y-8">
      {chances.isLoading ? (
        <p className="text-sm text-muted-foreground">Laden…</p>
      ) : !chances.data?.length ? (
        <p className="text-sm text-muted-foreground">
          Geen nieuwe kansen in deze periode. Search Console heeft nog weinig cijfers; de lijst
          groeit vanzelf.
        </p>
      ) : (
        <div className="overflow-x-auto bg-white">
          <table className="w-full min-w-[820px] text-sm">
            <thead className="text-left text-xs text-muted-foreground">
              <tr className="border-b border-line">
                <th className="px-3 py-2 font-medium">Onderwerp</th>
                <th className="px-3 py-2 font-medium">Soort pagina</th>
                <th className="px-3 py-2 text-right font-medium">Woningen</th>
                <th className="px-3 py-2 text-right font-medium">Vertoningen</th>
                <th className="px-3 py-2 text-right font-medium">Positie</th>
                <th className="px-3 py-2 font-medium">Zoektermen</th>
                <th className="px-3 py-2" />
              </tr>
            </thead>
            <tbody>
              {chances.data.map((c) => (
                <tr
                  key={`${c.kind}|${c.subject}`}
                  className="border-b border-line align-top last:border-0"
                >
                  <td className="px-3 py-2">
                    <strong>{c.subject}</strong>
                    {c.region && <div className="text-xs text-muted-foreground">{c.region}</div>}
                  </td>
                  <td className="px-3 py-2 text-xs">{KIND_LABEL[c.kind]}</td>
                  <td className="num px-3 py-2 text-right">{c.homes || "–"}</td>
                  <td className="num px-3 py-2 text-right">{nf(c.impressions)}</td>
                  <td className="num px-3 py-2 text-right">{pos(c.position)}</td>
                  <td className="max-w-[280px] px-3 py-2 text-xs text-muted-foreground">
                    {c.queries.slice(0, 4).join(" · ")}
                  </td>
                  <td className="whitespace-nowrap px-3 py-2 text-right">
                    {auth.isEditor && (
                      <>
                        <button
                          type="button"
                          className="border border-ink bg-ink px-2.5 py-1 text-xs text-white disabled:opacity-50"
                          disabled={decide.isPending}
                          onClick={() => decide.mutate({ c, status: "gekozen" })}
                        >
                          Kies
                        </button>{" "}
                        <button
                          type="button"
                          className="border border-line px-2.5 py-1 text-xs disabled:opacity-50"
                          disabled={decide.isPending}
                          onClick={() => decide.mutate({ c, status: "afgewezen" })}
                        >
                          Afwijzen
                        </button>
                      </>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      {decide.error && <SchemaHint error={decide.error} />}

      <section>
        <h3 className="label border-b-2 border-ink pb-2 text-gold-ink">Gekozen en in uitvoering</h3>
        {!chosen.data?.length ? (
          <p className="mt-2 text-sm text-muted-foreground">Nog niets gekozen.</p>
        ) : (
          <ul className="mt-2 divide-y divide-line bg-white text-sm">
            {chosen.data.map((x) => (
              <li
                key={x.id}
                className="flex flex-wrap items-center justify-between gap-2 px-3 py-2"
              >
                <span>
                  <strong>{x.subject}</strong>{" "}
                  <span className="text-xs text-muted-foreground">
                    {KIND_LABEL[x.kind]}
                    {x.region ? ` · ${x.region}` : ""}
                  </span>
                </span>
                <span className="text-xs">
                  {STATUS_LABEL[x.status] ?? x.status} ·{" "}
                  {new Date(x.decided_at).toLocaleDateString("nl-BE")}
                </span>
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}
