import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { createFileRoute } from "@tanstack/react-router";
import { useState } from "react";
import { Input } from "@/components/ui/input";
import { usePmsAuth } from "@/lib/pms/auth";
import { db } from "@/lib/pms/db";
import { SchemaHint } from "@/lib/pms/schema-hint";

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

  const stats = useQuery({
    queryKey: ["pms", "mail", "stats"],
    queryFn: async () => {
      const today = new Date(`${brusselsDay()}T00:00:00+01:00`).toISOString();
      const month = new Date(`${brusselsDay().slice(0, 8)}01T00:00:00+01:00`).toISOString();
      const count = async (since: string) => {
        const r = await db
          .from("mail_log")
          .select("id", { count: "exact", head: true })
          .gte("sent_at", since)
          .neq("status", "failed");
        if (r.error) throw r.error;
        return r.count ?? 0;
      };
      const subs = await db.from("mail_subscribers").select("unsubscribed_at, unsubscribe_reason");
      if (subs.error) throw subs.error;
      const list = (subs.data ?? []) as Array<{
        unsubscribed_at: string | null;
        unsubscribe_reason: string | null;
      }>;
      return {
        today: await count(today),
        month: await count(month),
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
        .select("id, kind, to_email, subject, status, error, property_refs, events, sent_at")
        .gte("sent_at", from)
        .lt("sent_at", to)
        .order("sent_at", { ascending: false })
        .limit(500);
      if (r.error) throw r.error;
      return (r.data ?? []) as MailRow[];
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

  const err = stats.error ?? mails.error ?? subs.error;
  const s = stats.data;
  const dayRows = mails.data ?? [];
  const byStatus = dayRows.reduce<Record<string, number>>(
    (a, m) => ((a[m.status] = (a[m.status] ?? 0) + 1), a),
    {},
  );
  const subList = (subs.data ?? []).filter((x) => !q || x.email.includes(q.toLowerCase()));

  return (
    <div className="mx-auto max-w-6xl px-4 py-8">
      <p className="label text-gold-ink">Website</p>
      <h1 className="text-4xl font-light">E-mail</h1>
      <p className="mt-2 max-w-3xl text-sm text-muted-foreground">
        Alle mails die de website verstuurt (favorietenlijsten, wekelijkse woningmails), via Resend
        vanaf contact.gold-estates.com. Status: afgeleverd, bounce (adres bestaat niet), gemeld als
        spam, aangeklikt. Wie een bounce of spammelding geeft, krijgt automatisch niets meer.
        Antwoorden van klanten komen in de gewone inbox (info@gold-estates.com).
      </p>
      {err && <SchemaHint error={err} />}

      <div className="mt-6 grid grid-cols-2 gap-px border border-line bg-line md:grid-cols-4">
        {[
          [
            "Vandaag",
            s ? `${s.today} / ${DAILY}` : "…",
            s && s.today >= DAILY ? "Daglimiet bereikt" : "daglimiet",
          ],
          ["Deze maand", s ? `${s.month} / ${MONTHLY}` : "…", "maandlimiet"],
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
        <div className="mt-4 overflow-x-auto">
          <table className="w-full min-w-[720px] text-sm">
            <thead className="text-left text-xs uppercase tracking-wide text-muted-foreground">
              <tr>
                <th className="px-3 py-2">Tijd</th>
                <th className="px-3 py-2">Soort</th>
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
                  <td colSpan={6} className="px-3 py-6 text-center text-muted-foreground">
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
          <Input
            placeholder="Zoek e-mail"
            value={q}
            onChange={(e) => setQ(e.target.value)}
            className="w-60"
          />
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
    </div>
  );
}
