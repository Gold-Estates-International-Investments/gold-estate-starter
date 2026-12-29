import { useQuery } from "@tanstack/react-query";
import { LEAD_GOAL, LEAD_GOAL_DEADLINE } from "@/lib/lead-goal";
import type { ReactNode } from "react";
import { db } from "@/lib/pms/db";

/**
 * PMS → SEO → Dashboard (db/pms/092): the SEO & Site Health dashboard. Reads only the database;
 * the nightly GitHub task "SEO data" (scripts/seo-data/run.mjs) fills it. Leads per page and per
 * search term, the weekly top 10 actions (aimed at the organic lead goal) and every source with the
 * link to its last run.
 */
const iso = (d: Date) => d.toISOString().slice(0, 10);
const dayAgo = (n: number) => iso(new Date(Date.now() - n * 864e5));
const nf = (n: unknown) => Math.round(Number(n ?? 0)).toLocaleString("nl-BE");
const dt = (s: string | null | undefined) =>
  s ? new Date(s).toLocaleString("nl-BE", { dateStyle: "short", timeStyle: "short" }) : "–";
const path = (u: string) => u.replace(/^https?:\/\/[^/]+/, "") || "/";

const SOURCES: Array<[string, string]> = [
  ["indexnow", "IndexNow (Bing e.a.)"],
  ["sitemaps", "Sitemaps → Search Console"],
  ["index", "Indexcontrole (Google)"],
  ["bing", "Bing Webmaster"],
  ["ga4", "Google Analytics 4"],
  ["pagespeed", "PageSpeed / CrUX (maandag)"],
  ["seranking", "Posities (SE Ranking of Search Console)"],
  ["uptime", "UptimeRobot + certificaat"],
  ["gsc", "Search Console-prestaties"],
  ["actions", "Top 10 acties (maandag)"],
];

interface Run {
  source: string;
  ran_at: string;
  ok: boolean;
  items: number;
  credits: number | null;
  summary: string | null;
  run_url: string | null;
}
interface Fact {
  date: string;
  key: string;
  sub: string;
  data: Record<string, number | string | null>;
}
interface Action {
  type: string;
  title: string;
  page: string | null;
  query: string | null;
  why: string;
  todo: string;
  leads: number;
}

async function rpc<T>(name: string, args: Record<string, unknown> = {}): Promise<T> {
  const r = await db.rpc(name, args);
  if (r.error) throw new Error(r.error.message);
  return r.data as T;
}

/** The rows of the newest date of a source. */
async function latest(source: string, limit = 500, days = 14): Promise<Fact[]> {
  const r = await db
    .from("seo_facts")
    .select("date, key, sub, data")
    .eq("source", source)
    .gte("date", dayAgo(days))
    .order("date", { ascending: false })
    .limit(limit);
  if (r.error) throw new Error(r.error.message);
  const rows = (r.data ?? []) as Fact[];
  const top = rows[0]?.date;
  return rows.filter((x) => x.date === top);
}

/** Per key (and sub) the newest row of the last 14 days: SE Ranking checks keywords on different days. */
async function latestPerKey(source: string, limit = 3000) {
  const r = await db
    .from("seo_facts")
    .select("date, key, sub, data")
    .eq("source", source)
    .gte("date", dayAgo(14))
    .order("date", { ascending: false })
    .limit(limit);
  if (r.error) throw new Error(r.error.message);
  const seen = new Set<string>();
  return ((r.data ?? []) as Fact[]).filter((x) => {
    const k = `${x.key}|${x.sub}`;
    if (seen.has(k)) return false;
    seen.add(k);
    return true;
  });
}

/**
 * One dashboard section. Long tables start folded with a one-line `glance`, so the page opens
 * on the goal and the actions instead of a long scroll.
 */
function Box({
  title,
  note,
  glance,
  open = false,
  children,
}: {
  title: string;
  note?: string;
  glance?: ReactNode;
  open?: boolean;
  children: ReactNode;
}) {
  return (
    <details className="group mt-3 border border-line bg-white" open={open}>
      <summary className="flex cursor-pointer list-none flex-wrap items-baseline gap-x-4 gap-y-1 px-5 py-3 hover:bg-paper [&::-webkit-details-marker]:hidden">
        <span
          aria-hidden="true"
          className="inline-block w-3 text-muted-foreground transition-transform group-open:rotate-90"
        >
          ›
        </span>
        <h2 className="text-base font-semibold">{title}</h2>
        {glance ? <span className="ml-auto text-sm text-muted-foreground">{glance}</span> : null}
      </summary>
      <div className="border-t border-line px-5 pb-5 pt-3">
        {note ? <p className="mb-3 text-xs text-muted-foreground">{note}</p> : null}
        {children}
      </div>
    </details>
  );
}

function Table({ head, rows }: { head: string[]; rows: ReactNode[][] }) {
  if (!rows.length) return <p className="text-sm text-muted-foreground">Nog geen gegevens.</p>;
  return (
    <div className="overflow-x-auto">
      <table className="w-full text-sm">
        <thead>
          <tr className="border-b border-line text-left text-xs text-muted-foreground">
            {head.map((h, i) => (
              <th key={h} className={`py-1.5 pr-3 font-normal ${i ? "text-right" : ""}`}>
                {h}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map((r, i) => (
            <tr key={i} className="border-b border-line/60 align-top">
              {r.map((c, j) => (
                <td
                  key={j}
                  className={`py-1.5 pr-3 ${j ? "text-right tabular-nums" : "break-all"}`}
                >
                  {c}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

const TYPE: Record<string, string> = {
  title: "Titel",
  content: "Inhoud",
  speed: "Snelheid",
  ai: "AI-vermelding",
  index: "Indexering",
};

export function SeoHealthPanel() {
  const from = dayAgo(30);
  const to = dayAgo(1);
  const q = useQuery({
    queryKey: ["pms", "seo-health", from],
    queryFn: async () => {
      const [
        runs,
        summary,
        pages,
        keywords,
        index,
        actions,
        bingDays,
        bingQueries,
        ga4Channels,
        ga4Leads,
        psi,
        crux,
        positions,
        sevBrand,
        sevPrompt,
        uptime,
        cert,
        credits,
        sitemaps,
      ] = await Promise.all([
        db
          .from("seo_runs")
          .select("source, ran_at, ok, items, credits, summary, run_url")
          .order("ran_at", { ascending: false })
          .limit(300)
          .then((r) => {
            if (r.error) throw new Error(r.error.message);
            return (r.data ?? []) as Run[];
          }),
        rpc<{
          target: number;
          months: Array<{ month: string; leads: number; organic: number }>;
          this_month_by_source: Record<string, number>;
          day_of_month: number;
          days_in_month: number;
        }>("seo_leads_summary"),
        rpc<
          Array<{
            page: string;
            leads: number;
            organic: number;
            clicks: number;
            impressions: number;
            sessions: number;
            ga4_leads: number;
          }>
        >("seo_lead_pages2", { _from: dayAgo(90), _to: to, _limit: 25 }),
        rpc<
          Array<{
            query: string;
            est_leads: number;
            clicks: number;
            impressions: number;
            avg_position: number;
            top_page: string;
          }>
        >("seo_lead_keywords", { _from: dayAgo(90), _to: to, _limit: 25 }),
        rpc<
          Array<{
            kind: string;
            urls: number;
            inspected: number;
            indexed: number;
            not_indexed: number;
            waiting_7d: number;
          }>
        >("seo_index_summary"),
        db
          .from("seo_actions")
          .select("week, items, stats")
          .order("week", { ascending: false })
          .limit(1)
          .then((r) => {
            if (r.error) throw new Error(r.error.message);
            return (r.data?.[0] ?? null) as {
              week: string;
              items: Action[];
              stats: Record<string, unknown>;
            } | null;
          }),
        rpc<Array<{ key: string; vals: Record<string, number> }>>("seo_facts_agg", {
          _source: "bing_day",
          _from: from,
          _to: to,
          _by: "key",
        }),
        rpc<Array<{ key: string; vals: Record<string, number> }>>("seo_facts_agg", {
          _source: "bing_query",
          _from: dayAgo(90),
          _to: to,
          _by: "key",
          _order: "clicks",
          _limit: 15,
        }),
        rpc<Array<{ key: string; vals: Record<string, number> }>>("seo_facts_agg", {
          _source: "ga4_landing",
          _from: from,
          _to: to,
          _by: "sub",
          _order: "sessions",
          _limit: 12,
        }),
        rpc<Array<{ key: string; vals: Record<string, number> }>>("seo_facts_agg", {
          _source: "ga4_lead",
          _from: from,
          _to: to,
          _by: "sub1",
          _order: "leads",
          _limit: 12,
        }),
        latest("psi"),
        latest("crux"),
        latestPerKey("serank_pos"),
        latest("sev_brand", 500, 400),
        latest("sev_prompt", 500, 400),
        db
          .from("seo_facts")
          .select("date, key, sub, data")
          .eq("source", "uptime")
          .gte("date", dayAgo(8))
          .order("date", { ascending: false })
          .then((r) => (r.data ?? []) as Fact[]),
        latest("cert"),
        latest("credits"),
        latest("gsc_sitemap"),
      ]);
      return {
        runs,
        summary,
        pages,
        keywords,
        index,
        actions,
        bingDays,
        bingQueries,
        ga4Channels,
        ga4Leads,
        psi,
        crux,
        positions,
        sevBrand,
        sevPrompt,
        uptime,
        cert,
        credits,
        sitemaps,
      };
    },
  });

  if (q.isLoading) return <p className="mt-8 text-sm text-muted-foreground">Laden…</p>;
  if (q.error)
    return (
      <p className="mt-8 text-sm text-red-700">
        Het dashboard kon niet laden: {String((q.error as Error).message)}. Is
        db/pms/092_seo_dashboard.sql al uitgevoerd?
      </p>
    );
  const d = q.data!;
  const lastRun = new Map<string, Run>();
  for (const r of d.runs) if (!lastRun.has(r.source)) lastRun.set(r.source, r);
  const monthCredits = d.runs
    .filter((r) => r.source === "seranking" && r.ran_at.slice(0, 7) === iso(new Date()).slice(0, 7))
    .reduce((s, r) => s + (r.credits ?? 0), 0);

  const s = d.summary;
  const thisMonth = s?.months.at(-1);
  const isNow = thisMonth?.month === iso(new Date()).slice(0, 7);
  // The goal counts organic leads only (lead-goal.ts); all website leads stay visible below.
  const leadsNow = isNow ? Number(thisMonth.organic ?? 0) : 0;
  const allNow = isNow ? thisMonth.leads : 0;
  const pace = s ? Math.round((leadsNow / Math.max(s.day_of_month, 1)) * s.days_in_month) : 0;
  const bing = d.bingDays[0]?.vals ?? {};
  const phoneCrux = d.crux.find((c) => c.sub === "PHONE");
  const phoneLcp = phoneCrux ? Number(phoneCrux.data["lcp"]) : null;
  const aiHit = d.sevPrompt.filter((x) => Number(x.data["mentions"]) > 0).length;

  return (
    <div>
      <Box
        open
        title={`Doel: ${LEAD_GOAL} organische leads per maand tegen ${formatGoalDate(LEAD_GOAL_DEADLINE)}`}
        note="Organisch = de lead kwam via Google, Bing of een AI-assistent (bron van de bezoeker). Advertenties tellen niet mee. Zonder testleads."
      >
        <div className="flex flex-wrap gap-8">
          <div>
            <p className="text-4xl font-light">{leadsNow}</p>
            <p className="text-xs text-muted-foreground">organisch deze maand tot nu</p>
          </div>
          <div>
            <p
              className={`text-4xl font-light ${pace >= LEAD_GOAL ? "text-green-700" : "text-gold-ink"}`}
            >
              {pace}
            </p>
            <p className="text-xs text-muted-foreground">verwacht aan dit tempo</p>
          </div>
          <div className="text-sm">
            <span className="mr-3 inline-block">
              alle websiteleads: <b>{allNow}</b>
            </span>
            {Object.entries(s?.this_month_by_source ?? {})
              .sort((a, b) => b[1] - a[1])
              .map(([k, v]) => (
                <span key={k} className="mr-3 inline-block">
                  {k}: <b>{v}</b>
                </span>
              ))}
          </div>
        </div>
        <div className="mt-4">
          <Table
            head={["Maand", "Leads", "Organisch"]}
            rows={(s?.months ?? []).map((m) => [m.month, m.leads, m.organic])}
          />
        </div>
      </Box>

      <Box
        open
        glance={
          d.actions?.items.length
            ? `samen +${d.actions.items.reduce((t, a) => t + a.leads, 0).toLocaleString("nl-BE", { maximumFractionDigits: 1 })} leads/maand`
            : undefined
        }
        title={`Top 10 acties${d.actions ? ` (week van ${new Date(d.actions.week).toLocaleDateString("nl-BE")})` : ""}`}
        note="Elke maandag berekend uit de eigen cijfers. 'Leads' is een ruwe schatting van extra leads per maand, alleen om te rangschikken."
      >
        {d.actions?.items.length ? (
          <ol className="divide-y divide-line text-sm [&>li]:py-2.5 [&>li:first-child]:pt-0">
            {d.actions.items.map((a, i) => (
              <li key={i}>
                <p>
                  <span className="label mr-2 text-gold-ink">{TYPE[a.type] ?? a.type}</span>
                  <b>{a.title}</b>{" "}
                  <span className="text-muted-foreground">
                    (+{a.leads.toLocaleString("nl-BE")} leads/maand)
                  </span>
                </p>
                <p className="text-muted-foreground">{a.why}</p>
                <p>→ {a.todo}</p>
              </li>
            ))}
          </ol>
        ) : (
          <p className="text-sm text-muted-foreground">De eerste lijst komt maandagnacht.</p>
        )}
      </Box>

      <Box
        glance={`${d.pages.length} pagina's met een lead`}
        title="Leads per pagina (90 dagen)"
        note="Pagina waarop het formulier werd verstuurd; klikken en vertoningen uit Search Console, sessies en generate_lead uit GA4."
      >
        <Table
          head={[
            "Pagina",
            "Leads",
            "Organisch",
            "Klikken",
            "Vertoningen",
            "Sessies GA4",
            "Leads GA4",
          ]}
          rows={d.pages.map((p) => [
            p.page,
            p.leads,
            p.organic,
            nf(p.clicks),
            nf(p.impressions),
            nf(p.sessions),
            nf(p.ga4_leads),
          ])}
        />
      </Box>

      <Box
        glance={d.keywords.length ? `${d.keywords.length} zoekwoorden` : "nog geen gegevens"}
        title="Leads per zoekwoord (schatting, 90 dagen)"
        note="Google zegt niet welk zoekwoord een bezoeker gebruikte. De organische leads van een pagina zijn verdeeld over haar zoekwoorden volgens hun aandeel in de klikken."
      >
        <Table
          head={["Zoekwoord", "Leads (geschat)", "Klikken", "Vertoningen", "Positie", "Pagina"]}
          rows={d.keywords.map((k) => [
            k.query,
            Number(k.est_leads).toLocaleString("nl-BE", { maximumFractionDigits: 2 }),
            nf(k.clicks),
            nf(k.impressions),
            k.avg_position?.toFixed(1) ?? "–",
            k.top_page,
          ])}
        />
      </Box>

      <Box
        glance={`${SOURCES.filter(([k]) => lastRun.get(k)?.ok).length} van ${SOURCES.length} OK · laatste run ${dt(d.runs[0]?.ran_at)}`}
        title="Bronnen"
        note="Elke nacht door de GitHub-taak 'SEO data' (PMS → Planning). Klik op 'run' voor het volledige verslag."
      >
        <Table
          head={["Bron", "Laatste run", "Status", "Items", "Samenvatting"]}
          rows={SOURCES.map(([key, label]) => {
            const r = lastRun.get(key);
            return [
              label,
              r ? (
                r.run_url ? (
                  <a className="underline" href={r.run_url} target="_blank" rel="noreferrer">
                    {dt(r.ran_at)} · run
                  </a>
                ) : (
                  dt(r.ran_at)
                )
              ) : (
                "nog niet"
              ),
              r ? (
                r.ok ? (
                  <span className="text-green-700">OK</span>
                ) : (
                  <span className="text-red-700">mislukt</span>
                )
              ) : (
                "–"
              ),
              r ? nf(r.items) : "–",
              <span className="block max-w-xl text-left text-xs">{r?.summary ?? ""}</span>,
            ];
          })}
        />
      </Box>

      <Box
        glance={`${nf(d.index.reduce((t, x) => t + Number(x.indexed), 0))} geïndexeerd van ${nf(d.index.reduce((t, x) => t + Number(x.inspected), 0))} gecontroleerd`}
        title="Indexering in Google"
        note="URL Inspection API: elke nacht een deel van de sitemap-URL's (max. 2.000 per dag); eerst pagina's, artikels en gidsen, dan woningen."
      >
        <Table
          head={["Soort", "URL's", "Gecontroleerd", "Geïndexeerd", "Niet", "7+ dagen niet"]}
          rows={d.index.map((x) => [
            x.kind,
            nf(x.urls),
            nf(x.inspected),
            nf(x.indexed),
            nf(x.not_indexed),
            nf(x.waiting_7d),
          ])}
        />
        {d.sitemaps.length ? (
          <div className="mt-4">
            <Table
              head={[
                "Sitemap / feed",
                "Ingediend",
                "Geïndexeerd",
                "Fouten",
                "Waarschuwingen",
                "Laatst ingediend",
              ]}
              rows={d.sitemaps.map((x) => [
                path(x.key),
                nf(x.data["submitted"]),
                nf(x.data["indexed"]),
                nf(x.data["errors"]),
                nf(x.data["warnings"]),
                dt(x.data["last_submitted"] as string | null),
              ])}
            />
          </div>
        ) : null}
      </Box>

      <Box
        glance={
          phoneLcp != null ? (
            <span className={phoneLcp > 2500 ? "font-semibold text-red-700" : ""}>
              gsm laadt in {(phoneLcp / 1000).toLocaleString("nl-BE", { maximumFractionDigits: 1 })}{" "}
              s (doel 2,5 s)
            </span>
          ) : undefined
        }
        title="Snelheid (mobiel)"
        note="PageSpeed Insights (labo) elke maandag; CrUX = echte Chrome-bezoekers, 28 dagen. Goed: LCP < 2.500 ms, INP < 200 ms, CLS < 0,1."
      >
        <Table
          head={["Pagina", "Score", "LCP labo", "LCP echt", "INP echt", "CLS echt"]}
          rows={d.psi
            .sort((a, b) => Number(a.data["score"]) - Number(b.data["score"]))
            .map((x) => [
              path(x.key),
              x.data["score"],
              nf(x.data["lcp"]),
              x.data["field_lcp"] != null ? nf(x.data["field_lcp"]) : "–",
              x.data["field_inp"] != null ? nf(x.data["field_inp"]) : "–",
              x.data["field_cls"] != null ? String(x.data["field_cls"]) : "–",
            ])}
        />
        {d.crux.length ? (
          <p className="mt-3 text-sm">
            {d.crux.map((c) => (
              <span key={c.sub} className="mr-6 inline-block">
                <b>{c.sub === "PHONE" ? "Gsm" : "Computer"}</b>: LCP {nf(c.data["lcp"])} ms · INP{" "}
                {nf(c.data["inp"])} ms · CLS {String(c.data["cls"])}
              </span>
            ))}
          </p>
        ) : null}
      </Box>

      <Box
        glance={`${d.positions.filter((x) => Number(x.data["pos"]) > 0 && Number(x.data["pos"]) <= 10).length} van ${d.positions.length} in de top 10`}
        title="Posities gevolgde zoekwoorden"
        note={`Elke nacht. Zonder SE Ranking (proef gestopt, niet betaald) komen de posities gratis uit Search Console: gemiddelde positie over 7 dagen; zonder vertoningen = niet gevonden.${
          monthCredits ? ` SE Ranking-kredieten deze maand: ${monthCredits}.` : ""
        }`}
      >
        <Table
          head={[
            "Zoekwoord",
            "Zoekmachine",
            "Positie",
            "Verschil",
            "Volume / vertoningen",
            "Pagina",
          ]}
          rows={d.positions
            .sort((a, b) => (Number(a.data["pos"]) || 999) - (Number(b.data["pos"]) || 999))
            .map((x) => [
              x.key,
              x.sub,
              Number(x.data["pos"]) || "niet in top 100",
              Number(x.data["change"]) || "",
              x.data["volume"] != null
                ? nf(x.data["volume"])
                : `${nf(x.data["impressions"])} vert. · ${nf(x.data["clicks"])} klikken`,
              x.data["url"] ? path(String(x.data["url"])) : "–",
            ])}
        />
      </Box>

      <Box
        glance={
          <span className={aiHit ? "" : "font-semibold text-red-700"}>
            Gold Estates genoemd bij {aiHit} van {d.sevPrompt.length} vragen
          </span>
        }
        title="AI-zichtbaarheid (SE Visible)"
        note="ChatGPT, AI Overviews en AI Mode, locatie Brussel. Proef liep tot december 2026: zonder SE Ranking blijft hier de laatste meting staan (export in Drive, map SE Ranking export 21 dec 2026)."
      >
        <Table
          head={["Merk", "Zichtbaarheid", "Vermeldingen", "Share of voice", "Gem. plaats"]}
          rows={d.sevBrand
            .sort((a, b) => Number(b.data["visibility_score"]) - Number(a.data["visibility_score"]))
            .filter((x, i) => i < 15 || Number(x.data["own"]))
            .map((x) => [
              Number(x.data["own"]) ? <b>{x.key}</b> : x.key,
              nf(x.data["visibility_score"]),
              nf(x.data["total_mentions"]),
              `${nf(x.data["share_of_voice"])}%`,
              Number(x.data["avg_position"]) ? Number(x.data["avg_position"]).toFixed(1) : "–",
            ])}
        />
        <div className="mt-4">
          <Table
            head={["Vraag", "Gold Estates genoemd", "Zichtbaarheid", "AI noemt vooral"]}
            rows={d.sevPrompt.map((x) => [
              x.key,
              Number(x.data["mentions"]) ? (
                `ja (${x.data["mentions"]})`
              ) : (
                <span className="text-red-700">nee</span>
              ),
              nf(x.data["visibility_score"]),
              <span className="text-xs">{String(x.data["tops"] ?? "")}</span>,
            ])}
          />
        </div>
      </Box>

      <Box
        title="Bing (30 dagen)"
        note="Bing Webmaster Tools; zoektermen over 90 dagen."
        glance={`${nf(bing["clicks"])} klikken · ${nf(bing["impressions"])} vertoningen`}
      >
        <p className="mb-3 text-sm">
          <b>{nf(bing["clicks"])}</b> klikken · <b>{nf(bing["impressions"])}</b> vertoningen
        </p>
        <Table
          head={["Zoekterm", "Klikken", "Vertoningen", "Positie"]}
          rows={d.bingQueries.map((x) => [
            x.key,
            nf(x.vals["clicks"]),
            nf(x.vals["impressions"]),
            x.vals["impressions"]
              ? (Number(x.vals["pos_x_impr"]) / Number(x.vals["impressions"])).toFixed(1)
              : "–",
          ])}
        />
      </Box>

      <Box
        glance={`${nf(d.ga4Channels.reduce((t, x) => t + Number(x.vals["sessions"] ?? 0), 0))} sessies · ${nf(d.ga4Leads.reduce((t, x) => t + Number(x.vals["leads"] ?? 0), 0))} formulieren`}
        title="Google Analytics 4 (30 dagen)"
        note="Sessies per kanaal en generate_lead-events (formulieren) per kanaal."
      >
        <div className="grid gap-6 md:grid-cols-2">
          <Table
            head={["Kanaal", "Sessies", "Betrokken"]}
            rows={d.ga4Channels.map((x) => [
              x.key || "(onbekend)",
              nf(x.vals["sessions"]),
              nf(x.vals["engaged"]),
            ])}
          />
          <Table
            head={["Kanaal", "Leads (GA4)"]}
            rows={d.ga4Leads.map((x) => [x.key || "(onbekend)", nf(x.vals["leads"])])}
          />
        </div>
      </Box>

      <Box
        title="Beschikbaarheid"
        note="UptimeRobot (elke 5 minuten) en het https-certificaat."
        glance={`${d.uptime[0] ? `${d.uptime[0].data["ratio_1d"]}% online` : "–"}${d.cert[0] ? ` · certificaat nog ${nf(d.cert[0].data["days_left"])} dagen` : ""}`}
      >
        <Table
          head={["Dag", "Monitor", "Online", "Gem. ms", "Onderbrekingen", "Minuten offline"]}
          rows={d.uptime.map((x) => [
            new Date(x.date).toLocaleDateString("nl-BE"),
            x.key,
            `${x.data["ratio_1d"]}%`,
            nf(x.data["avg_ms"]),
            nf(x.data["downs"]),
            nf(x.data["down_minutes"]),
          ])}
        />
        {d.cert[0] ? (
          <p className="mt-3 text-sm">
            Certificaat {d.cert[0].key}: nog <b>{nf(d.cert[0].data["days_left"])}</b> dagen geldig
            (melding vanaf 14 dagen).
          </p>
        ) : null}
      </Box>
    </div>
  );
}

function formatGoalDate(d: string) {
  return new Date(`${d}T12:00:00Z`).toLocaleDateString("nl-BE", {
    day: "numeric",
    month: "long",
    year: "numeric",
  });
}
