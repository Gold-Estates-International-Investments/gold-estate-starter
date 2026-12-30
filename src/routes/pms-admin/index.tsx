import { useQuery } from "@tanstack/react-query";
import { createFileRoute, Link } from "@tanstack/react-router";
import { AlertCircle, Clock, TrendingUp, type LucideIcon } from "lucide-react";
import type { ReactNode } from "react";
import { usePmsAuth } from "@/lib/pms/auth";
import { DayOverview } from "@/lib/pms/day-overview";
import { db, formatDate } from "@/lib/pms/db";
import { costSpike, usePulse, type Pulse } from "@/lib/pms/pulse";
import { SchemaHint } from "@/lib/pms/schema-hint";
import { getToday } from "@/lib/pms/notify.functions";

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

const KIND: Record<Kind, { label: string; ico: string; icon: LucideIcon }> = {
  problem: { label: "Probleem", ico: "is-red", icon: AlertCircle },
  warn: { label: "Let op", ico: "is-gold", icon: Clock },
  chance: { label: "Kans", ico: "is-grn", icon: TrendingUp },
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
    <div className="wrap ap-page">
      <h1 className="ap-h1">
        {greeting()}
        {firstName ? `, ${firstName}` : ""}
      </h1>
      <p className="ap-intro">
        {p?.updatedAt ? `Cijfers bijgewerkt ${formatDate(p.updatedAt)}` : "Cijfers laden…"}
      </p>

      <div className="ap-grid">
        {/* The goal: leads this month against the target. */}
        <Link to="/pms-admin/seo" className="ap-tile ap-span12">
          <div className="ap-hero">
            <div>
              <div className="ap-tile-h">Leads deze maand</div>
              <div className="ap-bignum">
                {L ? L.now : "…"}
                <small> / {L?.target ?? 50}</small>
              </div>
              {L ? (
                <p>
                  Aan dit tempo eindig je op <b>{L.pace}</b>
                  {L.prev != null ? (
                    <>
                      {" "}
                      · vorige maand <b>{L.prev}</b>
                    </>
                  ) : null}
                  {L.bySource.length ? (
                    <> · {L.bySource.map(([k, v]) => `${k} ${v}`).join(", ")}</>
                  ) : null}
                </p>
              ) : null}
            </div>
            {L ? (
              <div>
                <div
                  className="ap-meter"
                  role="img"
                  aria-label={`${L.now} van ${L.target} leads; verwacht ${L.pace} aan dit tempo`}
                >
                  <i
                    className="is-pace"
                    style={{ width: `${Math.min(100, (L.pace / L.target) * 100)}%` }}
                  />
                  <i
                    className="is-now"
                    style={{ width: `${Math.min(100, (L.now / L.target) * 100)}%` }}
                  />
                </div>
                <div className="ap-ticks">
                  <span>
                    Dag <b>{L.day}</b> van {L.daysInMonth}
                  </span>
                  <span>
                    Doel <b>{L.target}</b>
                  </span>
                </div>
              </div>
            ) : null}
          </div>
        </Link>

        <Tile
          to="/pms-admin/aanvragen"
          label="Aanvragen · 7 dagen"
          value={nf(p?.requests7)}
          sub={p?.missed ? `${p.missed} nog niet in CRM` : "Alles in het CRM"}
          tone={p?.missed ? "red" : "grn"}
        />
        {auth.isAdmin ? (
          <Tile
            to="/pms-admin/kosten"
            label="AI-kosten · 31 dagen"
            value={p?.costs ? usd(p.costs.total31) : "…"}
            sub={p?.costs ? `Vandaag ${usd(p.costs.today)}` : null}
            tone={p?.costs && costSpike(p.costs) ? "red" : undefined}
          />
        ) : (
          <Tile
            to="/pms-admin/seo"
            label="Google-klikken · 28 dagen"
            value={nf(p?.gsc?.clicks)}
            sub={p?.gsc ? `${nf(p.gsc.impressions)} vertoningen` : null}
          />
        )}
        <Tile
          to="/pms-admin/panden"
          label="Panden online"
          value={nf(p?.online)}
          sub={
            p?.total != null
              ? `van ${nf(p.total)}${p.feedsOk ? ` · ${p.feedsOk.ok}/${p.feedsOk.active} feeds ok` : ""}`
              : null
          }
          tone={p?.feedsOk && p.feedsOk.ok < p.feedsOk.active ? "red" : undefined}
        />
      </div>

      <div className="ap-sect">
        <h2 id="todo-h">Nu doen</h2>
        <span>
          {pulse.isLoading ? "laden…" : `${list.length} ${list.length === 1 ? "punt" : "punten"}`}
        </span>
      </div>
      <section className="ap-list" aria-labelledby="todo-h">
        {pulse.isLoading ? (
          <p className="ap-empty">Laden…</p>
        ) : list.length === 0 ? (
          <p className="ap-empty">
            Niets dringends. De nachttaken lopen; hier verschijnt alleen wat aandacht vraagt.
          </p>
        ) : (
          list.map((t) => {
            const Icon = KIND[t.kind].icon;
            return (
              <Link key={t.key} to={t.to} className="ap-row">
                <span className={`ap-ico ${KIND[t.kind].ico}`} aria-label={KIND[t.kind].label}>
                  <Icon aria-hidden="true" />
                </span>
                <div className="min-w-0">
                  <div className="ap-t">{t.title}</div>
                  <div className="ap-d">
                    {t.gain ? <em>+{nf(t.gain, 2)} leads/maand · </em> : null}
                    {t.detail}
                  </div>
                </div>
                <span className="ap-pill is-soft">{t.action}</span>
              </Link>
            );
          })
        )}
      </section>

      {auth.isAdmin ? <DayOverview /> : null}
      {auth.isAdmin ? <Today /> : null}

      <div className="ap-grid">
        <section className="ap-tile ap-span6" aria-labelledby="ch-h">
          <div className="ap-tile-h" id="ch-h">
            Bezoekers per kanaal · 30 dagen
          </div>
          {p?.channels.length ? (
            <div className="ap-hbars">
              {p.channels.map(([k, v]) => (
                <div key={k} className="ap-hbar">
                  <span>{k}</span>
                  <i>
                    <b style={{ width: `${(v / maxCh) * 100}%` }} />
                  </i>
                  <em>{nf(v)}</em>
                </div>
              ))}
            </div>
          ) : (
            <p className="ap-note">{pulse.isLoading ? "Laden…" : "Nog geen GA4-gegevens."}</p>
          )}
        </section>

        <Link to="/pms-admin/seo" className="ap-tile ap-span6" aria-label="SEO, naar de SEO-pagina">
          <div className="ap-tile-h">Gevonden worden · 28 dagen</div>
          <div className="ap-twin">
            <div>
              <div className="ap-big2">{nf(p?.gsc?.clicks)}</div>
              <div className="ap-s">Google-klikken</div>
            </div>
            <div>
              <div className="ap-big2">{p?.top10 ? p.top10.hit : "–"}</div>
              <div className="ap-s">
                {p?.top10 ? `van ${p.top10.total} woorden in top 10` : "woorden in top 10"}
              </div>
            </div>
          </div>
          <p className="ap-note">
            {nf(p?.gsc?.impressions)} vertoningen · gem. positie{" "}
            {p?.gsc?.position != null ? nf(p.gsc.position, 1) : "–"} · AI noemt ons{" "}
            {p?.aiMentions ? `${p.aiMentions.hit}/${p.aiMentions.total}` : "–"} · online{" "}
            {p?.uptime != null ? `${nf(p.uptime, 0)} %` : "–"}
          </p>
          <span className="ap-more">Naar SEO ›</span>
        </Link>
      </div>

      <details className="ap-list mt-5">
        <summary className="ap-row is-plain cursor-pointer">
          <span className="ap-t">Feeds</span>
          <span className="ap-s">
            {p?.feedsOk
              ? `${p.feedsOk.ok} van ${p.feedsOk.active} ok · laatste import ${formatDate(p.feedsOk.last)}`
              : "toon"}
          </span>
          <span className="ap-chev">›</span>
        </summary>
        {feeds.error && <SchemaHint error={feeds.error} />}
        <div className="overflow-x-auto">
          <table className="w-full min-w-[640px] text-sm">
            <thead className="text-left text-xs text-muted-foreground">
              <tr className="border-b border-line">
                <th className="px-5 py-2">Naam</th>
                <th className="px-4 py-2">Prefix</th>
                <th className="px-4 py-2">Actief</th>
                <th className="px-4 py-2">Laatste import</th>
                <th className="px-4 py-2 text-right">Panden</th>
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

function Tile({
  to,
  label,
  value,
  sub,
  tone,
}: {
  to: string;
  label: string;
  value: string;
  sub: ReactNode;
  tone?: "red" | "grn" | undefined;
}) {
  return (
    <Link to={to} className="ap-tile ap-span4">
      <div className="ap-tile-h">{label}</div>
      <div className="ap-v">{value}</div>
      {sub ? <div className={`ap-s${tone ? ` is-${tone}` : ""}`}>{sub}</div> : null}
    </Link>
  );
}

const hhmm = (iso: string) =>
  new Date(iso).toLocaleTimeString("nl-BE", { hour: "2-digit", minute: "2-digit" });

/** Today: partner mails and replies, requests, problems and the WhatsApp notices sent. */
function Today() {
  const q = useQuery({
    queryKey: ["pms", "today"],
    queryFn: () => getToday(),
    refetchInterval: 5 * 60_000,
  });
  const d = q.data?.digest;
  const p = d?.partners;
  return (
    <>
      <div className="ap-sect">
        <h2 id="today-h">Vandaag</h2>
        <span>{q.isLoading ? "laden…" : "WhatsApp-dagrapport om 18:00"}</span>
      </div>
      {q.error ? <p className="ap-empty">Kon de cijfers van vandaag niet laden.</p> : null}
      <div className="ap-grid" aria-labelledby="today-h">
        <Link to="/pms-admin/seo" className="ap-tile ap-span4">
          <div className="ap-tile-h">Partner-mails vandaag</div>
          <div className="ap-v">{p ? nf(p.mailedToday) : "…"}</div>
          <div className="ap-s">
            {p
              ? `deze maand ${p.mailedMonth}/${p.monthTarget} · ${p.queue} in de wachtrij${p.bouncesToday ? ` · ${p.bouncesToday} onbestelbaar` : ""}`
              : null}
          </div>
        </Link>
        <Link to="/pms-admin/aanvragen" className="ap-tile ap-span4">
          <div className="ap-tile-h">Websiteaanvragen vandaag</div>
          <div className="ap-v">{d ? nf(d.requestsToday.length) : "…"}</div>
          <div className="ap-s">
            {d?.requestsToday.length
              ? d.requestsToday.map((r) => r.name.split(" ")[0]).join(", ")
              : "nog geen"}
          </div>
        </Link>
        <Link to="/pms-admin/planning" className="ap-tile ap-span4">
          <div className="ap-tile-h">Taken</div>
          <div className="ap-v">{d ? (d.problems.length ? d.problems.length : "OK") : "…"}</div>
          <div className={`ap-s${d?.problems.length ? " is-red" : " is-grn"}`}>
            {d ? (d.problems.length ? d.problems[0]!.title : "Alles liep goed") : null}
          </div>
        </Link>
      </div>

      <div className="ap-grid mt-5">
        <section className="ap-tile ap-span6" aria-label="Doel organische leads">
          <div className="ap-tile-h">
            Doel deze maand: {d?.goal.target ?? 20} organische leads (zonder advertenties)
          </div>
          <div className="ap-v">{d ? `${nf(d.goal.month)} / ${d.goal.target}` : "…"}</div>
          <div
            className={`ap-s${d ? (d.goal.projected >= d.goal.target ? " is-grn" : " is-red") : ""}`}
          >
            {d
              ? `op koers voor ${d.goal.projected} deze maand · vorige maand ${d.goal.lastMonth} · trap jan 20, feb 35, mrt 50, apr 60+`
              : null}
          </div>
        </section>
        <Link to="/pms-admin/seo" className="ap-tile ap-span6">
          <div className="ap-tile-h">Interne links (nachtelijke controle)</div>
          <div className="ap-v">
            {d?.links ? (d.links.broken ? `${d.links.broken} kapot` : "OK") : "—"}
          </div>
          <div className={`ap-s${d?.links?.broken ? " is-red" : ""}`}>
            {d?.links
              ? `${nf(d.links.checked)} adressen nagekeken · ${nf(d.links.autolinks)} automatische links · ${formatDate(d.links.at)}`
              : "nog geen controle gedraaid"}
          </div>
        </Link>
      </div>

      {d?.links?.list?.length ? (
        <details className="ap-list mt-5">
          <summary className="ap-row is-plain cursor-pointer">
            <span className="ap-t">Kapotte links (laatste nachtcontrole)</span>
            <span className="ap-s">{d.links.broken}</span>
            <span className="ap-chev">›</span>
          </summary>
          {d.links.list.map((b) => (
            <a
              key={`${b.path}-${b.from}`}
              href={b.path}
              target="_blank"
              rel="noreferrer"
              className="ap-row"
            >
              <div className="min-w-0">
                <div className="ap-t">{b.path}</div>
                <div className="ap-d">
                  {b.status || "geen antwoord"} · in {b.from}
                </div>
              </div>
            </a>
          ))}
        </details>
      ) : null}

      <section className="ap-list mt-5" aria-label="Antwoorden van partners">
        <div className="ap-row is-plain">
          <span className="ap-t">Antwoorden van partners (op te volgen)</span>
          <span className="ap-s">{p ? p.openReplies.length : "…"}</span>
        </div>
        {p && p.openReplies.length === 0 ? (
          <p className="ap-empty">
            Nog geen antwoorden. Elke werkdag om 09:40 zoekt het PMS nieuwe antwoorden en zet het
            een antwoord klaar in Gmail.
          </p>
        ) : null}
        {(p?.openReplies ?? []).map((r) => (
          <a key={`${r.email}-${r.replied_at}`} href={`mailto:${r.email ?? ""}`} className="ap-row">
            <div className="min-w-0">
              <div className="ap-t">
                {r.name}
                {r.town ? ` · ${r.town}` : ""}
              </div>
              <div className="ap-d">
                {r.email} · antwoordde {formatDate(r.replied_at)}
              </div>
            </div>
            <span className="ap-pill is-soft">Mail terug</span>
          </a>
        ))}
      </section>

      <details className="ap-list mt-5">
        <summary className="ap-row is-plain cursor-pointer">
          <span className="ap-t">WhatsApp-meldingen</span>
          <span className="ap-s">
            {q.data?.notices.length
              ? `laatste ${formatDate(q.data.notices[0]!.at)}${q.data.notices[0]!.ok ? "" : " · niet verstuurd"}`
              : "nog geen"}
          </span>
          <span className="ap-chev">›</span>
        </summary>
        {(q.data?.notices ?? []).map((n) => (
          <div key={n.at} className="ap-row">
            <div className="min-w-0">
              <div className="ap-t">
                {hhmm(n.at)} · {n.title}
                {n.ok ? "" : " (niet verstuurd)"}
              </div>
              <div className="ap-d" style={{ whiteSpace: "pre-line" }}>
                {n.text}
                {n.error ? `\nFout: ${n.error}` : ""}
              </div>
            </div>
          </div>
        ))}
      </details>
    </>
  );
}
