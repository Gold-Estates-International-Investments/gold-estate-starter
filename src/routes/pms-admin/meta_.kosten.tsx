import { useQuery } from "@tanstack/react-query";
import { createFileRoute } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { RefreshCw } from "lucide-react";
import { useState } from "react";
import { getMetaCosts } from "@/lib/meta/meta.functions";

export const Route = createFileRoute("/pms-admin/meta_/kosten")({
  component: MetaCostsPage,
});

/**
 * PMS → Meta-advertenties → Kosten (docs/meta-ads.md §10): what every ad account and every
 * WhatsApp Business account in the business managers cost per month, live from Meta, plus
 * Meta's monthly invoices when the business is on monthly invoicing. Read-only.
 */
const money = (n: number, currency = "EUR") =>
  new Intl.NumberFormat("nl-BE", { style: "currency", currency }).format(n);

const monthLabel = (key: string) =>
  new Intl.DateTimeFormat("nl-BE", { month: "short", year: "2-digit", timeZone: "UTC" }).format(
    new Date(`${key}-01T00:00:00Z`),
  );

const CATEGORY: Record<string, string> = {
  MARKETING: "Marketing",
  UTILITY: "Dienst (utility)",
  AUTHENTICATION: "Verificatie",
  AUTHENTICATION_INTERNATIONAL: "Verificatie (internationaal)",
  SERVICE: "Service (gratis venster)",
  MARKETING_LITE: "Marketing lite",
};

const sum = (m: Record<string, number>) => Object.values(m).reduce((s, v) => s + v, 0);

function MetaCostsPage() {
  const [months, setMonths] = useState(6);
  const fetchCosts = useServerFn(getMetaCosts);
  const q = useQuery({
    queryKey: ["pms", "meta-costs", months],
    queryFn: () => fetchCosts({ data: { months } }),
    staleTime: 10 * 60_000,
  });
  const d = q.data;
  const ok = d?.costs ?? null;
  const keys = ok?.monthKeys ?? [];
  const active = (ok?.accounts ?? []).filter((a) => sum(a.months) > 0 || a.balance > 0 || a.error);
  const idle = (ok?.accounts ?? []).filter((a) => !active.includes(a));
  const perMonth = (m: string) =>
    active.reduce((s, a) => s + (a.months[m] ?? 0), 0) +
    (ok?.whatsapp ?? []).reduce((s, w) => s + (w.months[m] ?? 0), 0);
  const grand = keys.reduce((s, m) => s + perMonth(m), 0);

  return (
    <div className="wrap py-8 md:py-12">
      <h1 className="text-4xl font-light tracking-[-0.03em] md:text-5xl">Meta-kosten</h1>
      <p className="mt-2 max-w-2xl text-sm text-muted-foreground">
        Wat elk advertentieaccount en elk WhatsApp-account in de business managers kost, per maand,
        rechtstreeks bij Meta opgevraagd. Bedragen zonder btw, in de munt van het account.
        Advertentiekosten zijn uitgaven volgens Meta; wat er werkelijk van de kaart gaat, staat op
        de ontvangstbewijzen in Meta's Billing Hub.
      </p>

      {d?.status?.demo && (
        <div className="mt-6 border border-line bg-white p-4 text-sm">
          <p className="font-medium">Nog geen Meta-token</p>
          <p className="mt-1 text-muted-foreground">
            Zet het token van systeemgebruiker "XMS OS – API" in AI Studio → Secrets als
            META_SYSTEM_USER_TOKEN (rechten ads_read, business_management,
            whatsapp_business_management, met alle advertentie- en WhatsApp-accounts toegewezen).
          </p>
        </div>
      )}

      <div className="mt-6 flex flex-wrap items-center gap-2 text-sm">
        {[3, 6, 12].map((m) => (
          <button
            key={m}
            type="button"
            onClick={() => setMonths(m)}
            className={`min-h-9 border px-3 py-1.5 ${months === m ? "border-ink bg-ink text-white" : "border-line bg-white hover:bg-paper"}`}
          >
            {m} maanden
          </button>
        ))}
        <button
          type="button"
          onClick={() => q.refetch()}
          disabled={q.isFetching}
          className="ml-auto inline-flex min-h-9 items-center gap-2 border border-line bg-white px-3 py-1.5 hover:bg-paper"
        >
          <RefreshCw className={`size-4 ${q.isFetching ? "animate-spin" : ""}`} />
          {q.isFetching ? "Bezig bij Meta…" : "Opnieuw ophalen"}
        </button>
      </div>

      {q.error && <p className="mt-4 text-sm text-red-700">{String(q.error.message)}</p>}
      {d?.error && <p className="mt-4 text-sm text-red-700">Meta gaf een fout: {d.error}</p>}
      {q.isLoading && <p className="mt-6 text-sm text-muted-foreground">Ophalen bij Meta…</p>}

      {ok && !ok.demo && (
        <>
          <section className="mt-8">
            <h2 className="text-xl font-light">Advertentieaccounts</h2>
            <div className="mt-3 overflow-x-auto border border-line bg-white">
              <table className="w-full min-w-[720px] text-sm">
                <thead className="border-b border-line text-left text-xs text-muted-foreground">
                  <tr>
                    <th className="px-3 py-2">Account</th>
                    {keys.map((m) => (
                      <th key={m} className="px-2 py-2 text-right">
                        {monthLabel(m)}
                      </th>
                    ))}
                    <th className="px-2 py-2 text-right">Totaal</th>
                    <th className="px-3 py-2 text-right" title="Nog aan Meta te betalen">
                      Open saldo
                    </th>
                  </tr>
                </thead>
                <tbody>
                  {active.map((a) => (
                    <tr key={a.id} className="border-b border-line/60 align-top">
                      <td className="px-3 py-2">
                        <p className="font-medium">{a.name}</p>
                        <p className="text-xs text-muted-foreground">
                          {a.id}
                          {a.business ? ` · ${a.business}` : ""} · {a.status}
                          {a.payment ? ` · ${a.payment}` : ""}
                        </p>
                        {a.error && <p className="text-xs text-red-700">{a.error}</p>}
                      </td>
                      {keys.map((m) => (
                        <td key={m} className="px-2 py-2 text-right tabular-nums">
                          {a.months[m] ? money(a.months[m], a.currency) : "–"}
                        </td>
                      ))}
                      <td className="px-2 py-2 text-right font-medium tabular-nums">
                        {money(sum(a.months), a.currency)}
                      </td>
                      <td className="px-3 py-2 text-right tabular-nums">
                        {a.balance ? money(a.balance, a.currency) : "–"}
                      </td>
                    </tr>
                  ))}
                  {!active.length && (
                    <tr>
                      <td colSpan={keys.length + 3} className="px-3 py-4 text-muted-foreground">
                        Geen uitgaven gevonden in deze periode.
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
            {idle.length > 0 && (
              <p className="mt-2 text-xs text-muted-foreground">
                Zonder uitgaven in deze periode: {idle.map((a) => `${a.name} (${a.id})`).join(", ")}
                .
              </p>
            )}
          </section>

          <section className="mt-10">
            <h2 className="text-xl font-light">WhatsApp</h2>
            <p className="mt-1 text-xs text-muted-foreground">
              Kosten van verstuurde berichten per WhatsApp Business-account (Meta's prijsanalyse).
              Ze worden aangerekend via het advertentieaccount of de kaart die aan dat
              WhatsApp-account hangt.
            </p>
            <div className="mt-3 overflow-x-auto border border-line bg-white">
              <table className="w-full min-w-[720px] text-sm">
                <thead className="border-b border-line text-left text-xs text-muted-foreground">
                  <tr>
                    <th className="px-3 py-2">WhatsApp-account</th>
                    {keys.map((m) => (
                      <th key={m} className="px-2 py-2 text-right">
                        {monthLabel(m)}
                      </th>
                    ))}
                    <th className="px-3 py-2 text-right">Totaal</th>
                  </tr>
                </thead>
                <tbody>
                  {ok.whatsapp.map((w) => (
                    <tr key={w.id} className="border-b border-line/60 align-top">
                      <td className="px-3 py-2">
                        <p className="font-medium">{w.name}</p>
                        <p className="text-xs text-muted-foreground">
                          {w.id} · {w.messages.toLocaleString("nl-BE")} betalende berichten
                          {Object.keys(w.categories).length > 0 &&
                            ` · ${Object.entries(w.categories)
                              .filter(([, v]) => v > 0)
                              .map(([k, v]) => `${CATEGORY[k] ?? k} ${money(v, w.currency)}`)
                              .join(", ")}`}
                        </p>
                        {w.error && <p className="text-xs text-red-700">{w.error}</p>}
                      </td>
                      {keys.map((m) => (
                        <td key={m} className="px-2 py-2 text-right tabular-nums">
                          {w.months[m] ? money(w.months[m], w.currency) : "–"}
                        </td>
                      ))}
                      <td className="px-3 py-2 text-right font-medium tabular-nums">
                        {money(sum(w.months), w.currency)}
                      </td>
                    </tr>
                  ))}
                  {!ok.whatsapp.length && (
                    <tr>
                      <td colSpan={keys.length + 2} className="px-3 py-4 text-muted-foreground">
                        Geen WhatsApp-accounts zichtbaar voor het token.
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </section>

          <section className="mt-10 border border-line bg-white p-4">
            <h2 className="text-xl font-light">Alles samen</h2>
            <div className="mt-3 flex flex-wrap gap-x-6 gap-y-2 text-sm">
              {keys.map((m) => (
                <p key={m}>
                  <span className="text-muted-foreground">{monthLabel(m)}</span>{" "}
                  <span className="tabular-nums">{money(perMonth(m))}</span>
                </p>
              ))}
              <p className="font-medium">
                Totaal <span className="tabular-nums">{money(grand)}</span>
              </p>
            </div>
          </section>

          <section className="mt-10">
            <h2 className="text-xl font-light">Maandfacturen van Meta</h2>
            {ok.invoices.length ? (
              <div className="mt-3 overflow-x-auto border border-line bg-white">
                <table className="w-full text-sm">
                  <thead className="border-b border-line text-left text-xs text-muted-foreground">
                    <tr>
                      <th className="px-3 py-2">Nummer</th>
                      <th className="px-3 py-2">Datum</th>
                      <th className="px-3 py-2 text-right">Bedrag</th>
                      <th className="px-3 py-2">Status</th>
                      <th className="px-3 py-2">Accounts</th>
                      <th className="px-3 py-2">Pdf</th>
                    </tr>
                  </thead>
                  <tbody>
                    {ok.invoices.map((i) => (
                      <tr key={i.id} className="border-b border-line/60">
                        <td className="px-3 py-2">{i.number}</td>
                        <td className="px-3 py-2">{i.date}</td>
                        <td className="px-3 py-2 text-right tabular-nums">
                          {money(i.amount, i.currency)}
                        </td>
                        <td className="px-3 py-2">{i.status ?? "–"}</td>
                        <td className="px-3 py-2 text-xs">{i.accounts.join(", ") || "–"}</td>
                        <td className="px-3 py-2">
                          {i.pdf ? (
                            <a
                              href={i.pdf}
                              target="_blank"
                              rel="noreferrer"
                              className="underline underline-offset-2"
                            >
                              Openen
                            </a>
                          ) : (
                            "–"
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            ) : (
              <p className="mt-2 text-sm text-muted-foreground">
                Geen maandfacturen. Meta maakt die alleen voor bedrijven op maandelijkse facturatie;
                bij betaling met kaart zijn er alleen ontvangstbewijzen in de Billing Hub.
              </p>
            )}
          </section>

          {ok.notes.length > 0 && (
            <details className="mt-8 text-sm">
              <summary className="cursor-pointer text-muted-foreground">
                {ok.notes.length} {ok.notes.length === 1 ? "onderdeel" : "onderdelen"} niet leesbaar
                voor het token
              </summary>
              <ul className="mt-2 list-disc space-y-1 pl-5 text-xs text-muted-foreground">
                {ok.notes.map((n) => (
                  <li key={n}>{n}</li>
                ))}
              </ul>
            </details>
          )}
          <p className="mt-6 text-xs text-muted-foreground">
            Opgehaald bij Meta op{" "}
            {new Date(ok.fetchedAt).toLocaleString("nl-BE", { timeZone: "Europe/Brussels" })}.
          </p>
        </>
      )}
    </div>
  );
}
