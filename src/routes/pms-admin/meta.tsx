import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Link, createFileRoute } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { ChevronDown, ChevronRight, Pause, RefreshCw } from "lucide-react";
import { Fragment, useState } from "react";
import { Button } from "@/components/ui/button";
import { DESTINATION_LABELS, type Destination } from "@/lib/meta/destinations";
import { usePmsAuth } from "@/lib/pms/auth";
import { formatDate } from "@/lib/pms/db";
import {
  getCampaignLeads,
  getMetaOverview,
  pauseMetaDraft,
  setLeadMilestone,
  syncMetaNow,
  type CampaignLead,
} from "@/lib/meta/meta.functions";

export const Route = createFileRoute("/pms-admin/meta")({
  component: MetaPage,
});

/**
 * PMS → Meta-advertenties (docs/meta-ads.md §7): every campaign of the ad account with spend,
 * leads, viewings, sales and cost per lead / sale; the drafts the PMS made (paused, waiting for
 * a human yes) and the same figures per home. Campaigns not made by the PMS are read-only.
 */
const eur = (n: number | null | undefined, digits = 0) =>
  n == null
    ? "—"
    : new Intl.NumberFormat("nl-BE", {
        style: "currency",
        currency: "EUR",
        minimumFractionDigits: digits,
        maximumFractionDigits: digits,
      }).format(n);
const num = (n: number) => n.toLocaleString("nl-BE");

const STATUS: Record<string, string> = {
  ACTIVE: "Actief",
  PAUSED: "Gepauzeerd",
  CAMPAIGN_PAUSED: "Gepauzeerd",
  ARCHIVED: "Gearchiveerd",
  DELETED: "Verwijderd",
  IN_PROCESS: "In verwerking",
  WITH_ISSUES: "Met problemen",
};
const DRAFT_STATUS: Record<string, string> = {
  created: "Klaar, gepauzeerd — wacht op akkoord",
  demo: "Demo (niet bij Meta)",
  failed: "Mislukt",
  paused: "Gepauzeerd door de PMS",
};

type Overview = Awaited<ReturnType<typeof getMetaOverview>>;
type Campaign = Extract<Overview, { ok: true }>["campaigns"][number];
type Draft = {
  id: number;
  property_id: number | null;
  name: string;
  daily_budget_cents: number;
  destination: string;
  status: string;
  error: string | null;
  demo: boolean;
  meta_campaign_id: string | null;
  created_at: string;
  properties?: { reference?: string; town?: string | null } | null;
};

function MetaPage() {
  const auth = usePmsAuth();
  const qc = useQueryClient();
  const [days, setDays] = useState(30);
  const [open, setOpen] = useState<string | null>(null);
  const fetchOverview = useServerFn(getMetaOverview);
  const sync = useServerFn(syncMetaNow);
  const pause = useServerFn(pauseMetaDraft);

  const q = useQuery({
    queryKey: ["pms", "meta", days],
    queryFn: () => fetchOverview({ data: { days } }),
  });
  const syncNow = useMutation({
    mutationFn: () => sync({ data: { days: Math.max(days, 7) } }),
    onSuccess: () => qc.invalidateQueries({ queryKey: ["pms", "meta"] }),
  });
  const pauseDraft = useMutation({
    mutationFn: (id: number) => pause({ data: { id } }),
    onSuccess: () => qc.invalidateQueries({ queryKey: ["pms", "meta"] }),
  });

  const data = q.data;
  const status = data?.status;
  const campaigns = data?.ok ? data.campaigns : [];
  const drafts = (data?.ok ? data.drafts : []) as Draft[];
  const homes = data?.ok ? data.properties : [];
  const total = campaigns.reduce(
    (s, c) => ({
      spend: s.spend + c.spend,
      leads: s.leads + c.leads,
      metaLeads: s.metaLeads + c.metaLeads,
      viewings: s.viewings + c.viewings,
      sales: s.sales + c.sales,
    }),
    { spend: 0, leads: 0, metaLeads: 0, viewings: 0, sales: 0 },
  );
  const syncErrors = syncNow.data
    ? Object.entries(syncNow.data).filter(([, v]) => v.includes('"error"'))
    : [];

  return (
    <div className="wrap py-8 md:py-12">
      <h1 className="text-4xl font-light tracking-[-0.03em] md:text-5xl">Meta-advertenties</h1>
      <p className="mt-2 max-w-2xl text-sm text-muted-foreground">
        Alle campagnes van het advertentieaccount, met wat ze kosten en opbrengen: leads,
        bezichtigingen en verkopen. De PMS maakt alleen gepauzeerde concepten (naam begint met
        [PMS]) en zet nooit iets aan. Andere campagnes zijn hier alleen te bekijken.
      </p>

      {status?.demo && (
        <div className="mt-6 border border-line bg-white p-4 text-sm">
          <p className="font-medium">Demomodus: er gaat niets naar Meta</p>
          <p className="mt-1 text-muted-foreground">
            Concepten worden alleen in de PMS bewaard, er komen geen cijfers binnen en er gaan geen
            events naar de Conversions API. Nog in te stellen in AI Studio → Secrets:{" "}
            {status.missing.join(", ")}.
          </p>
        </div>
      )}

      <div className="mt-6 flex flex-wrap items-center gap-2 text-sm">
        {[7, 30, 90].map((d) => (
          <button
            key={d}
            type="button"
            onClick={() => setDays(d)}
            className={`min-h-9 border px-3 py-1.5 ${days === d ? "border-ink bg-ink text-white" : "border-line bg-white hover:bg-paper"}`}
          >
            {d} dagen
          </button>
        ))}
        <Button
          variant="outline"
          className="ml-auto"
          onClick={() => syncNow.mutate()}
          disabled={syncNow.isPending || status?.demo}
          title={status?.demo ? "Kan pas met een Meta-token" : undefined}
        >
          <RefreshCw className={`size-4 ${syncNow.isPending ? "animate-spin" : ""}`} />
          {syncNow.isPending ? "Bezig…" : "Nu bijwerken"}
        </Button>
      </div>
      <p className="mt-2 text-xs text-muted-foreground">
        {data?.ok && data.lastSync
          ? `Laatst bijgewerkt ${formatDate(data.lastSync)}. Elke nacht automatisch.`
          : "Nog niet bijgewerkt. Elke nacht automatisch, of met “Nu bijwerken”."}
      </p>
      {syncErrors.length > 0 && (
        <p className="mt-2 text-sm text-red-700">
          Niet alles lukte:{" "}
          {syncErrors
            .map(([k, v]) => `${k}: ${(JSON.parse(v) as { error: string }).error}`)
            .join(" · ")}
        </p>
      )}
      {syncNow.error && (
        <p className="mt-2 text-sm text-red-700">{String(syncNow.error.message)}</p>
      )}

      {data && !data.ok && (
        <p className="mt-4 text-sm text-red-700">
          Nog niet beschikbaar: laat db/pms/086_meta_ads.sql uitvoeren in AI Studio. ({data.error})
        </p>
      )}
      {q.isLoading && <p className="mt-6 text-sm text-muted-foreground">Laden…</p>}

      {data?.ok && (
        <>
          <section className="mt-8 border border-line bg-white">
            <h2 className="border-b border-line px-4 py-3 font-medium">Campagnes</h2>
            {campaigns.length === 0 ? (
              <p className="px-4 py-6 text-sm text-muted-foreground">
                Nog geen campagnes. Ze verschijnen na het eerste bijwerken met een Meta-token.
              </p>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full min-w-[880px] text-sm">
                  <thead className="text-left text-xs text-muted-foreground">
                    <tr>
                      <th className="px-4 py-2">Campagne</th>
                      <th className="px-2 py-2 text-right">Budget/dag</th>
                      <th className="px-2 py-2 text-right">Uitgaven</th>
                      <th className="px-2 py-2 text-right" title="Leads in de PMS (volgens Meta)">
                        Leads
                      </th>
                      <th className="px-2 py-2 text-right">Bezichtigingen</th>
                      <th className="px-2 py-2 text-right">Verkopen</th>
                      <th className="px-2 py-2 text-right">Kost/lead</th>
                      <th className="px-4 py-2 text-right">Kost/verkoop</th>
                    </tr>
                  </thead>
                  <tbody>
                    {campaigns.map((c) => (
                      <Fragment key={c.id}>
                        <tr
                          className="cursor-pointer border-t border-line hover:bg-paper"
                          onClick={() => setOpen(open === c.id ? null : c.id)}
                        >
                          <td className="px-4 py-2">
                            <div className="flex items-start gap-2">
                              {open === c.id ? (
                                <ChevronDown className="mt-0.5 size-4 shrink-0" />
                              ) : (
                                <ChevronRight className="mt-0.5 size-4 shrink-0" />
                              )}
                              <div className="min-w-0">
                                <div className="font-medium">{c.name}</div>
                                <div className="mt-0.5 flex flex-wrap gap-2 text-xs text-muted-foreground">
                                  <span>{c.status ? (STATUS[c.status] ?? c.status) : "—"}</span>
                                  <CampaignBadge c={c} />
                                </div>
                              </div>
                            </div>
                          </td>
                          <td className="num px-2 py-2 text-right">{eur(c.dailyBudget)}</td>
                          <td className="num px-2 py-2 text-right">{eur(c.spend, 2)}</td>
                          <td className="num px-2 py-2 text-right">
                            {num(c.leads)}{" "}
                            <span className="text-muted-foreground">({num(c.metaLeads)})</span>
                          </td>
                          <td className="num px-2 py-2 text-right">{num(c.viewings)}</td>
                          <td className="num px-2 py-2 text-right">{num(c.sales)}</td>
                          <td className="num px-2 py-2 text-right">{eur(c.costPerLead, 2)}</td>
                          <td className="num px-4 py-2 text-right">{eur(c.costPerSale)}</td>
                        </tr>
                        {open === c.id && (
                          <tr className="border-t border-line bg-paper/60">
                            <td colSpan={8} className="px-4 py-3">
                              <CampaignLeads campaign={c} days={days} canEdit={auth.isEditor} />
                            </td>
                          </tr>
                        )}
                      </Fragment>
                    ))}
                  </tbody>
                  <tfoot className="border-t-2 border-line font-medium">
                    <tr>
                      <td className="px-4 py-2">Totaal ({days} dagen)</td>
                      <td />
                      <td className="num px-2 py-2 text-right">{eur(total.spend, 2)}</td>
                      <td className="num px-2 py-2 text-right">
                        {num(total.leads)}{" "}
                        <span className="font-normal text-muted-foreground">
                          ({num(total.metaLeads)})
                        </span>
                      </td>
                      <td className="num px-2 py-2 text-right">{num(total.viewings)}</td>
                      <td className="num px-2 py-2 text-right">{num(total.sales)}</td>
                      <td className="num px-2 py-2 text-right">
                        {eur(
                          total.leads || total.metaLeads
                            ? total.spend / (total.leads || total.metaLeads)
                            : null,
                          2,
                        )}
                      </td>
                      <td className="num px-4 py-2 text-right">
                        {eur(total.sales ? total.spend / total.sales : null)}
                      </td>
                    </tr>
                  </tfoot>
                </table>
              </div>
            )}
            <p className="border-t border-line px-4 py-2 text-xs text-muted-foreground">
              Leads: in de PMS (website en Meta-formulieren), tussen haakjes volgens Meta.
              Bezichtigingen en verkopen komen uit GOAT of zijn met de hand aangeduid; ze tellen
              voor leads die in deze periode binnenkwamen.
            </p>
          </section>

          <section className="mt-8 border border-line bg-white">
            <h2 className="border-b border-line px-4 py-3 font-medium">Concepten uit de PMS</h2>
            <p className="px-4 pt-3 text-sm text-muted-foreground">
              Concepten maak je op de pagina van een woning. Ze staan gepauzeerd bij Meta. Aanzetten
              doet de PMS nooit: na nakijken zegt Bruno “ja” tegen Claude via de Meta Ads-connector.
            </p>
            {drafts.length === 0 ? (
              <p className="px-4 py-4 text-sm text-muted-foreground">Nog geen concepten.</p>
            ) : (
              <ul className="mt-2">
                {drafts.map((d) => (
                  <li
                    key={d.id}
                    className="flex flex-wrap items-start gap-x-4 gap-y-1 border-t border-line px-4 py-3 text-sm"
                  >
                    <div className="min-w-0 flex-1">
                      <div className="font-medium">{d.name}</div>
                      <div className="mt-0.5 text-xs text-muted-foreground">
                        {DRAFT_STATUS[d.status] ?? d.status} · {eur(d.daily_budget_cents / 100)}/dag
                        · {DESTINATION_LABELS[d.destination as Destination] ?? d.destination} ·{" "}
                        {formatDate(d.created_at)}
                        {d.property_id && (
                          <>
                            {" · "}
                            <Link
                              to="/pms-admin/panden/$propertyId"
                              params={{ propertyId: String(d.property_id) }}
                              className="underline underline-offset-2"
                            >
                              {d.properties?.reference ?? `pand ${d.property_id}`}
                            </Link>
                          </>
                        )}
                      </div>
                      {d.error && <p className="mt-1 text-xs text-red-700">{d.error}</p>}
                    </div>
                    {auth.isEditor && d.meta_campaign_id && d.status === "created" && (
                      <Button
                        variant="outline"
                        size="sm"
                        disabled={pauseDraft.isPending}
                        onClick={() => pauseDraft.mutate(d.id)}
                        title="Zet de campagne (opnieuw) op pauze"
                      >
                        <Pause className="size-4" /> Pauzeren
                      </Button>
                    )}
                  </li>
                ))}
              </ul>
            )}
            {pauseDraft.data && !pauseDraft.data.ok && (
              <p className="px-4 pb-3 text-sm text-red-700">{pauseDraft.data.error}</p>
            )}
          </section>

          <section className="mt-8 border border-line bg-white">
            <h2 className="border-b border-line px-4 py-3 font-medium">Per woning</h2>
            {homes.length === 0 ? (
              <p className="px-4 py-6 text-sm text-muted-foreground">
                Nog geen woningen met een campagne of met leads in deze periode.
              </p>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full min-w-[720px] text-sm">
                  <thead className="text-left text-xs text-muted-foreground">
                    <tr>
                      <th className="px-4 py-2">Woning</th>
                      <th className="px-2 py-2 text-right">Campagnes</th>
                      <th className="px-2 py-2 text-right">Uitgaven</th>
                      <th className="px-2 py-2 text-right">Leads</th>
                      <th className="px-2 py-2 text-right">Bezichtigingen</th>
                      <th className="px-2 py-2 text-right">Verkopen</th>
                      <th className="px-2 py-2 text-right">Kost/lead</th>
                      <th className="px-4 py-2 text-right">Kost/verkoop</th>
                    </tr>
                  </thead>
                  <tbody>
                    {homes.map((h) => (
                      <tr key={h.id} className="border-t border-line">
                        <td className="px-4 py-2">
                          <Link
                            to="/pms-admin/panden/$propertyId"
                            params={{ propertyId: String(h.id) }}
                            className="underline underline-offset-2"
                          >
                            {h.reference}
                          </Link>
                        </td>
                        <td className="num px-2 py-2 text-right">{h.campaigns}</td>
                        <td className="num px-2 py-2 text-right">{eur(h.spend, 2)}</td>
                        <td className="num px-2 py-2 text-right">{num(h.leads)}</td>
                        <td className="num px-2 py-2 text-right">{num(h.viewings)}</td>
                        <td className="num px-2 py-2 text-right">{num(h.sales)}</td>
                        <td className="num px-2 py-2 text-right">{eur(h.costPerLead, 2)}</td>
                        <td className="num px-4 py-2 text-right">{eur(h.costPerSale)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
            <p className="border-t border-line px-4 py-2 text-xs text-muted-foreground">
              Uitgaven: de PMS-campagnes van de woning. Leads: elke lead over deze woning, uit
              advertenties en ook andere bronnen.
            </p>
          </section>
        </>
      )}
    </div>
  );
}

function CampaignBadge({ c }: { c: Campaign }) {
  if (c.protected) return <span className="text-red-700">Beschermd — nooit aanpassen</span>;
  if (c.managed) return <span className="text-gold-ink">PMS-campagne</span>;
  return <span>Alleen lezen</span>;
}

function CampaignLeads({
  campaign,
  days,
  canEdit,
}: {
  campaign: Campaign;
  days: number;
  canEdit: boolean;
}) {
  const qc = useQueryClient();
  const fetchLeads = useServerFn(getCampaignLeads);
  const save = useServerFn(setLeadMilestone);
  const key = ["pms", "meta", "leads", campaign.id, days];
  const q = useQuery({
    queryKey: key,
    queryFn: () =>
      fetchLeads({ data: { campaignId: campaign.id, campaignName: campaign.name, days } }),
  });
  const mark = useMutation({
    mutationFn: (v: {
      leadId: number;
      viewing: boolean;
      sold: boolean;
      saleValue?: number | null;
    }) => save({ data: v }),
    onSuccess: () => qc.invalidateQueries({ queryKey: ["pms", "meta"] }),
  });

  if (q.isLoading) return <p className="text-sm text-muted-foreground">Leads laden…</p>;
  if (q.error) return <p className="text-sm text-red-700">{String(q.error.message)}</p>;
  const leads = q.data ?? [];
  if (!leads.length)
    return (
      <p className="text-sm text-muted-foreground">
        Geen leads in de PMS voor deze campagne in deze periode.
      </p>
    );
  return (
    <table className="w-full text-sm">
      <thead className="text-left text-xs text-muted-foreground">
        <tr>
          <th className="py-1 pr-2">Datum</th>
          <th className="py-1 pr-2">Naam</th>
          <th className="py-1 pr-2">Bron</th>
          <th className="py-1 pr-2">GOAT-fase</th>
          <th className="py-1 pr-2">Bezichtiging</th>
          <th className="py-1">Verkocht</th>
        </tr>
      </thead>
      <tbody>
        {leads.map((l: CampaignLead) => (
          <tr key={l.id} className="border-t border-line">
            <td className="py-1.5 pr-2 text-muted-foreground">{formatDate(l.created_at)}</td>
            <td className="py-1.5 pr-2">{l.name}</td>
            <td className="py-1.5 pr-2 text-muted-foreground">
              {l.lead_source === "meta_form" ? "Meta-formulier" : "Website"}
              {l.consent_at ? "" : " · geen toestemming"}
            </td>
            <td className="py-1.5 pr-2 text-muted-foreground">{l.goat_stage ?? "—"}</td>
            <td className="py-1.5 pr-2">
              <label className="inline-flex min-h-8 items-center gap-2">
                <input
                  type="checkbox"
                  checked={Boolean(l.viewing_at)}
                  disabled={!canEdit || mark.isPending}
                  onChange={(e) =>
                    mark.mutate({
                      leadId: l.id,
                      viewing: e.target.checked,
                      sold: Boolean(l.sold_at) && e.target.checked,
                      saleValue: l.sale_value,
                    })
                  }
                />
                {l.viewing_at ? formatDate(l.viewing_at).split(" ")[0] : ""}
              </label>
            </td>
            <td className="py-1.5">
              <label className="inline-flex min-h-8 items-center gap-2">
                <input
                  type="checkbox"
                  checked={Boolean(l.sold_at)}
                  disabled={!canEdit || mark.isPending}
                  onChange={(e) => {
                    let value: number | null = l.sale_value;
                    if (e.target.checked) {
                      const typed = window.prompt("Verkoopprijs in euro (mag leeg blijven):", "");
                      const n = Number((typed ?? "").replace(/[^\d]/g, ""));
                      value = n > 0 ? n : null;
                    }
                    mark.mutate({
                      leadId: l.id,
                      viewing: true,
                      sold: e.target.checked,
                      saleValue: value,
                    });
                  }}
                />
                {l.sold_at ? eur(l.sale_value) : ""}
              </label>
            </td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}
