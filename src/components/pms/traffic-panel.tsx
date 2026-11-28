import { useQuery } from "@tanstack/react-query";
import { useState } from "react";
import { db } from "@/lib/pms/db";
import { SchemaHint } from "@/lib/pms/schema-hint";

/**
 * PMS → SEO & Content → Verkeer: our own traffic figures (db/pms/069). How many requests came
 * in per hour from people, Google and other bots, how many were slow (over 3 s) or failed.
 */
interface Line {
  kind: "mens" | "google" | "bot";
  hits: number;
  slow: number;
  errors: number;
  avg_ms: number | null;
}
type HourLine = Line & { hour: string };
type SectionLine = Line & { section: string };

const nf = (n: number) => Math.round(n).toLocaleString("nl-BE");
const KINDS = ["mens", "google", "bot"] as const;
const LABEL = { mens: "Mensen", google: "Google", bot: "Andere bots" };

type Agg = { key: string; v: Record<string, number> };

function merge(rows: Array<Line & { hour?: string; section?: string }>, key: "hour" | "section") {
  const out = new Map<string, Agg>();
  for (const r of rows) {
    const k = String(r[key] ?? "");
    const cur = out.get(k) ?? {
      key: k,
      v: { mens: 0, google: 0, bot: 0, slow: 0, errors: 0, ms: 0, hits: 0 },
    };
    const v = cur.v;
    v[r.kind] = (v[r.kind] ?? 0) + Number(r.hits);
    v["slow"] = (v["slow"] ?? 0) + Number(r.slow);
    v["errors"] = (v["errors"] ?? 0) + Number(r.errors);
    v["ms"] = (v["ms"] ?? 0) + Number(r.avg_ms ?? 0) * Number(r.hits);
    v["hits"] = (v["hits"] ?? 0) + Number(r.hits);
    out.set(k, cur);
  }
  return [...out.values()];
}

export function TrafficPanel() {
  const [hours, setHours] = useState(48);
  const byHour = useQuery({
    queryKey: ["pms", "traffic", "hours", hours],
    queryFn: async () => {
      const r = await db.rpc("traffic_hours" as never, { _hours: hours } as never);
      if (r.error) throw r.error;
      return (r.data ?? []) as HourLine[];
    },
    refetchInterval: 60_000,
  });
  const bySection = useQuery({
    queryKey: ["pms", "traffic", "sections", hours],
    queryFn: async () => {
      const r = await db.rpc("traffic_sections" as never, { _hours: hours } as never);
      if (r.error) throw r.error;
      return (r.data ?? []) as SectionLine[];
    },
  });
  const err = byHour.error ?? bySection.error;
  if (err) return <SchemaHint error={err} />;
  const hoursRows = merge(byHour.data ?? [], "hour");
  const sectionRows = merge(bySection.data ?? [], "section").sort(
    (a, b) => (b.v["hits"] ?? 0) - (a.v["hits"] ?? 0),
  );
  const total = (k: string) => hoursRows.reduce((s, r) => s + (r.v[k] ?? 0), 0);
  const th = "px-3 py-2 text-right font-medium";
  const td = "px-3 py-1.5 text-right tabular-nums";
  const Head = ({ first }: { first: string }) => (
    <thead className="text-xs text-muted-foreground">
      <tr className="border-b border-line">
        <th className="px-3 py-2 text-left font-medium">{first}</th>
        {KINDS.map((k) => (
          <th key={k} className={th}>
            {LABEL[k]}
          </th>
        ))}
        <th className={th}>Traag (&gt;3 s)</th>
        <th className={th}>Fouten</th>
        <th className={th}>Gem. tijd</th>
      </tr>
    </thead>
  );
  const Cells = ({ r }: { r: Record<string, number> }) => (
    <>
      {KINDS.map((k) => (
        <td key={k} className={td}>
          {nf(r[k] ?? 0)}
        </td>
      ))}
      <td className={`${td} ${(r["slow"] ?? 0) > 0 ? "text-[#b3261e]" : ""}`}>
        {nf(r["slow"] ?? 0)}
      </td>
      <td className={`${td} ${(r["errors"] ?? 0) > 0 ? "text-[#b3261e]" : ""}`}>
        {nf(r["errors"] ?? 0)}
      </td>
      <td className={td}>{r["hits"] ? `${nf((r["ms"] ?? 0) / r["hits"])} ms` : "–"}</td>
    </>
  );
  return (
    <div className="mt-4 space-y-4">
      <div className="flex flex-wrap items-center gap-3">
        <select
          value={hours}
          onChange={(e) => setHours(Number(e.target.value))}
          className="border border-line bg-white px-2 py-1.5 text-sm"
          aria-label="Periode"
        >
          <option value={24}>Laatste 24 uur</option>
          <option value={48}>Laatste 48 uur</option>
          <option value={168}>Laatste 7 dagen</option>
          <option value={720}>Laatste 30 dagen</option>
        </select>
        <span className="text-xs text-muted-foreground">
          {nf(total("mens"))} verzoeken van mensen · {nf(total("google"))} van Google ·{" "}
          {nf(total("bot"))} van andere bots · {nf(total("slow"))} traag · {nf(total("errors"))}{" "}
          fouten
        </span>
      </div>
      <p className="max-w-3xl text-xs text-muted-foreground">
        Verzoeken = opgevraagde pagina's en gegevens (één bezoek aan een pagina kan er een paar
        zijn). Geteld door de site zelf, zonder IP-adressen of andere persoonsgegevens. Sinds de
        start van de telling op 29/11/2026.
      </p>
      <div className="grid gap-4 xl:grid-cols-2">
        <div className="overflow-x-auto bg-white">
          <table className="w-full min-w-[560px] text-sm">
            <Head first="Uur" />
            <tbody>
              {hoursRows.map((r) => (
                <tr key={r.key} className="border-b border-line last:border-0">
                  <td className="px-3 py-1.5">
                    {new Date(r.key).toLocaleString("nl-BE", {
                      weekday: "short",
                      day: "numeric",
                      month: "numeric",
                      hour: "2-digit",
                      minute: "2-digit",
                    })}
                  </td>
                  <Cells r={r.v} />
                </tr>
              ))}
              {!byHour.isLoading && hoursRows.length === 0 && (
                <tr>
                  <td colSpan={7} className="px-3 py-6 text-center text-muted-foreground">
                    Nog geen cijfers in deze periode.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
        <div className="overflow-x-auto bg-white">
          <table className="w-full min-w-[560px] text-sm">
            <Head first="Deel van de site" />
            <tbody>
              {sectionRows.map((r) => (
                <tr key={r.key} className="border-b border-line last:border-0">
                  <td className="px-3 py-1.5">{r.key}</td>
                  <Cells r={r.v} />
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
