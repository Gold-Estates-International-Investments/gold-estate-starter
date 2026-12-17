import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { ExternalLink, RefreshCw } from "lucide-react";
import { Fragment, useMemo, useState } from "react";
import { PageTabs } from "@/components/pms/ux";
import { z } from "zod";
import { Button } from "@/components/ui/button";
import { CLOUDFLARE_ACCOUNT_ID } from "@/lib/cloudflare";
import { usePmsAuth } from "@/lib/pms/auth";
import { db, formatDate } from "@/lib/pms/db";
import { SchemaHint } from "@/lib/pms/schema-hint";
import { checkLeadsNow, getTurnstileStats, resendLeads } from "@/lib/pms/security.functions";

const PERIODS = [
  { days: 1, label: "24 uur" },
  { days: 7, label: "7 dagen" },
  { days: 30, label: "30 dagen" },
] as const;

export const Route = createFileRoute("/pms-admin/aanvragen")({
  validateSearch: z.object({
    days: z
      .union([z.literal(1), z.literal(7), z.literal(30)])
      .optional()
      .catch(undefined),
  }),
  component: RequestsPage,
});

interface Lead {
  id: number;
  /** Departure airport (db/pms/054): chosen by the visitor or shown automatically. */
  airport?: string | null;
  airport_chosen?: boolean | null;
  created_at: string;
  form: string;
  name: string;
  email: string;
  phone: string | null;
  interest: string | null;
  message: string | null;
  language: string | null;
  verified: boolean | null;
  crm_status: "pending" | "sent" | "failed" | "found";
  crm_error: string | null;
  attempts: number;
  goat_status?: "found" | "missing" | "error" | null;
  goat_note?: string | null;
  /** Stage and status in GOAT (db/pms/086), from the GOAT check or the nightly sync. */
  goat_stage?: string | null;
  goat_lead_status?: string | null;
  /** Tags (db/pms/045); "limiet-bereikt" = over the abuse limit, stored for review. */
  tags?: string[] | null;
  /** Where the visitor came from (db/pms/045): landing path and campaign link. */
  page?: string | null;
  utm_source?: string | null;
  utm_medium?: string | null;
  utm_campaign?: string | null;
  handled_at?: string | null;
  is_test?: boolean;
  /** The consent the visitor agreed to (db/pms/078). */
  consent_version?: string | null;
  consent_locale?: string | null;
  consent_text?: string | null;
  consent_at?: string | null;
}

interface Block {
  created_at: string;
  form: string;
  layer: Layer;
}

type Layer = "honeypot" | "too_fast" | "links" | "rate";

const FORMS: Record<string, string> = {
  contact: "Contact",
  viewing: "Bezichtiging",
  favorites: "Favorieten",
};

const LAYERS: Record<Layer, { label: string; text: string }> = {
  honeypot: {
    label: "Verborgen veld",
    text: "Een onzichtbaar veld dat alleen bots invullen.",
  },
  too_fast: {
    label: "Te snel verstuurd",
    text: "Binnen 2,5 seconden na openen verstuurd: geen mens.",
  },
  links: {
    label: "Linkspam",
    text: "Meer dan twee links in het bericht.",
  },
  rate: {
    label: "Te vaak",
    text: "Dezelfde bezoeker stuurde te veel formulieren kort na elkaar.",
  },
};

const INTEREST: Record<string, string> = { es: "Spanje", ae: "Dubai", both: "Beide" };

/** Cloudflare's event types, in the words of the Turnstile dashboard. */
const TURNSTILE_EVENTS: Record<string, string> = {
  challenge_issued: "Controles getoond",
  challenge_solved: "Geslaagd (mens)",
  challenge_failed: "Mislukt",
  challenge_timeout: "Verlopen",
  challenge_error: "Fout",
  pre_clearance_issued: "Vooraf vrijgegeven",
};

const CRM: Record<Lead["crm_status"], { label: string; cls: string }> = {
  sent: { label: "In CRM", cls: "bg-emerald-50 text-emerald-800" },
  pending: { label: "Wacht", cls: "bg-amber-50 text-amber-800" },
  failed: { label: "Niet gevonden", cls: "bg-red-50 text-red-800" },
  found: { label: "In CRM (gevonden)", cls: "bg-emerald-50 text-emerald-800" },
};
const GOAT: Record<string, { label: string; cls: string }> = {
  found: { label: "In GOAT", cls: "bg-emerald-50 text-emerald-800" },
  missing: { label: "Niet in GOAT", cls: "bg-red-50 text-red-800" },
  error: { label: "GOAT: fout", cls: "bg-amber-50 text-amber-800" },
};
/** Over the abuse limit: stored for review, not sent to HighLevel or XMS Messenger. */
const SOURCE: Record<string, string> = {
  google: "Google",
  bing: "Bing",
  ai: "AI-assistent",
  facebook: "Facebook",
  instagram: "Instagram",
  linkedin: "LinkedIn",
  email: "E-mail",
  direct: "Direct",
  other: "Andere site",
};
const ORGANIC = new Set(["google", "bing", "ai"]);

/** Where a lead came from: the visitor's source tag, the campaign and the landing page. */
function leadSource(l: Lead): { label: string; organic: boolean; detail: string } {
  const tag = (l.tags ?? []).find((t) => t.startsWith("source-"))?.slice(7) ?? "";
  const campaign = l.utm_campaign || l.utm_source;
  const label = campaign ? "Campagne" : (SOURCE[tag] ?? "Onbekend");
  const detail = [
    campaign && [l.utm_source, l.utm_medium, l.utm_campaign].filter(Boolean).join(" / "),
    l.page,
  ]
    .filter(Boolean)
    .join(" · ");
  return { label, organic: !campaign && ORGANIC.has(tag), detail };
}

const limited = (l: Lead) => (l.tags ?? []).includes("limiet-bereikt");

/** Really missed: not in HighLevel (sent or found) and not handled by hand. */
const missed = (l: Lead) => l.crm_status !== "sent" && l.crm_status !== "found" && !l.handled_at;

const nf = (n: number | undefined) => (n == null ? "…" : n.toLocaleString("nl-BE"));

function dayKey(iso: string) {
  return iso.slice(0, 10);
}

function RequestsPage() {
  const search = Route.useSearch();
  const navigate = useNavigate({ from: "/pms-admin/aanvragen" });
  const days = search.days ?? 7;
  const since = useMemo(
    () => new Date(Date.now() - days * 864e5).toISOString(),
    // Recomputed when the period changes; a minute of drift does not matter.
    [days],
  );
  const qc = useQueryClient();
  const [tab, setTab] = useState<"leads" | "tech">("leads");
  const [open, setOpen] = useState<number | null>(null);

  const leads = useQuery({
    queryKey: ["pms", "leads", days],
    queryFn: async () => {
      const cols =
        "id, created_at, form, name, email, phone, interest, message, language, verified, crm_status, crm_error, attempts";
      const load = (extra: string) =>
        db
          .from("leads")
          .select(cols + extra)
          .gte("created_at", since)
          .order("created_at", { ascending: false })
          .limit(500);
      let { data, error } = await load(
        ", airport, airport_chosen, goat_status, goat_note, handled_at, consent_version, consent_locale, consent_text, consent_at, is_test, tags, goat_stage, goat_lead_status, page, utm_source, utm_medium, utm_campaign",
      );
      // Without the source columns, if an older database lacks them.
      if (error && /page|utm_/.test(error.message))
        ({ data, error } = await load(
          ", airport, airport_chosen, goat_status, goat_note, handled_at, consent_version, consent_locale, consent_text, consent_at, is_test, tags, goat_stage, goat_lead_status",
        ));
      // Before db/pms/086 (GOAT stage and status).
      if (error && /goat_stage|goat_lead_status/.test(error.message))
        ({ data, error } = await load(
          ", airport, airport_chosen, goat_status, goat_note, handled_at, consent_version, consent_locale, consent_text, consent_at, is_test, tags",
        ));
      // Before db/pms/082 (test requests).
      if (error && /is_test/.test(error.message))
        ({ data, error } = await load(
          ", airport, airport_chosen, goat_status, goat_note, handled_at, consent_version, consent_locale, consent_text, consent_at",
        ));
      // Before db/pms/078 (consent), 065 (checks) and 054 (airport columns).
      if (error && /consent/.test(error.message))
        ({ data, error } = await load(
          ", airport, airport_chosen, goat_status, goat_note, handled_at",
        ));
      if (error && /goat|handled/.test(error.message))
        ({ data, error } = await load(", airport, airport_chosen"));
      if (error && /airport/.test(error.message)) ({ data, error } = await load(""));
      if (error) throw error;
      return (data ?? []) as unknown as Lead[];
    },
  });

  const blocks = useQuery({
    queryKey: ["pms", "form-blocks", days],
    queryFn: async () => {
      const { data, error } = await db
        .from("form_blocks")
        .select("created_at, form, layer")
        .gte("created_at", since)
        .order("created_at", { ascending: false })
        .limit(10000);
      if (error) throw error;
      return (data ?? []) as Block[];
    },
  });

  const fetchTurnstile = useServerFn(getTurnstileStats);
  // Addresses that gave "not found" on the live site (db/pms/030): missing redirects.
  const notFound = useQuery({
    queryKey: ["pms", "not-found", days],
    queryFn: async () => {
      const { data, error } = await db
        .from("not_found_log")
        .select("path, hits, referrer, last_seen")
        .gte("last_seen", since)
        .order("hits", { ascending: false })
        .limit(50);
      if (error) throw error;
      return (data ?? []) as Array<{
        path: string;
        hits: number;
        referrer: string | null;
        last_seen: string;
      }>;
    },
  });

  const turnstile = useQuery({
    queryKey: ["pms", "turnstile", days],
    queryFn: () => fetchTurnstile({ data: { days } }),
    staleTime: 5 * 60_000,
  });

  const resend = useServerFn(resendLeads);
  const retry = useMutation({
    mutationFn: () => resend(),
    onSettled: () => qc.invalidateQueries({ queryKey: ["pms", "leads"] }),
  });

  const [showTests, setShowTests] = useState(false);
  const all = useMemo(() => leads.data ?? [], [leads.data]);
  const tests = all.filter((l) => l.is_test).length;
  // Test requests (db/pms/082) are hidden and left out of the counts unless asked for.
  const list = useMemo(() => (showTests ? all : all.filter((l) => !l.is_test)), [all, showTests]);
  const blocked = useMemo(() => blocks.data ?? [], [blocks.data]);
  const verified = list.filter((l) => l.verified === true).length;
  const unverified = list.filter((l) => l.verified !== true).length;
  const notInCrm = list.filter(missed).length;
  const [onlyMissed, setOnlyMissed] = useState(false);
  const shown = onlyMissed ? list.filter(missed) : list;
  const auth = usePmsAuth();
  const checkNow = useServerFn(checkLeadsNow);
  const check = useMutation({
    mutationFn: () => checkNow(),
    onSettled: () => qc.invalidateQueries({ queryKey: ["pms", "leads"] }),
  });
  const markTest = useMutation({
    mutationFn: async ({ id, test }: { id: number; test: boolean }) => {
      const r = await db.from("leads").update({ is_test: test }).eq("id", id);
      if (r.error) throw r.error;
    },
    onSettled: () => qc.invalidateQueries({ queryKey: ["pms", "leads"] }),
  });
  const handle = useMutation({
    mutationFn: async (id: number) => {
      const r = await db
        .from("leads")
        .update({ handled_at: new Date().toISOString(), handled_by: auth.session?.user.id ?? null })
        .eq("id", id);
      if (r.error) throw r.error;
    },
    onSettled: () => qc.invalidateQueries({ queryKey: ["pms", "leads"] }),
  });
  const [copied, setCopied] = useState<number | null>(null);
  const copy = async (id: number, text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopied(id);
      setTimeout(() => setCopied(null), 1500);
    } catch {
      window.prompt("Kopieer met Ctrl+C / Cmd+C:", text);
    }
  };

  const perLayer = (Object.keys(LAYERS) as Layer[]).map((layer) => ({
    layer,
    count: blocked.filter((b) => b.layer === layer).length,
  }));
  const maxLayer = Math.max(1, ...perLayer.map((l) => l.count));

  // Per day: accepted requests and stopped attempts.
  const chart = useMemo(() => {
    const out: Array<{ day: string; leads: number; blocks: number }> = [];
    const n = days === 1 ? 1 : days;
    for (let i = n - 1; i >= 0; i--) {
      const day = dayKey(new Date(Date.now() - i * 864e5).toISOString());
      out.push({ day, leads: 0, blocks: 0 });
    }
    const at = new Map(out.map((d) => [d.day, d]));
    for (const l of list) {
      const d = at.get(dayKey(l.created_at));
      if (d) d.leads++;
    }
    for (const b of blocked) {
      const d = at.get(dayKey(b.created_at));
      if (d) d.blocks++;
    }
    return out;
  }, [list, blocked, days]);
  const chartMax = Math.max(1, ...chart.map((d) => d.leads + d.blocks));

  const tiles = [
    { label: "Aanvragen", value: leads.data ? list.length : undefined },
    { label: "Bevestigd door Cloudflare", value: leads.data ? verified : undefined },
    {
      label: "Niet bevestigd",
      value: leads.data ? unverified : undefined,
      hint: "Toch aanvaard (geen frictie), met label in het CRM",
    },
    { label: "Tegengehouden", value: blocks.data ? blocked.length : undefined },
    {
      label: "Nog niet in CRM",
      value: leads.data ? notInCrm : undefined,
      alert: notInCrm > 0,
    },
  ];

  const ts = turnstile.data;
  const tsTypes = ts
    ? Object.entries(ts.totals).sort(
        ([a], [b]) =>
          Object.keys(TURNSTILE_EVENTS).indexOf(a) - Object.keys(TURNSTILE_EVENTS).indexOf(b),
      )
    : [];

  return (
    <div className="wrap py-8 md:py-12">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="label text-gold-ink">Website</p>
          <h1 className="mt-2 text-4xl font-light tracking-[-0.03em] md:text-5xl">
            Aanvragen &amp; beveiliging
          </h1>
          <p className="mt-2 max-w-2xl text-sm text-muted-foreground">
            Elke aanvraag van de website (contact, bezichtiging, favorieten) en wat de beveiliging
            tegenhield. Aanvragen worden eerst hier bewaard en dan naar HighLevel gestuurd; lukt dat
            niet, dan probeert het systeem het elke nacht opnieuw.
          </p>
        </div>
        <div className="flex border border-line bg-white" role="group" aria-label="Periode">
          {PERIODS.map((p) => (
            <button
              key={p.days}
              type="button"
              aria-pressed={days === p.days}
              onClick={() => void navigate({ search: { days: p.days } })}
              className={`px-4 py-2 text-sm ${days === p.days ? "bg-ink text-white" : "hover:bg-paper"}`}
            >
              {p.label}
            </button>
          ))}
        </div>
      </div>

      {(leads.error || blocks.error) && <SchemaHint error={leads.error ?? blocks.error} />}

      <div className="mt-6 grid grid-cols-2 gap-px border border-line bg-line md:grid-cols-5">
        {tiles.map((t) => (
          <div key={t.label} className="bg-white px-4 py-4">
            <div className="label text-muted-foreground">{t.label}</div>
            <div className={`num mt-1 text-3xl font-light ${t.alert ? "text-red-700" : ""}`}>
              {nf(t.value)}
            </div>
            {t.hint && <div className="mt-1 text-xs text-muted-foreground">{t.hint}</div>}
          </div>
        ))}
      </div>

      <PageTabs
        label="Onderdelen"
        value={tab}
        onChange={setTab}
        tabs={[
          { key: "leads", label: "Aanvragen", count: list.length },
          { key: "tech", label: "Techniek & beveiliging", count: blocked.length },
        ]}
      />

      {tab === "leads" ? (
        <div className="ap-tab-panel">
          <section className="mt-8" aria-labelledby="requests">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <h2 id="requests" className="label text-muted-foreground">
                Aanvragen
              </h2>
              <div className="flex flex-wrap items-center gap-3">
                <label className="flex items-center gap-2 text-xs">
                  <input
                    type="checkbox"
                    className="pms-check"
                    checked={onlyMissed}
                    onChange={(e) => setOnlyMissed(e.target.checked)}
                  />
                  Enkel echt gemist ({notInCrm})
                </label>
                <label className="flex items-center gap-2 text-xs">
                  <input
                    type="checkbox"
                    className="pms-check"
                    checked={showTests}
                    onChange={(e) => setShowTests(e.target.checked)}
                  />
                  Toon testen ({tests})
                </label>
                {check.data && (
                  <span className="text-xs text-muted-foreground" role="status">
                    {check.data.checked} nagekeken: {check.data.foundInHighLevel} gevonden in
                    HighLevel, {check.data.missingInHighLevel} niet · GOAT: {check.data.foundInGoat}{" "}
                    gevonden, {check.data.missingInGoat} niet
                    {check.data.errors.length ? ` · fout: ${check.data.errors[0]}` : ""}
                  </span>
                )}
                <Button
                  size="sm"
                  variant="outline"
                  disabled={check.isPending}
                  onClick={() => check.mutate()}
                >
                  <RefreshCw className={`size-4 ${check.isPending ? "animate-spin" : ""}`} />
                  {check.isPending ? "Bezig met nakijken…" : "Controleer in HighLevel en GOAT"}
                </Button>
              </div>
              {notInCrm > 0 && (
                <div className="flex items-center gap-3">
                  {retry.data && (
                    <span className="text-xs text-muted-foreground" role="status">
                      {retry.data.sent} verstuurd, {retry.data.failed} mislukt
                    </span>
                  )}
                  <Button
                    size="sm"
                    variant="outline"
                    disabled={retry.isPending}
                    onClick={() => retry.mutate()}
                  >
                    <RefreshCw className={`size-4 ${retry.isPending ? "animate-spin" : ""}`} /> Nu
                    opnieuw naar CRM
                  </Button>
                </div>
              )}
            </div>
            {retry.error && (
              <p className="mt-2 text-sm text-red-700">
                {retry.error instanceof Error ? retry.error.message : "Opnieuw versturen mislukt."}
              </p>
            )}
            <div className="mt-3 overflow-x-auto bg-white">
              <table className="w-full min-w-[900px] text-sm">
                <thead className="text-left text-xs text-muted-foreground">
                  <tr className="border-b border-line">
                    <th className="px-3 py-2 font-medium">Datum</th>
                    <th className="px-3 py-2 font-medium">Formulier</th>
                    <th className="px-3 py-2 font-medium">Bron</th>
                    <th className="px-3 py-2 font-medium">Naam</th>
                    <th className="px-3 py-2 font-medium">Contact</th>
                    <th className="px-3 py-2 font-medium">Interesse</th>
                    <th className="px-3 py-2 font-medium">Taal</th>
                    <th className="px-3 py-2 font-medium">Luchthaven</th>
                    <th className="px-3 py-2 font-medium">Cloudflare</th>
                    <th className="px-3 py-2 font-medium">CRM</th>
                    <th className="px-3 py-2 font-medium">GOAT</th>
                    <th className="px-3 py-2" />
                  </tr>
                </thead>
                <tbody>
                  {shown.map((l) => (
                    <Fragment key={l.id}>
                      <tr
                        className="cursor-pointer border-b border-line last:border-0 hover:bg-paper"
                        onClick={() => setOpen(open === l.id ? null : l.id)}
                        aria-expanded={open === l.id}
                      >
                        <td className="whitespace-nowrap px-3 py-2 text-xs text-muted-foreground">
                          {formatDate(l.created_at)}
                        </td>
                        <td className="px-3 py-2">{FORMS[l.form] ?? l.form}</td>
                        <td className="px-3 py-2 text-xs">
                          {(() => {
                            const src = leadSource(l);
                            return (
                              <span title={src.detail || undefined}>
                                <span className="font-medium">{src.label}</span>
                                {src.organic && (
                                  <span className="ml-1 text-muted-foreground">· organisch</span>
                                )}
                                {src.detail && (
                                  <div className="max-w-[14rem] truncate text-muted-foreground">
                                    {src.detail}
                                  </div>
                                )}
                              </span>
                            );
                          })()}
                        </td>
                        <td className="px-3 py-2 font-medium">{l.name}</td>
                        <td className="px-3 py-2">
                          <a
                            href={`mailto:${l.email}`}
                            className="hover:underline"
                            onClick={(e) => e.stopPropagation()}
                          >
                            {l.email}
                          </a>{" "}
                          <button
                            type="button"
                            className="text-xs text-gold-ink hover:text-ink"
                            onClick={(e) => {
                              e.stopPropagation();
                              void copy(l.id, l.email);
                            }}
                            aria-label={`E-mail van ${l.name} kopiëren`}
                          >
                            {copied === l.id ? "gekopieerd" : "kopieer"}
                          </button>
                          {l.phone && (
                            <div className="text-xs text-muted-foreground">{l.phone}</div>
                          )}
                        </td>
                        <td className="px-3 py-2">{INTEREST[l.interest ?? ""] ?? "—"}</td>
                        <td className="px-3 py-2 uppercase">{l.language ?? "—"}</td>
                        <td className="px-3 py-2 text-xs">
                          {l.airport ? (
                            <span title={l.airport_chosen ? "Zelf gekozen" : "Automatisch getoond"}>
                              {l.airport}
                              <span className="ml-1 text-muted-foreground">
                                {l.airport_chosen ? "· gekozen" : "· auto"}
                              </span>
                            </span>
                          ) : (
                            "—"
                          )}
                        </td>
                        <td className="px-3 py-2 text-xs">
                          {l.verified === true
                            ? "Bevestigd"
                            : l.verified === false
                              ? "Niet bevestigd"
                              : "Niet gecontroleerd"}
                        </td>
                        <td className="px-3 py-2">
                          {limited(l) && l.crm_status === "pending" ? (
                            <span
                              className="inline-block bg-amber-50 px-2 py-0.5 text-xs text-amber-800"
                              title="Meer aanvragen van dezelfde bezoeker dan de limiet: bewaard, niet naar HighLevel of XMS gestuurd. Nakijken en zelf opvolgen."
                            >
                              Limiet bereikt
                            </span>
                          ) : (
                            <span
                              className={`inline-block px-2 py-0.5 text-xs ${CRM[l.crm_status].cls}`}
                              title={l.crm_error ?? undefined}
                            >
                              {CRM[l.crm_status].label}
                            </span>
                          )}
                          {l.handled_at && (
                            <div className="mt-1 text-xs text-muted-foreground">afgehandeld</div>
                          )}
                        </td>
                        <td className="px-3 py-2">
                          {l.goat_status ? (
                            <>
                              <span
                                className={`inline-block px-2 py-0.5 text-xs ${GOAT[l.goat_status]!.cls}`}
                                title={l.goat_note ?? undefined}
                              >
                                {GOAT[l.goat_status]!.label}
                              </span>
                              {l.goat_status === "found" &&
                                (l.goat_stage || l.goat_lead_status) && (
                                  <div className="mt-1 text-xs text-muted-foreground">
                                    {[l.goat_lead_status, l.goat_stage].filter(Boolean).join(" · ")}
                                  </div>
                                )}
                              {l.goat_status === "found" && l.goat_note?.includes("verkoper: ") && (
                                <div className="text-xs text-muted-foreground">
                                  {l.goat_note.split("verkoper: ")[1]}
                                </div>
                              )}
                            </>
                          ) : (
                            <span className="text-xs text-muted-foreground">—</span>
                          )}
                        </td>
                        <td className="whitespace-nowrap px-3 py-2 text-right">
                          {auth.isEditor && (
                            <button
                              type="button"
                              className="mr-2 border border-line px-2 py-1 text-xs hover:bg-white disabled:opacity-50"
                              disabled={markTest.isPending}
                              onClick={(e) => {
                                e.stopPropagation();
                                markTest.mutate({ id: l.id, test: !l.is_test });
                              }}
                              title={
                                l.is_test
                                  ? "Toch een echte aanvraag"
                                  : "Een test: uit de lijst en uit de cijfers"
                              }
                            >
                              {l.is_test ? "Geen test" : "Test"}
                            </button>
                          )}
                          {missed(l) && auth.isEditor && (
                            <button
                              type="button"
                              className="border border-line px-2 py-1 text-xs hover:bg-white disabled:opacity-50"
                              disabled={handle.isPending}
                              onClick={(e) => {
                                e.stopPropagation();
                                handle.mutate(l.id);
                              }}
                              title="In HighLevel gevonden of anders opgevolgd: uit de lijst van gemiste aanvragen"
                            >
                              Gevonden, afhandelen
                            </button>
                          )}
                        </td>
                      </tr>
                      {open === l.id && (
                        <tr className="border-b border-line bg-paper/60">
                          <td colSpan={12} className="px-3 py-3">
                            <p className="max-w-3xl whitespace-pre-line text-sm">
                              {l.message || "Geen bericht."}
                            </p>
                            {l.consent_text && (
                              <p className="mt-2 max-w-3xl text-xs text-muted-foreground">
                                <strong>Toestemming</strong> (versie {l.consent_version},{" "}
                                {l.consent_locale},{" "}
                                {l.consent_at ? new Date(l.consent_at).toLocaleString("nl-BE") : ""}
                                ): “{l.consent_text}”
                              </p>
                            )}
                            {l.goat_note && (
                              <p className="mt-2 text-xs text-muted-foreground">
                                GOAT: {l.goat_note}
                              </p>
                            )}
                            {missed(l) && l.crm_error && (
                              <p className="mt-2 text-xs text-red-700">
                                CRM-fout na {l.attempts} poging(en): {l.crm_error}
                              </p>
                            )}
                          </td>
                        </tr>
                      )}
                    </Fragment>
                  ))}
                  {leads.data && list.length === 0 && (
                    <tr>
                      <td colSpan={12} className="px-4 py-8 text-center text-muted-foreground">
                        Geen aanvragen in deze periode.
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </section>
        </div>
      ) : (
        <div className="ap-tab-panel">
          <div className="mt-8 grid gap-8 lg:grid-cols-2">
            <section aria-labelledby="per-day">
              <h2 id="per-day" className="label text-muted-foreground">
                Per dag
              </h2>
              <div className="mt-3 border border-line bg-white p-4">
                <div
                  className="flex h-36 items-end gap-[3px]"
                  role="img"
                  aria-label="Aanvragen en tegengehouden pogingen per dag"
                >
                  {chart.map((d) => (
                    <div
                      key={d.day}
                      className="flex h-full flex-1 flex-col justify-end"
                      title={`${new Date(d.day).toLocaleDateString("nl-BE", { day: "numeric", month: "short" })}: ${d.leads} aanvragen, ${d.blocks} tegengehouden`}
                    >
                      <div
                        className="bg-muted-foreground/30"
                        style={{ height: `${(d.blocks / chartMax) * 100}%` }}
                      />
                      <div
                        className="bg-gold"
                        style={{
                          height: `${(d.leads / chartMax) * 100}%`,
                          marginTop: d.blocks && d.leads ? 2 : 0,
                        }}
                      />
                    </div>
                  ))}
                </div>
                <div className="mt-3 flex gap-5 text-xs text-muted-foreground">
                  <span className="flex items-center gap-1.5">
                    <span className="inline-block size-2.5 bg-gold" /> Aanvragen
                  </span>
                  <span className="flex items-center gap-1.5">
                    <span className="inline-block size-2.5 bg-muted-foreground/30" /> Tegengehouden
                  </span>
                </div>
              </div>
            </section>

            <section aria-labelledby="layers">
              <h2 id="layers" className="label text-muted-foreground">
                Tegengehouden per beveiligingslaag
              </h2>
              <ul className="mt-3 divide-y divide-line border border-line bg-white">
                {perLayer.map(({ layer, count }) => (
                  <li key={layer} className="grid grid-cols-[1fr_auto] gap-x-4 px-4 py-3">
                    <div>
                      <div className="text-sm font-medium">{LAYERS[layer].label}</div>
                      <div className="text-xs text-muted-foreground">{LAYERS[layer].text}</div>
                    </div>
                    <div className="num self-center text-right text-xl font-light">
                      {blocks.data ? count.toLocaleString("nl-BE") : "…"}
                    </div>
                    <div className="col-span-2 mt-2 h-1 bg-paper">
                      <div
                        className="h-full bg-ink"
                        style={{ width: `${(count / maxLayer) * 100}%` }}
                      />
                    </div>
                  </li>
                ))}
              </ul>
              <p className="mt-2 text-xs text-muted-foreground">
                Bots krijgen geen foutmelding (ze zien “bedankt”), zodat ze zich niet aanpassen.
              </p>
            </section>
          </div>

          <section className="mt-8" aria-labelledby="turnstile">
            <div className="flex flex-wrap items-baseline justify-between gap-3">
              <h2 id="turnstile" className="label text-muted-foreground">
                Cloudflare Turnstile
              </h2>
              <a
                href={`https://dash.cloudflare.com/${CLOUDFLARE_ACCOUNT_ID}/turnstile`}
                target="_blank"
                rel="noreferrer"
                className="flex items-center gap-1 text-xs text-muted-foreground hover:text-ink"
              >
                Open in Cloudflare <ExternalLink className="size-3" />
              </a>
            </div>
            <div className="mt-3 border border-line bg-white">
              {turnstile.isLoading ? (
                <p className="px-4 py-4 text-sm text-muted-foreground">
                  Cijfers ophalen bij Cloudflare…
                </p>
              ) : turnstile.error || (ts && !ts.ok) ? (
                <p className="px-4 py-4 text-sm text-muted-foreground">
                  Geen cijfers van Cloudflare:{" "}
                  {ts?.error ??
                    (turnstile.error instanceof Error ? turnstile.error.message : "onbekende fout")}
                </p>
              ) : tsTypes.length === 0 ? (
                <p className="px-4 py-4 text-sm text-muted-foreground">
                  Nog geen controles in deze periode.
                </p>
              ) : (
                <dl className="grid grid-cols-2 gap-px bg-line md:grid-cols-4">
                  {tsTypes.map(([type, count]) => (
                    <div key={type} className="bg-white px-4 py-3">
                      <dt className="text-xs text-muted-foreground">
                        {TURNSTILE_EVENTS[type] ?? type.replace(/_/g, " ")}
                      </dt>
                      <dd className="num mt-1 text-2xl font-light">
                        {count.toLocaleString("nl-BE")}
                      </dd>
                    </div>
                  ))}
                </dl>
              )}
            </div>
          </section>

          <section className="mt-8" aria-labelledby="not-found">
            <h2 id="not-found" className="label text-muted-foreground">
              Niet gevonden op de website (404)
            </h2>
            <p className="mt-1 max-w-3xl text-xs text-muted-foreground">
              Adressen waar bezoekers op een foutpagina kwamen, meestal oude links. Een adres dat
              vaak voorkomt, krijgt best een doorverwijzing. Alleen op gold-estates.com bijgehouden.
            </p>
            <div className="mt-3 overflow-x-auto bg-white">
              {notFound.error ? (
                <p className="px-4 py-4 text-sm text-muted-foreground">
                  Nog niet beschikbaar (voer db/pms/030_not_found_log.sql uit).
                </p>
              ) : (
                <table className="w-full min-w-[640px] text-sm">
                  <thead className="text-left text-xs text-muted-foreground">
                    <tr className="border-b border-line">
                      <th className="px-3 py-2 font-medium">Adres</th>
                      <th className="px-3 py-2 font-medium">Keer</th>
                      <th className="px-3 py-2 font-medium">Kwam van</th>
                      <th className="px-3 py-2 font-medium">Laatst</th>
                    </tr>
                  </thead>
                  <tbody>
                    {(notFound.data ?? []).map((r) => (
                      <tr key={r.path} className="border-b border-line last:border-0">
                        <td className="max-w-md break-all px-3 py-2 font-mono text-xs">{r.path}</td>
                        <td className="num px-3 py-2">{r.hits.toLocaleString("nl-BE")}</td>
                        <td className="max-w-xs truncate px-3 py-2 text-xs text-muted-foreground">
                          {r.referrer ?? "—"}
                        </td>
                        <td className="whitespace-nowrap px-3 py-2 text-xs text-muted-foreground">
                          {formatDate(r.last_seen)}
                        </td>
                      </tr>
                    ))}
                    {notFound.data && notFound.data.length === 0 && (
                      <tr>
                        <td colSpan={4} className="px-4 py-6 text-center text-muted-foreground">
                          Geen foutpagina’s in deze periode.
                        </td>
                      </tr>
                    )}
                  </tbody>
                </table>
              )}
            </div>
          </section>
        </div>
      )}
    </div>
  );
}
