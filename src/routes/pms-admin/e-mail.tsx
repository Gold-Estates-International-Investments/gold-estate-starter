import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { createFileRoute } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { useState } from "react";
import { Input } from "@/components/ui/input";
import { usePmsAuth } from "@/lib/pms/auth";
import { db } from "@/lib/pms/db";
import { SchemaHint } from "@/lib/pms/schema-hint";
import { deleteUnsubscribed } from "@/lib/pms/subscribers.functions";
import { Fold } from "@/components/pms/ux";

export const Route = createFileRoute("/pms-admin/e-mail")({
  component: MailPage,
});

/** Limits used by the weekly mails (MAIL_DAILY_LIMIT / MAIL_MONTHLY_LIMIT; Resend free plan: 100/day, 3,000/month). */
const DAILY = 90;
const MONTHLY = 2900;

interface MailRow {
  id: number;
  kind: string;
  to_email: string;
  subject: string | null;
  status: string;
  error: string | null;
  property_refs: string[];
  events: Array<{ type: string; at: string; path?: string }>;
  provider?: string;
  sent_at: string;
}
interface Subscriber {
  id: number;
  email: string;
  first_name: string | null;
  locale: string;
  next_send_at: string;
  last_sent_at: string | null;
  unsubscribed_at: string | null;
  unsubscribe_reason: string | null;
  created_at: string;
  whatsapp?: boolean;
  prefs?: Record<string, unknown> | null;
}

const STATUS: Record<string, { label: string; cls: string }> = {
  queued: { label: "In wachtrij", cls: "bg-paper text-muted-foreground" },
  sent: { label: "Verzonden", cls: "bg-paper text-ink" },
  delivered: { label: "Afgeleverd", cls: "bg-emerald-50 text-emerald-800" },
  opened: { label: "Geopend", cls: "bg-emerald-50 text-emerald-800" },
  clicked: { label: "Aangeklikt", cls: "bg-emerald-100 text-emerald-900" },
  replied: { label: "Beantwoord", cls: "bg-emerald-200 text-emerald-950" },
  delivery_delayed: { label: "Vertraagd", cls: "bg-amber-50 text-amber-800" },
  bounced: { label: "Bounce", cls: "bg-red-50 text-red-800" },
  complained: { label: "Gemeld als spam", cls: "bg-red-100 text-red-900" },
  failed: { label: "Niet verstuurd", cls: "bg-red-50 text-red-800" },
};
const PROVIDER: Record<string, string> = { resend: "Resend", acumbamail: "Acumbamail" };
const KIND: Record<string, string> = {
  weekly: "Wekelijkse woningen",
  favorites: "Favorieten",
  "welcome-back": "Welkom terug (keuze)",
};

const brusselsDay = (d = new Date()) =>
  new Intl.DateTimeFormat("en-CA", {
    timeZone: "Europe/Brussels",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(d);
const fmt = (iso: string | null) =>
  iso
    ? new Date(iso).toLocaleString("nl-BE", {
        day: "numeric",
        month: "short",
        hour: "2-digit",
        minute: "2-digit",
      })
    : "—";

/** PMS → E-mail: limits, every mail the site sent (per day) with its status, and subscribers. */
function MailPage() {
  const auth = usePmsAuth();
  const qc = useQueryClient();
  const [day, setDay] = useState(brusselsDay());
  const [q, setQ] = useState("");
  const [showGone, setShowGone] = useState(false);

  const stats = useQuery({
    queryKey: ["pms", "mail", "stats"],
    queryFn: async () => {
      const today = new Date(`${brusselsDay()}T00:00:00+01:00`).toISOString();
      const month = new Date(`${brusselsDay().slice(0, 8)}01T00:00:00+01:00`).toISOString();
      // Per sending service (db/pms/050); before 050 everything counts as Resend.
      const count = async (since: string, provider: "resend" | "acumbamail") => {
        const r = await db
          .from("mail_log")
          .select("id", { count: "exact", head: true })
          .gte("sent_at", since)
          .neq("status", "failed")
          .eq("provider", provider);
        if (!r.error) return r.count ?? 0;
        if (provider === "acumbamail") return 0;
        const all = await db
          .from("mail_log")
          .select("id", { count: "exact", head: true })
          .gte("sent_at", since)
          .neq("status", "failed");
        if (all.error) throw all.error;
        return all.count ?? 0;
      };
      // Acumbamail ramp-up: 200 a day in the first week, doubling every week.
      const first = await db
        .from("mail_log")
        .select("sent_at")
        .eq("provider", "acumbamail")
        .order("sent_at")
        .limit(1)
        .maybeSingle();
      const start = first.data
        ? Date.parse((first.data as { sent_at: string }).sent_at)
        : Date.now();
      const weeks = Math.max(0, Math.floor((Date.now() - start) / (7 * 864e5)));
      const acumbaCap = Math.min(15000, 200 * 2 ** Math.min(weeks, 10));
      const subs = await db.from("mail_subscribers").select("unsubscribed_at, unsubscribe_reason");
      if (subs.error) throw subs.error;
      const list = (subs.data ?? []) as Array<{
        unsubscribed_at: string | null;
        unsubscribe_reason: string | null;
      }>;
      return {
        today: await count(today, "resend"),
        month: await count(month, "resend"),
        acumbaToday: await count(today, "acumbamail"),
        acumbaMonth: await count(month, "acumbamail"),
        acumbaCap,
        acumbaWeek: weeks + 1,
        active: list.filter((s) => !s.unsubscribed_at).length,
        unsubscribed: list.filter((s) => s.unsubscribed_at).length,
        bad: list.filter(
          (s) => s.unsubscribe_reason === "bounced" || s.unsubscribe_reason === "complained",
        ).length,
      };
    },
    refetchInterval: 60_000,
  });

  const mails = useQuery({
    queryKey: ["pms", "mail", "day", day],
    queryFn: async () => {
      const from = new Date(`${day}T00:00:00+01:00`).toISOString();
      const to = new Date(new Date(from).getTime() + 864e5).toISOString();
      const r = await db
        .from("mail_log")
        .select(
          "id, kind, to_email, subject, status, error, property_refs, events, sent_at, provider",
        )
        .gte("sent_at", from)
        .lt("sent_at", to)
        .order("sent_at", { ascending: false })
        .limit(500);
      if (!r.error) return (r.data ?? []) as MailRow[];
      // Before db/pms/050 (no provider column).
      const old = await db
        .from("mail_log")
        .select("id, kind, to_email, subject, status, error, property_refs, events, sent_at")
        .gte("sent_at", from)
        .lt("sent_at", to)
        .order("sent_at", { ascending: false })
        .limit(500);
      if (old.error) throw old.error;
      return (old.data ?? []) as MailRow[];
    },
  });

  const subs = useQuery({
    queryKey: ["pms", "mail", "subscribers"],
    queryFn: async () => {
      const r = await db
        .from("mail_subscribers")
        .select(
          "id, email, first_name, locale, next_send_at, last_sent_at, unsubscribed_at, unsubscribe_reason, created_at, whatsapp, prefs",
        )
        .order("created_at", { ascending: false })
        .limit(500);
      if (r.error) throw r.error;
      return (r.data ?? []) as Subscriber[];
    },
  });

  const stop = useMutation({
    mutationFn: async (s: Subscriber) => {
      const r = await db
        .from("mail_subscribers")
        .update({ unsubscribed_at: new Date().toISOString(), unsubscribe_reason: "pms" })
        .eq("id", s.id);
      if (r.error) throw r.error;
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: ["pms", "mail"] }),
  });

  const removeFn = useServerFn(deleteUnsubscribed);
  const remove = useMutation({
    mutationFn: (data: { ids: number[] } | { reason: "pms" }) => removeFn({ data }),
    onSuccess: () => qc.invalidateQueries({ queryKey: ["pms", "mail"] }),
    onError: (e) => alert(e instanceof Error ? e.message : String(e)),
  });

  const err = stats.error ?? mails.error ?? subs.error;
  const s = stats.data;
  const dayRows = mails.data ?? [];
  const byProvider = dayRows.reduce<Record<string, Record<string, number>>>((a, m) => {
    const p = m.provider ?? "resend";
    a[p] ??= {};
    a[p][m.status] = (a[p][m.status] ?? 0) + 1;
    return a;
  }, {});
  const byStatus = dayRows.reduce<Record<string, number>>(
    (a, m) => ((a[m.status] = (a[m.status] ?? 0) + 1), a),
    {},
  );
  const allSubs = subs.data ?? [];
  const gone = allSubs.filter((x) => x.unsubscribed_at);
  const gonePms = gone.filter((x) => x.unsubscribe_reason === "pms").length;
  const subList = allSubs.filter(
    (x) => (showGone || !x.unsubscribed_at) && (!q || x.email.includes(q.toLowerCase())),
  );

  return (
    <div className="mx-auto max-w-6xl px-4 py-8">
      <p className="label text-gold-ink">Website</p>
      <h1 className="text-4xl font-light">E-mail</h1>
      <p className="mt-2 max-w-3xl text-sm text-muted-foreground">
        Alle mails die de website verstuurt, vanaf contact.gold-estates.com. Formulieren en
        favorieten via Resend; wekelijkse woningmails eerst via Acumbamail (opbouw: 200 per dag,
        elke week het dubbele), de rest via Resend. Status: afgeleverd, bounce (adres bestaat niet),
        gemeld als spam, aangeklikt. Wie een bounce of spammelding geeft, krijgt automatisch niets
        meer. Antwoorden van klanten komen in de gewone inbox (info@gold-estates.com).
      </p>
      {err && <SchemaHint error={err} />}

      <div className="mt-6 grid grid-cols-2 gap-px border border-line bg-line md:grid-cols-4">
        {[
          [
            "Resend vandaag",
            s ? `${s.today} / ${DAILY}` : "…",
            s
              ? `${s.month} / ${MONTHLY} deze maand${s.today >= DAILY ? " · daglimiet bereikt" : ""}`
              : "",
          ],
          [
            "Acumbamail vandaag",
            s ? `${s.acumbaToday} / ${s.acumbaCap}` : "…",
            s ? `${s.acumbaMonth} deze maand · opbouw week ${s.acumbaWeek}` : "",
          ],
          ["Actieve abonnees", s ? String(s.active) : "…", "wekelijkse woningmail"],
          [
            "Uitgeschreven",
            s ? String(s.unsubscribed) : "…",
            s ? `${s.bad} door bounce of spam` : "",
          ],
        ].map(([k, v, sub]) => (
          <div key={k} className="bg-white px-5 py-4">
            <div className="label text-muted-foreground">{k}</div>
            <div className="num mt-2 text-3xl font-light">{v}</div>
            <div className="text-xs text-muted-foreground">{sub}</div>
          </div>
        ))}
      </div>

      <section className="mt-10 bg-white p-5">
        <div className="flex flex-wrap items-end justify-between gap-3">
          <h2 className="label text-gold-ink">Verzonden mails</h2>
          <label className="flex items-center gap-2 text-sm">
            Datum
            <Input
              type="date"
              value={day}
              max={brusselsDay()}
              onChange={(e) => setDay(e.target.value)}
              className="w-44"
            />
          </label>
        </div>
        <p className="mt-2 text-sm text-muted-foreground">
          {dayRows.length} mails ·{" "}
          {Object.entries(byStatus)
            .map(([k, n]) => `${n} ${STATUS[k]?.label.toLowerCase() ?? k}`)
            .join(" · ") || "geen"}
        </p>
        {Object.keys(byProvider).length > 1 || byProvider["acumbamail"] ? (
          <ul className="mt-1 text-sm text-muted-foreground">
            {Object.entries(byProvider).map(([p, st]) => {
              const n = Object.values(st).reduce((a, b) => a + b, 0);
              const bad = (st["bounced"] ?? 0) + (st["complained"] ?? 0);
              return (
                <li key={p}>
                  <strong className="text-ink">{PROVIDER[p] ?? p}</strong>: {n} mails ·{" "}
                  {Object.entries(st)
                    .map(([k, c]) => `${c} ${STATUS[k]?.label.toLowerCase() ?? k}`)
                    .join(" · ")}
                  {n ? ` · ${Math.round((bad / n) * 1000) / 10}% bounce/spam` : ""}
                </li>
              );
            })}
          </ul>
        ) : null}
        <div className="mt-4 overflow-x-auto">
          <table className="w-full min-w-[720px] text-sm">
            <thead className="text-left text-xs uppercase tracking-wide text-muted-foreground">
              <tr>
                <th className="px-3 py-2">Tijd</th>
                <th className="px-3 py-2">Soort</th>
                <th className="px-3 py-2">Via</th>
                <th className="px-3 py-2">Ontvanger</th>
                <th className="px-3 py-2">Onderwerp</th>
                <th className="px-3 py-2">Woningen</th>
                <th className="px-3 py-2">Status</th>
              </tr>
            </thead>
            <tbody>
              {dayRows.map((m) => (
                <tr key={m.id} className="border-t border-line align-top">
                  <td className="px-3 py-2 whitespace-nowrap">{fmt(m.sent_at)}</td>
                  <td className="px-3 py-2">{KIND[m.kind] ?? m.kind}</td>
                  <td className="px-3 py-2 text-xs">
                    {PROVIDER[m.provider ?? "resend"] ?? m.provider}
                  </td>
                  <td className="px-3 py-2">{m.to_email}</td>
                  <td className="px-3 py-2">{m.subject}</td>
                  <td className="px-3 py-2 text-xs">{m.property_refs.join(", ") || "—"}</td>
                  <td className="px-3 py-2">
                    <span
                      className={`inline-block px-2 py-0.5 text-xs font-semibold ${STATUS[m.status]?.cls ?? ""}`}
                      title={[
                        m.error,
                        ...(m.events ?? []).map(
                          (e) => `${e.type} ${fmt(e.at)}${e.path ? ` ${e.path}` : ""}`,
                        ),
                      ]
                        .filter(Boolean)
                        .join("\n")}
                    >
                      {STATUS[m.status]?.label ?? m.status}
                    </span>
                  </td>
                </tr>
              ))}
              {!dayRows.length && (
                <tr>
                  <td colSpan={7} className="px-3 py-6 text-center text-muted-foreground">
                    Geen mails op deze dag.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </section>

      <section className="mt-10 bg-white p-5">
        <div className="flex flex-wrap items-end justify-between gap-3">
          <h2 className="label text-gold-ink">Abonnees wekelijkse woningmail</h2>
          <div className="flex flex-wrap items-center gap-3">
            <label className="flex items-center gap-2 text-sm text-muted-foreground">
              <input
                type="checkbox"
                checked={showGone}
                onChange={(e) => setShowGone(e.target.checked)}
              />
              Uitgeschreven tonen ({gone.length})
            </label>
            {auth.isAdmin && gonePms > 0 && (
              <button
                type="button"
                className="border border-line px-3 py-1.5 text-sm hover:bg-paper disabled:opacity-50"
                disabled={remove.isPending}
                onClick={() =>
                  confirm(
                    `${gonePms} adressen die in het PMS zijn uitgeschreven (testadressen) definitief verwijderen?`,
                  ) && remove.mutate({ reason: "pms" })
                }
              >
                Uitgeschreven via PMS verwijderen ({gonePms})
              </button>
            )}
            <Input
              placeholder="Zoek e-mail"
              value={q}
              onChange={(e) => setQ(e.target.value)}
              className="w-60"
            />
          </div>
        </div>
        <div className="mt-4 overflow-x-auto">
          <table className="w-full min-w-[720px] text-sm">
            <thead className="text-left text-xs uppercase tracking-wide text-muted-foreground">
              <tr>
                <th className="px-3 py-2">E-mail</th>
                <th className="px-3 py-2">Taal</th>
                <th className="px-3 py-2">Voorkeuren</th>
                <th className="px-3 py-2">Ingeschreven</th>
                <th className="px-3 py-2">Laatste mail</th>
                <th className="px-3 py-2">Volgende mail</th>
                <th className="px-3 py-2" />
              </tr>
            </thead>
            <tbody>
              {subList.map((x) => (
                <tr key={x.id} className="border-t border-line">
                  <td className="px-3 py-2">
                    {x.email}
                    {x.first_name ? (
                      <span className="text-muted-foreground"> · {x.first_name}</span>
                    ) : null}
                  </td>
                  <td className="px-3 py-2">{x.locale}</td>
                  <td className="px-3 py-2 text-xs">
                    {[
                      x.whatsapp ? "WhatsApp" : "",
                      x.prefs && Object.keys(x.prefs).length ? "ingevuld" : "",
                    ]
                      .filter(Boolean)
                      .join(" · ") || "—"}
                  </td>
                  <td className="px-3 py-2">{fmt(x.created_at)}</td>
                  <td className="px-3 py-2">{fmt(x.last_sent_at)}</td>
                  <td className="px-3 py-2">
                    {x.unsubscribed_at ? (
                      <span className="text-red-800">
                        Uitgeschreven ({x.unsubscribe_reason ?? "?"})
                      </span>
                    ) : (
                      fmt(x.next_send_at)
                    )}
                  </td>
                  <td className="px-3 py-2 text-right">
                    {x.unsubscribed_at && auth.isAdmin && (
                      <button
                        type="button"
                        className="text-xs text-muted-foreground underline"
                        disabled={remove.isPending}
                        onClick={() =>
                          confirm(`${x.email} definitief verwijderen?`) &&
                          remove.mutate({ ids: [x.id] })
                        }
                      >
                        Verwijderen
                      </button>
                    )}
                    {!x.unsubscribed_at && auth.isEditor && (
                      <button
                        type="button"
                        className="text-xs text-muted-foreground underline"
                        onClick={() => confirm(`${x.email} uitschrijven?`) && stop.mutate(x)}
                      >
                        Uitschrijven
                      </button>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
      <Fold title="Acumbamail-instellingen" hint="afzender, DKIM, lijst en webhook">
        <AcumbaSection isAdmin={auth.isAdmin} />
      </Fold>
      <Fold title="Ontvangen op contact.gold-estates.com" hint="antwoorden en bounces">
        <InboundSection />
      </Fold>
    </div>
  );
}

interface AcumbaStatus {
  ok: boolean;
  error?: string;
  list?: number;
  credits?: unknown;
  webhook?: unknown;
  dkimDns: boolean;
  confirmed: boolean;
  sender: string;
  checked_at: string;
}

/**
 * Acumbamail (second service, weekly mails): what the last weekly run found, and the safety
 * switch. Nothing goes to Acumbamail until the token works, the DKIM record is in DNS and an
 * admin confirms that Acumbamail shows DKIM as "Configured" (its API cannot tell us).
 */
function AcumbaSection({ isAdmin }: { isAdmin: boolean }) {
  const qc = useQueryClient();
  const st = useQuery({
    queryKey: ["pms", "mail", "acumba"],
    queryFn: async () => {
      const r = await db
        .from("pms_settings")
        .select("key, value")
        .in("key", ["acumbamail_status", "acumbamail_dkim_confirmed"]);
      if (r.error) throw r.error;
      const rows = (r.data ?? []) as Array<{ key: string; value: unknown }>;
      return {
        status: (rows.find((x) => x.key === "acumbamail_status")?.value ??
          null) as AcumbaStatus | null,
        confirmed: rows.find((x) => x.key === "acumbamail_dkim_confirmed")?.value === true,
      };
    },
  });
  const confirm = useMutation({
    mutationFn: async (value: boolean) => {
      const r = await db
        .from("pms_settings")
        .upsert({ key: "acumbamail_dkim_confirmed", value, updated_at: new Date().toISOString() });
      if (r.error) throw r.error;
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: ["pms", "mail"] }),
  });
  const s = st.data?.status;
  const confirmed = st.data?.confirmed ?? false;
  const ready = !!s?.ok && !!s?.dkimDns && confirmed;
  const row = (label: string, ok: boolean | null, text: string) => (
    <li className="flex gap-2">
      <span
        className={ok == null ? "text-muted-foreground" : ok ? "text-emerald-700" : "text-red-700"}
      >
        {ok == null ? "•" : ok ? "✓" : "✗"}
      </span>
      <span>
        <strong>{label}</strong> {text}
      </span>
    </li>
  );
  return (
    <section className="mt-10 bg-white p-5">
      <h2 className="label text-gold-ink">Acumbamail (wekelijkse woningmails)</h2>
      <p className="mt-2 text-sm">
        {ready ? (
          <span className="font-semibold text-emerald-800">
            Actief: wekelijkse mails gaan eerst via Acumbamail.
          </span>
        ) : (
          <span className="font-semibold text-amber-800">
            Nog niet actief: alles gaat via Resend tot alle punten hieronder in orde zijn.
          </span>
        )}
      </p>
      <ul className="mt-3 space-y-1 text-sm">
        {row(
          "Token:",
          s ? s.ok : null,
          s
            ? s.ok
              ? "werkt"
              : (s.error ?? "fout")
            : "nog niet gecontroleerd (gebeurt bij de volgende dagelijkse run)",
        )}
        {row("Afzender:", null, s?.sender ?? "Gold Estates <woningen@contact.gold-estates.com>")}
        {row(
          "DKIM in DNS:",
          s ? s.dkimDns : null,
          s?.dkimDns
            ? "acumbamail._domainkey gevonden"
            : "record acumbamail._domainkey niet gevonden",
        )}
        {row(
          "DKIM in Acumbamail:",
          confirmed,
          confirmed ? "bevestigd als Configured" : "nog niet bevestigd",
        )}
        {s?.ok
          ? row("Lijst Woningmails:", true, `#${s.list} · ${String(s.credits ?? "?")} SMTP-credits`)
          : null}
        {s?.ok
          ? row(
              "Webhook:",
              typeof s.webhook === "string" && s.webhook.startsWith("failed") ? false : true,
              typeof s.webhook === "string" && s.webhook.startsWith("failed")
                ? s.webhook
                : "bounces en spamklachten komen binnen",
            )
          : null}
      </ul>
      {s?.checked_at && (
        <p className="mt-2 text-xs text-muted-foreground">
          Laatst gecontroleerd: {fmt(s.checked_at)}
        </p>
      )}
      {isAdmin && (
        <label className="mt-4 flex items-start gap-2 text-sm">
          <input
            type="checkbox"
            checked={confirmed}
            onChange={(e) => confirm.mutate(e.target.checked)}
            className="mt-1"
          />
          <span>
            In Acumbamail (Configuración → Dominios) staat DKIM voor contact.gold-estates.com op
            &quot;Configured&quot; en het afzenderadres is geverifieerd.
          </span>
        </label>
      )}
    </section>
  );
}

interface Inbound {
  id: number;
  from_email: string | null;
  to_email: string | null;
  subject: string | null;
  text: string | null;
  links: string[];
  received_at: string;
}

/** Mails received on contact.gold-estates.com (Resend inbound), e.g. sender verifications. */
function InboundSection() {
  const [open, setOpen] = useState<number | null>(null);
  const list = useQuery({
    queryKey: ["pms", "mail", "inbound"],
    queryFn: async () => {
      const r = await db
        .from("mail_inbound")
        .select("id, from_email, to_email, subject, text, links, received_at")
        .order("received_at", { ascending: false })
        .limit(30);
      if (r.error) throw r.error;
      return (r.data ?? []) as Inbound[];
    },
  });
  return (
    <section className="mt-10 bg-white p-5">
      <h2 className="label text-gold-ink">Ontvangen op contact.gold-estates.com</h2>
      <p className="mt-2 max-w-3xl text-sm text-muted-foreground">
        Mails aan een adres op contact.gold-estates.com (bv. de bevestigingsmail van Acumbamail voor
        woningen@contact.gold-estates.com, of antwoorden van klanten). Klik open voor de tekst en de
        links.
      </p>
      {list.error && <SchemaHint error={list.error} />}
      <ul className="mt-3 divide-y divide-line text-sm">
        {(list.data ?? []).map((m) => (
          <li key={m.id} className="py-2">
            <button
              type="button"
              className="w-full text-left"
              onClick={() => setOpen(open === m.id ? null : m.id)}
            >
              <span className="text-muted-foreground">{fmt(m.received_at)}</span> ·{" "}
              <strong>{m.subject || "(geen onderwerp)"}</strong> · {m.from_email} → {m.to_email}
            </button>
            {open === m.id && (
              <div className="mt-2 space-y-2">
                {m.links.length > 0 && (
                  <ul className="space-y-1">
                    {m.links.map((l) => (
                      <li key={l} className="truncate">
                        <a href={l} target="_blank" rel="noreferrer noopener" className="underline">
                          {l}
                        </a>
                      </li>
                    ))}
                  </ul>
                )}
                <pre className="max-h-80 overflow-auto whitespace-pre-wrap bg-paper p-3 text-xs">
                  {m.text}
                </pre>
              </div>
            )}
          </li>
        ))}
        {!list.data?.length && !list.error && (
          <li className="py-4 text-muted-foreground">Nog niets ontvangen.</li>
        )}
      </ul>
    </section>
  );
}
