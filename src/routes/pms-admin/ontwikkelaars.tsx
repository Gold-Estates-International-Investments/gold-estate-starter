import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { createFileRoute } from "@tanstack/react-router";
import { useMemo, useState } from "react";
import { Input } from "@/components/ui/input";
import { usePmsAuth } from "@/lib/pms/auth";
import { db } from "@/lib/pms/db";
import { SchemaHint } from "@/lib/pms/schema-hint";

export const Route = createFileRoute("/pms-admin/ontwikkelaars")({
  component: DevelopersPage,
});

interface Developer {
  name: string;
  show_on_site: boolean;
  projects: number;
  for_sale: number;
}

/**
 * Dubai developers (Alnair, db/pms/037): every project of every developer is in the PMS;
 * the switch decides whether a developer's projects are on the website.
 */
function DevelopersPage() {
  const auth = usePmsAuth();
  const qc = useQueryClient();
  const [q, setQ] = useState("");
  const [only, setOnly] = useState<"all" | "on" | "off">("all");

  const list = useQuery({
    queryKey: ["pms", "developers"],
    queryFn: async () => {
      const { data, error } = await db.rpc("developer_overview");
      if (error) throw error;
      return (data ?? []) as Developer[];
    },
  });

  const toggle = useMutation({
    mutationFn: async (d: Developer) => {
      const res = await db
        .from("developers")
        .update({ show_on_site: !d.show_on_site })
        .eq("name", d.name);
      if (res.error) throw res.error;
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: ["pms"] }),
  });

  const rows = useMemo(() => {
    const term = q.trim().toLowerCase();
    return (list.data ?? []).filter(
      (d) =>
        (!term || d.name.toLowerCase().includes(term)) &&
        (only === "all" || (only === "on") === d.show_on_site),
    );
  }, [list.data, q, only]);
  const on = (list.data ?? []).filter((d) => d.show_on_site);
  const onProjects = on.reduce((n, d) => n + Number(d.for_sale), 0);

  return (
    <div className="wrap py-8 md:py-12">
      <p className="label text-gold-ink">Dubai</p>
      <h1 className="mt-2 text-4xl font-light tracking-[-0.03em] md:text-5xl">Ontwikkelaars</h1>
      <p className="mt-2 max-w-2xl text-sm text-muted-foreground">
        Alle Dubai-projecten uit Alnair staan in het PMS en worden elke nacht bijgewerkt. Kies hier
        welke ontwikkelaars op de website verschijnen: aanzetten zet al hun projecten die te koop
        zijn online, uitzetten haalt ze er meteen af. Nieuwe ontwikkelaars staan standaard uit.
      </p>

      {(list.error ?? toggle.error) != null && <SchemaHint error={list.error ?? toggle.error} />}

      <div className="mt-6 grid grid-cols-2 gap-px border border-line bg-line sm:grid-cols-3">
        {[
          ["Ontwikkelaars", (list.data ?? []).length],
          ["Op de website", on.length],
          ["Projecten te koop op de website", onProjects],
        ].map(([label, value]) => (
          <div key={label} className="bg-white px-4 py-3">
            <div className="label text-muted-foreground">{label}</div>
            <div className="num mt-1 text-2xl font-light">
              {list.data ? Number(value).toLocaleString("nl-BE") : "…"}
            </div>
          </div>
        ))}
      </div>

      <div className="mt-5 flex flex-wrap items-center gap-2">
        <Input
          value={q}
          onChange={(e) => setQ(e.target.value)}
          placeholder="Zoek een ontwikkelaar…"
          className="w-72 bg-white"
        />
        <select
          value={only}
          onChange={(e) => setOnly(e.target.value as typeof only)}
          className="h-9 border border-input bg-white px-3 text-sm"
          aria-label="Filter"
        >
          <option value="all">Alle</option>
          <option value="on">Op de website</option>
          <option value="off">Niet op de website</option>
        </select>
      </div>

      <div className="mt-5 overflow-x-auto bg-white">
        <table className="w-full min-w-[560px] text-sm">
          <thead className="text-left text-xs text-muted-foreground">
            <tr className="border-b border-line">
              <th className="px-4 py-2 font-medium">Ontwikkelaar</th>
              <th className="px-4 py-2 text-right font-medium">Projecten</th>
              <th className="px-4 py-2 text-right font-medium">Te koop</th>
              <th className="px-4 py-2 text-center font-medium">Op website</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((d) => (
              <tr key={d.name} className="border-b border-line last:border-0">
                <td className="px-4 py-2 font-medium">{d.name}</td>
                <td className="num px-4 py-2 text-right">{d.projects}</td>
                <td className="num px-4 py-2 text-right">{d.for_sale}</td>
                <td className="px-4 py-2 text-center">
                  <input
                    type="checkbox"
                    checked={d.show_on_site}
                    disabled={!auth.isEditor || toggle.isPending}
                    onChange={() => toggle.mutate(d)}
                    aria-label={`${d.name} op de website`}
                  />
                </td>
              </tr>
            ))}
            {list.data && rows.length === 0 && (
              <tr>
                <td colSpan={4} className="px-4 py-8 text-center text-muted-foreground">
                  Geen ontwikkelaars gevonden.
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}
