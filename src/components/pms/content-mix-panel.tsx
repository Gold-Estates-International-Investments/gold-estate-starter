import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useEffect, useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { usePmsAuth } from "@/lib/pms/auth";
import { formatDate } from "@/lib/pms/db";
import { getContentPlan, setContentMix } from "@/lib/pms/content-plan.functions";

/**
 * PMS → Blog: the content plan (owner's decision, 7 Dec 2026). The share Spain / Dubai for
 * everything made or posted automatically (setting, editable), the real share of the past and
 * the coming 4 weeks, how many articles wait for approval, and up to which day approved
 * articles are planned.
 */
type Count = { es: number; ae: number; esShare: number | null };

function Share({ c }: { c: Count | undefined }) {
  if (!c || c.esShare === null) return <span className="text-muted-foreground">–</span>;
  return (
    <span className="num">
      {c.esShare}% / {100 - c.esShare}%{" "}
      <span className="text-muted-foreground">
        ({c.es} Spanje, {c.ae} Dubai)
      </span>
    </span>
  );
}

export function ContentMixPanel() {
  const auth = usePmsAuth();
  const qc = useQueryClient();
  const plan = useQuery({ queryKey: ["pms", "content-plan"], queryFn: () => getContentPlan() });
  const [es, setEs] = useState("");
  useEffect(() => {
    if (plan.data) setEs(String(plan.data.esPct));
  }, [plan.data]);
  const save = useMutation({
    mutationFn: (v: number) => setContentMix({ data: { es: v } }),
    onSuccess: () => void qc.invalidateQueries({ queryKey: ["pms", "content-plan"] }),
  });

  const d = plan.data;
  const soon = Date.now() + 10 * 864e5;
  const short = d && (!d.approvedUntil || Date.parse(d.approvedUntil) < soon);
  const value = Number(es);
  const valid = es !== "" && Number.isInteger(value) && value >= 0 && value <= 100;

  return (
    <section className="mt-6 border border-line bg-white" aria-labelledby="mix-title">
      <div className="flex flex-wrap items-start justify-between gap-4 border-b border-line p-4">
        <div>
          <h2 id="mix-title" className="text-sm font-semibold">
            Contentplanning: Spanje en Dubai
          </h2>
          <p className="mt-1 max-w-2xl text-xs text-muted-foreground">
            Geldt voor alles wat automatisch gemaakt of gepost wordt: nieuwe artikels, blogupdates,
            gidsen en socialposts. Geteld over 4 weken, met wat al online of gepland staat. Nieuwe
            artikels: maandag, woensdag en vrijdag om 09:00, nooit 2 op één dag, altijd 3 weken
            vooruit.
          </p>
        </div>
        <form
          className="flex items-end gap-2"
          onSubmit={(e) => {
            e.preventDefault();
            if (valid) save.mutate(value);
          }}
        >
          <label className="text-xs">
            <span className="label block text-muted-foreground">Spanje (%)</span>
            <Input
              type="number"
              min={0}
              max={100}
              step={5}
              value={es}
              onChange={(e) => setEs(e.target.value)}
              className="mt-1 w-24"
              disabled={!auth.isEditor}
              aria-describedby="mix-dubai"
            />
          </label>
          <span id="mix-dubai" className="pb-2 text-xs text-muted-foreground">
            Dubai: {valid ? 100 - value : "–"}%
          </span>
          {auth.isEditor && (
            <Button
              type="submit"
              size="sm"
              disabled={!valid || save.isPending || value === d?.esPct}
            >
              {save.isPending ? "Opslaan…" : "Opslaan"}
            </Button>
          )}
        </form>
      </div>

      {plan.error && (
        <p className="p-4 text-sm text-red-700">
          Planning niet geladen: {(plan.error as Error).message}
        </p>
      )}
      {save.error && (
        <p className="px-4 pt-3 text-sm text-red-700">{(save.error as Error).message}</p>
      )}

      {d && (
        <div className="grid gap-px bg-line md:grid-cols-[2fr_1fr]">
          <div className="overflow-x-auto bg-white p-4">
            <table className="w-full text-sm">
              <thead>
                <tr className="text-left text-xs text-muted-foreground">
                  <th className="py-1 pr-4 font-normal">Spanje / Dubai</th>
                  <th className="py-1 pr-4 font-normal">Afgelopen 4 weken</th>
                  <th className="py-1 font-normal">Komende 4 weken</th>
                </tr>
              </thead>
              <tbody className="[&_td]:py-1.5 [&_td]:pr-4 [&_tr]:border-t [&_tr]:border-line">
                <tr>
                  <td>Nieuwe artikels</td>
                  <td>
                    <Share c={d.mix.articles.past} />
                  </td>
                  <td>
                    <Share c={d.mix.articles.next} />
                  </td>
                </tr>
                <tr>
                  <td>Gidsen</td>
                  <td>
                    <Share c={d.mix.guides.past} />
                  </td>
                  <td>
                    <Share c={d.mix.guides.next} />
                  </td>
                </tr>
                <tr>
                  <td>Blogupdates</td>
                  <td>
                    <Share c={d.mix.refreshes.past} />
                  </td>
                  <td className="text-muted-foreground">–</td>
                </tr>
                <tr>
                  <td>Socialposts (alle kanalen)</td>
                  <td>
                    <Share c={d.mix.social.past} />
                  </td>
                  <td>
                    <Share c={d.mix.social.next} />
                  </td>
                </tr>
              </tbody>
            </table>
          </div>
          <div className="bg-white p-4 text-sm">
            <p>
              <strong className="num">{d.pending.articlesAll}</strong> nieuwe artikel(s) en{" "}
              <strong className="num">{d.pending.refreshes}</strong> blogupdate(s) wachten op
              goedkeuring.
            </p>
            <p className={`mt-2 ${short ? "font-semibold text-red-700" : ""}`}>
              {d.approvedUntil
                ? `Goedgekeurd gepland tot ${formatDate(d.approvedUntil)}; daarna staat er niets goedgekeurds.`
                : "Er staat geen goedgekeurd artikel meer gepland."}
            </p>
            {d.openSlots.length > 0 && (
              <p className="mt-2 text-muted-foreground">
                {d.openSlots.length} vrije artikeldag(en) in de komende 3 weken: de blogschrijver
                vult ze bij zijn volgende beurt.
              </p>
            )}
          </div>
        </div>
      )}
    </section>
  );
}
