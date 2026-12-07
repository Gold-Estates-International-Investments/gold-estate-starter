import { useQuery } from "@tanstack/react-query";
import { createFileRoute, Link } from "@tanstack/react-router";
import type { ReactNode } from "react";
import { usePmsAuth } from "@/lib/pms/auth";
import { db, formatDate } from "@/lib/pms/db";
import { costSpike, usePulse, type Pulse } from "@/lib/pms/pulse";
import { SchemaHint } from "@/lib/pms/schema-hint";

export const Route = createFileRoute("/pms-admin/")({
  component: Overview,
});

interface Feed {
  id: number;
  name: string;
  prefix: string;
  active: boolean;
  last_run_at: string | null;
  last_status: string | null;
  last_count: number | null;
}

function greeting(): string {
  const h = new Date().getHours();
  if (h < 6) return "Goedenacht";
  if (h < 12) return "Goedemorgen";
  if (h < 18) return "Goedemiddag";
  return "Goedenavond";
}

const nf = (n: number | null | undefined, digits = 0) =>
  n == null
    ? "…"
    : n.toLocaleString("nl-BE", { minimumFractionDigits: digits, maximumFractionDigits: digits });
const usd = (n: number) => `$${nf(n, 2)}`;

type Kind = "problem" | "warn" | "chance";
interface Todo {
  key: string;
  kind: Kind;
  title: string;
  detail: string;
  to: string;
  action: string;
  gain?: number;
}

const KIND: Record<Kind, { label: string; cls: string }> = {
  problem: { label: "Probleem", cls: "bg-[#f7e3e1] text-[#b3261e]" },
  warn: { label: "Let op", cls: "bg-[#fbefd9] text-[#8a5200]" },
  chance: { label: "Kans", cls: "bg-[#e4f1e9] text-[#2e7d4f]" },
};

/** What needs doing now, problems first. Only exceptions: a quiet night gives an empty list. */
function todos(p: Pulse, isAdmin: boolean): Todo[] {
  const out: Todo[] = [];
  if (p.missed)
    out.push({
      key: "missed",
      kind: "problem",
      title: `${p.missed} ${p.missed === 1 ? "aanvraag staat" : "aanvragen staan"} nog niet in het CRM`,
      detail: "Website → HighLevel lukte niet en niemand handelde ze af (30 dagen, zonder testen).",
      to: "/pms-admin/aanvragen",
      action: "Naar aanvragen",
    });
  if (isAdmin && p.costs && costSpike(p.costs))
    out.push({
      key: "cost",
      kind: "problem",
      title: `AI-kosten vandaag ${usd(p.costs.today)}`,
      detail: `${p.costs.topTask ? `Vooral ${p.costs.topTask}. ` : ""}Een gewone dag kost ${usd(p.costs.usualDay)}.`,
      to: "/pms-admin/kosten",
      action: "Bekijk kosten",
    });
  if (p.feedsOk && p.feedsOk.ok < p.feedsOk.active)
    out.push({
      key: "feeds",
      kind: "problem",
      title: `${p.feedsOk.active - p.feedsOk.ok} van ${p.feedsOk.active} feeds liepen fout`,
      detail: "De laatste import van die feeds gaf geen 'success'.",
      to: "/pms-admin/feeds",
      action: "Bekijk feeds",
    });
  if (p.ga4Leads7 === 0 && (p.requests7 ?? 0) > 0)
    out.push({
      key: "ga4",
      kind: "warn",
      title: "GA4 telt geen formulieren",
      detail: `${p.requests7} ${p.requests7 === 1 ? "aanvraag" : "aanvragen"} in 7 dagen, maar 0 × generate_lead in GA4.`,
      to: "/pms-admin/seo",
      action: "Bekijk meting",
    });
  if (p.lcpPhone && p.lcpPhone > 2500)
    out.push({
      key: "lcp",
      kind: "warn",
      title: `Gsm laadt in ${nf(p.lcpPhone / 1000, 1)} s (doel 2,5 s)`,
      detail: "Echte bezoekers, 28 dagen (CrUX). Meestal is de grote foto bovenaan de oorzaak.",
      to: "/pms-admin/seo",
      action: "Bekijk snelheid",
    });
  for (const [i, a] of (p.actions?.items ?? []).slice(0, 3).entries())
    out.push({
      key: `seo-${i}`,
      kind: "chance",
      title: a.title,
      detail: a.why,
      to: "/pms-admin/seo",
      action: "Naar SEO",
      gain: a.leads,
    });
  return out;
}

function Overview() {
  const auth = usePmsAuth();
  const firstName = (auth.profile?.full_name ?? "").split(" ")[0];
  const pulse = usePulse(auth.isAdmin);
  const p = pulse.data;

  const feeds = useQuery({
    queryKey: ["pms", "dashboard"],
    queryFn: async () => {
      const one = await db.rpc("pms_dashboard");
      if (one.error) throw one.error;
      return ((one.data as { feeds?: Feed[] } | null)?.feeds ?? []) as Feed[];
    },
  });

  const list = p ? todos(p, auth.isAdmin) : [];
  const L = p?.leads;
  const maxCh = Math.max(1, ...(p?.channels ?? []).map((c) => c[1]));

  return (
    <div className="wrap py-8 md:py-10">
      <div className="flex flex-wrap items-baseline justify-between gap-x-6 gap-y-1">
        <h1 className="text-3xl font-light tracking-[-0.03em] md:text-4xl">
          {greeting()}
          {firstName ? `, ${firstName}` : ""}
        </h1>
        <p className="text-xs text-muted-foreground">
          {p?.updatedAt ? `Cijfers bijgewerkt ${formatDate(p.updatedAt)}` : "Cijfers laden…"}
        </p>
      </div>

      {/* The four numbers that matter, each opening its own page. */}
      <div className="mt-6 grid grid-cols-2 gap-px border border-line bg-line lg:grid-cols-[1.6fr_1fr_1fr_1fr]">
        <Link
          to="/pms-admin/seo"
          className="col-span-2 bg-white px-5 py-4 transition-colors hover:bg-paper lg:col-span-1"
        >
          <div className="label text-muted-foreground">Leads deze maand</div>
          <div className="num mt-1 text-4xl font-light">
            {L ? L.now : "…"}
            <span className="text-lg text-muted-foreground"> / {L?.target ?? 50}</span>
          </div>
          {L ? (
            <>
              <div
                className="relative mt-3 h-2 bg-paper"
                role="img"
                aria-label={`${L.now} van ${L.target} leads; verwacht ${L.pace} aan dit tempo`}
              >
                <span
                  className="absolute inset-y-0 left-0 bg-gold/40"
                  style={{ width: `${Math.min(100, (L.pace / L.target) * 100)}%` }}
                />
                <span
                  className="absolute inset-y-0 left-0 bg-gold-ink"
                  style={{ width: `${Math.min(100, (L.now / L.target) * 100)}%` }}
                />
              </div>
              <p className="num mt-2 text-xs text-muted-foreground">
                Verwacht <b className="text-ink">{L.pace}</b> aan dit tempo (dag {L.day} van{" "}
                {L.daysInMonth})
                {L.prev != null ? (
                  <>
                    {" · "}vorige maand <b className="text-ink">{L.prev}</b>
                  </>
                ) : null}
                {L.bySource.length ? (
                  <> · {L.bySource.map(([k, v]) => `${k} ${v}`).join(", ")}</>
                ) : null}
              </p>
            </>
          ) : null}
        </Link>
        <Kpi
          to="/pms-admin/aanvragen"
          label="Aanvragen · 7 dagen"
          value={nf(p?.requests7)}
          sub={
            p?.missed ? (
              <span className="font-semibold text-[#b3261e]">{p.missed} nog niet in CRM</span>
            ) : (
              "Alles in het CRM"
            )
          }
        />
        {auth.isAdmin ? (
          <Kpi
            to="/pms-admin/kosten"
            label="AI-kosten · 31 dagen"
            value={p?.costs ? usd(p.costs.total31) : "…"}
            sub={
              p?.costs ? (
                costSpike(p.costs) ? (
                  <span className="font-semibold text-[#b3261e]">Vandaag {usd(p.costs.today)}</span>
                ) : (
                  `Vandaag ${usd(p.costs.today)}`
                )
              ) : null
            }
          />
        ) : (
          <Kpi
            to="/pms-admin/seo"
            label="Google-klikken · 28 dagen"
            value={nf(p?.gsc?.clicks)}
            sub={p?.gsc ? `${nf(p.gsc.impressions)} vertoningen` : null}
          />
        )}
        <Kpi
          to="/pms-admin/panden"
          label="Panden online"
          value={nf(p?.online)}
          sub={
            p?.total != null
              ? `van ${nf(p.total)}${p.feedsOk ? ` · ${p.feedsOk.ok}/${p.feedsOk.active} feeds ok` : ""}`
              : null
          }
        />
      </div>

      <div className="mt-6 grid gap-6 lg:grid-cols-[1.6fr_1fr]">
        <section className="border border-line bg-white" aria-labelledby="todo-h">
          <div className="flex items-baseline justify-between border-b border-line px-5 py-3">
            <h2 id="todo-h" className="text-lg font-semibold">
              Nu doen
            </h2>
            <span className="text-xs text-muted-foreground">
              {pulse.isLoading
                ? "laden…"
                : `${list.length} ${list.length === 1 ? "punt" : "punten"}`}
            </span>
          </div>
          {pulse.isLoading ? (
            <p className="px-5 py-6 text-sm text-muted-foreground">Laden…</p>
          ) : list.length === 0 ? (
            <p className="px-5 py-6 text-sm text-muted-foreground">
              Niets dringends. De nachttaken lopen; hier verschijnt alleen wat aandacht vraagt.
            </p>
          ) : (
            <ul className="divide-y divide-line">
              {list.map((t) => (
                <li
                  key={t.key}
                  className="grid grid-cols-[auto_1fr] items-start gap-x-3 gap-y-2 px-5 py-3 sm:grid-cols-[auto_1fr_auto]"
                >
                  <span
                    className={`mt-0.5 whitespace-nowrap px-1.5 py-0.5 text-[10.5px] font-bold uppercase tracking-[0.06em] ${KIND[t.kind].cls}`}
                  >
                    {KIND[t.kind].label}
                  </span>
                  <div className="min-w-0 text-sm">
                    <b className="font-semibold">{t.title}</b>
                    {t.gain ? (
                      <span className="num ml-1.5 font-semibold text-[#2e7d4f]">
                        +{nf(t.gain, 2)} leads/maand
                      </span>
                    ) : null}
                    <p className="mt-0.5 text-[13px] text-muted-foreground">{t.detail}</p>
                  </div>
                  <Link
                    to={t.to}
                    className="col-start-2 inline-flex min-h-9 items-center justify-self-start whitespace-nowrap bg-ink px-3 text-[13px] font-semibold text-white transition-colors hover:bg-gold-ink sm:col-start-3 sm:justify-self-end"
                  >
                    {t.action}
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </section>

        <section className="border border-line bg-white" aria-labelledby="ch-h">
          <div className="flex items-baseline justify-between border-b border-line px-5 py-3">
            <h2 id="ch-h" className="text-lg font-semibold">
              Bezoekers per kanaal
            </h2>
            <span className="text-xs text-muted-foreground">GA4 · sessies, 30 dagen</span>
          </div>
          <div className="px-5 py-4">
            {p?.channels.length ? (
              <ul className="space-y-2">
                {p.channels.map(([k, v]) => (
                  <li
                    key={k}
                    className="grid grid-cols-[112px_1fr_40px] items-center gap-2 text-sm"
                  >
                    <span className="truncate">{k}</span>
                    <span className="h-2.5 bg-paper">
                      <span
                        className="block h-full bg-gold"
                        style={{ width: `${(v / maxCh) * 100}%` }}
                      />
                    </span>
                    <span className="num text-right font-semibold">{nf(v)}</span>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="text-sm text-muted-foreground">
                {pulse.isLoading ? "Laden…" : "Nog geen GA4-gegevens."}
              </p>
            )}
          </div>
        </section>
      </div>

      {/* SEO in one line; the details are on PMS → SEO. */}
      <Link
        to="/pms-admin/seo"
        className="mt-6 grid grid-cols-2 gap-px border border-line bg-line sm:grid-cols-3 lg:grid-cols-6"
        aria-label="SEO-cijfers, naar de SEO-pagina"
      >
        {[
          ["Google-klikken · 28 d", nf(p?.gsc?.clicks)],
          ["Vertoningen", nf(p?.gsc?.impressions)],
          ["Gem. positie", p?.gsc?.position != null ? nf(p.gsc.position, 1) : "–"],
          ["Top 10 (SE Ranking)", p?.top10 ? `${p.top10.hit} / ${p.top10.total}` : "–"],
          ["AI noemt ons", p?.aiMentions ? `${p.aiMentions.hit} / ${p.aiMentions.total}` : "–"],
          ["Website online", p?.uptime != null ? `${nf(p.uptime, 0)} %` : "–"],
        ].map(([k, v]) => (
          <div key={k} className="bg-white px-4 py-3 transition-colors hover:bg-paper">
            <div className="text-xs text-muted-foreground">{k}</div>
            <div className="num mt-0.5 text-xl font-semibold">{v}</div>
          </div>
        ))}
      </Link>

      <details className="group mt-6 border border-line bg-white">
        <summary className="flex cursor-pointer items-baseline justify-between px-5 py-3 text-lg font-semibold">
          Feeds
          <span className="text-xs font-normal text-muted-foreground">
            {p?.feedsOk
              ? `${p.feedsOk.ok} van ${p.feedsOk.active} actief ok · laatste import ${formatDate(p.feedsOk.last)}`
              : "toon"}
          </span>
        </summary>
        {feeds.error && <SchemaHint error={feeds.error} />}
        <div className="overflow-x-auto border-t border-line">
          <table className="w-full min-w-[640px] text-sm">
            <thead className="text-left text-xs text-muted-foreground">
              <tr className="border-b border-line">
                <th className="px-5 py-2 font-medium">Naam</th>
                <th className="px-4 py-2 font-medium">Prefix</th>
                <th className="px-4 py-2 font-medium">Actief</th>
                <th className="px-4 py-2 font-medium">Laatste import</th>
                <th className="px-4 py-2 text-right font-medium">Panden</th>
              </tr>
            </thead>
            <tbody>
              {(feeds.data ?? []).map((f) => (
                <tr key={f.id} className="border-b border-line last:border-0">
                  <td className="px-5 py-2">{f.name}</td>
                  <td className="px-4 py-2">{f.prefix}</td>
                  <td className="px-4 py-2">{f.active ? "Ja" : "Nee"}</td>
                  <td className="px-4 py-2">
                    {formatDate(f.last_run_at)} {f.last_status ? `(${f.last_status})` : ""}
                  </td>
                  <td className="num px-4 py-2 text-right">{f.last_count ?? "—"}</td>
                </tr>
              ))}
              {feeds.data && feeds.data.length === 0 && (
                <tr>
                  <td colSpan={5} className="px-5 py-6 text-center text-muted-foreground">
                    Nog geen feeds.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </details>
    </div>
  );
}

function Kpi({
  to,
  label,
  value,
  sub,
}: {
  to: string;
  label: string;
  value: string;
  sub: ReactNode;
}) {
  return (
    <Link to={to} className="bg-white px-5 py-4 transition-colors hover:bg-paper">
      <div className="label text-muted-foreground">{label}</div>
      <div className="num mt-1 text-3xl font-light">{value}</div>
      {sub ? <div className="mt-1 text-xs text-muted-foreground">{sub}</div> : null}
    </Link>
  );
}
