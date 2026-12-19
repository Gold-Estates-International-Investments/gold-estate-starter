import { useQuery, useQueryClient } from "@tanstack/react-query";
import { createFileRoute } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { useState } from "react";
import { Fold } from "@/components/pms/ux";
import {
  createPlanningJobs,
  deletePlanningTest,
  getPlanning,
  renewPlanningToken,
  startPlanningTest,
  updatePlanningJob,
  type PlanningRow,
  type PlanningView,
} from "@/lib/pms/planning.functions";

export const Route = createFileRoute("/pms-admin/planning")({
  component: PlanningPage,
});

/**
 * PMS → Planning (docs/planning.md): when the nightly tasks start (cron-job.org, on the
 * minute) and what really happened in GitHub Actions. The cron-job.org list is refreshed at
 * most every 20 minutes (free plan: 100 API calls a day); the GitHub results every 3 minutes.
 */

const STATUS: Record<number, string> = {
  0: "nog niet gestart",
  1: "gestart",
  2: "DNS-fout",
  3: "geen verbinding",
  4: "geweigerd door GitHub",
  5: "time-out",
  6: "te veel antwoord",
  7: "ongeldig adres",
  8: "interne fout",
  9: "onbekende fout",
  10: "geblokkeerd",
};

const when = (unix: number | null | undefined) =>
  unix
    ? new Date(unix * 1000).toLocaleString("nl-BE", {
        timeZone: "Europe/Brussels",
        weekday: "short",
        day: "numeric",
        month: "short",
        hour: "2-digit",
        minute: "2-digit",
      })
    : "–";
const whenIso = (iso: string) => when(Date.parse(iso) / 1000);
const ago = (ms: number | null) =>
  ms ? `${Math.max(0, Math.round((Date.now() - ms) / 60_000))} min geleden` : "nog niet";

function RunBadge({ run }: { run: PlanningRow["runs"][number] | undefined }) {
  if (!run) return <span className="text-muted-foreground">nog geen run</span>;
  const label =
    run.status !== "completed"
      ? "bezig"
      : run.conclusion === "success"
        ? "gelukt"
        : run.conclusion === "skipped"
          ? "overgeslagen"
          : "mislukt";
  const tone =
    label === "gelukt"
      ? "text-green-700"
      : label === "bezig"
        ? "text-gold-ink"
        : label === "mislukt"
          ? "text-red-700"
          : "text-muted-foreground";
  return (
    <a href={run.url} target="_blank" rel="noreferrer" className={`underline ${tone}`}>
      {label} · {whenIso(run.createdAt)}
    </a>
  );
}

function TimeEditor({
  row,
  onSave,
}: {
  row: PlanningRow;
  onSave: (h: number, m: number) => Promise<void>;
}) {
  const [value, setValue] = useState(row.job?.time ?? row.defaultTime);
  const [busy, setBusy] = useState(false);
  const changed = value !== row.job?.time;
  return (
    <span className="inline-flex items-center gap-2">
      <input
        type="time"
        value={value}
        onChange={(e) => setValue(e.target.value)}
        className="border border-line bg-white px-2 py-1"
        aria-label={`Uur voor ${row.label}`}
      />
      {changed && (
        <button
          type="button"
          disabled={busy}
          onClick={async () => {
            const [h, m] = value.split(":").map(Number);
            setBusy(true);
            try {
              await onSave(h!, m!);
            } finally {
              setBusy(false);
            }
          }}
          className="border border-ink bg-ink px-2 py-1 text-xs text-white"
        >
          Bewaren
        </button>
      )}
    </span>
  );
}

function PlanningPage() {
  const qc = useQueryClient();
  const fetchPlanning = useServerFn(getPlanning);
  const create = useServerFn(createPlanningJobs);
  const update = useServerFn(updatePlanningJob);
  const startTest = useServerFn(startPlanningTest);
  const deleteTest = useServerFn(deletePlanningTest);
  const renew = useServerFn(renewPlanningToken);
  const [message, setMessage] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const q = useQuery({
    queryKey: ["pms", "planning"],
    queryFn: () => fetchPlanning({ data: {} }) as Promise<PlanningView>,
    staleTime: 60_000,
  });
  const v = q.data;

  async function act(fn: () => Promise<string>) {
    setBusy(true);
    setMessage(null);
    try {
      setMessage(await fn());
      await qc.invalidateQueries({ queryKey: ["pms", "planning"] });
    } catch (e) {
      setMessage(e instanceof Error ? e.message : String(e));
    } finally {
      setBusy(false);
    }
  }

  const missing = v?.rows.filter((r) => !r.job).length ?? 0;
  const testRun = v?.test
    ? v.testRuns.find((r) => Date.parse(r.createdAt) >= Date.parse(v.test!.createdAt))
    : undefined;

  return (
    <div className="wrap py-8 md:py-12">
      <p className="label text-gold-ink">Automatisering</p>
      <h1 className="mt-2 text-4xl font-light tracking-[-0.03em] md:text-5xl">Planning</h1>
      <p className="mt-2 max-w-2xl text-sm text-muted-foreground">
        De nachtelijke taken starten op de minuut via cron-job.org, dat GitHub de opdracht geeft.
        Hieronder zie je per taak het uur en het echte resultaat in GitHub. De oude planning van
        GitHub blijft als reserve, maar doet overdag niets (nachtslot).
      </p>

      {q.isLoading && <p className="mt-6 text-sm text-muted-foreground">Laden…</p>}
      {q.error && <p className="mt-6 text-sm text-red-700">{(q.error as Error).message}</p>}

      {v && (
        <>
          {(!v.configured.cronKey || !v.configured.ghToken) && (
            <p className="mt-6 border border-line bg-white p-4 text-sm">
              Nog niet ingesteld. Ontbreekt in AI Studio → Cloud → Secrets:{" "}
              {[
                !v.configured.cronKey && "CRONJOB_API_KEY",
                !v.configured.ghToken && "CRONJOB_GITHUB_TOKEN",
              ]
                .filter(Boolean)
                .join(" en ")}
              . Zie docs/planning.md.
            </p>
          )}
          {v.tokenWarning && (
            <p className="mt-6 border border-red-700 bg-white p-4 text-sm text-red-700">
              {(v.tokenDaysLeft ?? 0) < 0
                ? "De GitHub-sleutel is verlopen: de nachtelijke taken starten niet meer."
                : `De GitHub-sleutel vervalt over ${v.tokenDaysLeft} dagen.`}{" "}
              Maak een nieuwe aan (docs/planning.md, stap 1), vervang CRONJOB_GITHUB_TOKEN in AI
              Studio, klik Publish en daarna hier op "Sleutel bijwerken".
            </p>
          )}
          {v.error && <p className="mt-4 text-sm text-red-700">{v.error}</p>}
          {message && <p className="mt-4 text-sm">{message}</p>}

          <div className="mt-6 grid gap-3 text-sm sm:grid-cols-3">
            <div className="border border-line bg-white p-4">
              <p className="text-xs text-muted-foreground">Oproepen cron-job.org vandaag</p>
              <p className="mt-1 text-2xl font-light">
                {v.callsToday} / {v.callLimit}
              </p>
              <p className="text-xs text-muted-foreground">
                gratis plan: 100 per dag, rest is reserve
              </p>
            </div>
            <div className="border border-line bg-white p-4">
              <p className="text-xs text-muted-foreground">Lijst cron-job.org bijgewerkt</p>
              <p className="mt-1 text-lg">{ago(v.jobsFetchedAt)}</p>
              <p className="text-xs text-muted-foreground">
                hoogstens om de {v.cacheMinutes} minuten
              </p>
            </div>
            <div className="border border-line bg-white p-4">
              <p className="text-xs text-muted-foreground">GitHub-sleutel vervalt</p>
              <p className={`mt-1 text-lg ${v.tokenWarning ? "text-red-700" : ""}`}>
                {v.tokenExpires
                  ? new Date(v.tokenExpires).toLocaleDateString("nl-BE", {
                      timeZone: "Europe/Brussels",
                      day: "numeric",
                      month: "long",
                      year: "numeric",
                    })
                  : "geen vervaldatum"}
              </p>
              <p className="text-xs text-muted-foreground">
                {v.tokenExpires
                  ? `nog ${v.tokenDaysLeft} dagen; tijdig vernieuwen, dan "Sleutel bijwerken"`
                  : 'nieuwe sleutel nodig? Vervang ze in AI Studio, dan "Sleutel bijwerken"'}
              </p>
            </div>
          </div>

          <section className="mt-8 border border-line bg-white">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-line px-4 py-3">
              <h2 className="font-medium">Taken</h2>
              <div className="flex gap-2 text-sm">
                {missing > 0 && (
                  <button
                    type="button"
                    disabled={busy || !v.configured.cronKey || !v.configured.ghToken}
                    onClick={() =>
                      act(async () => {
                        const r = await create();
                        return `Aangemaakt: ${r.created.join(", ") || "niets"}.${r.left ? ` Nog ${r.left}: klik over een minuut opnieuw (cron-job.org laat 5 per minuut toe).` : ""}`;
                      })
                    }
                    className="border border-ink bg-ink px-3 py-1.5 text-white disabled:opacity-40"
                  >
                    Ontbrekende taken aanmaken ({missing})
                  </button>
                )}
                <button
                  type="button"
                  disabled={busy || !v.configured.ghToken}
                  onClick={() =>
                    act(async () => `Nieuwe sleutel gezet in ${(await renew()).jobs} taken.`)
                  }
                  className="border border-line px-3 py-1.5"
                >
                  Sleutel bijwerken
                </button>
              </div>
            </div>
            <table className="w-full text-sm">
              <thead className="text-left text-xs text-muted-foreground">
                <tr>
                  <th className="px-4 py-2">Taak</th>
                  <th className="px-2 py-2">Wanneer</th>
                  <th className="px-2 py-2">Uur (Brussel)</th>
                  <th className="px-2 py-2">Aan</th>
                  <th className="px-2 py-2">cron-job.org</th>
                  <th className="px-4 py-2">Resultaat in GitHub</th>
                </tr>
              </thead>
              <tbody>
                {v.rows.map((r) => (
                  <tr key={r.key} className="border-t border-line align-top">
                    <td className="px-4 py-2">{r.label}</td>
                    <td className="px-2 py-2 text-muted-foreground">{r.when}</td>
                    <td className="px-2 py-2">
                      {r.job ? (
                        <TimeEditor
                          row={r}
                          onSave={(h, m) =>
                            act(async () => {
                              await update({ data: { jobId: r.job!.jobId, hour: h, minute: m } });
                              return `${r.label}: nieuw uur bewaard.`;
                            })
                          }
                        />
                      ) : (
                        <span className="text-muted-foreground">
                          {r.defaultTime} (nog niet aangemaakt)
                        </span>
                      )}
                    </td>
                    <td className="px-2 py-2">
                      {r.job && (
                        <input
                          type="checkbox"
                          checked={r.job.enabled}
                          disabled={busy}
                          aria-label={`${r.label} aan of uit`}
                          onChange={(e) =>
                            act(async () => {
                              await update({
                                data: { jobId: r.job!.jobId, enabled: e.target.checked },
                              });
                              return `${r.label}: ${e.target.checked ? "aangezet" : "uitgezet"}.`;
                            })
                          }
                        />
                      )}
                    </td>
                    <td className="px-2 py-2 text-xs text-muted-foreground">
                      {r.job ? (
                        <>
                          laatst: {when(r.job.lastExecution)} (
                          {STATUS[r.job.lastStatus] ?? r.job.lastStatus})
                          <br />
                          volgende: {when(r.job.nextExecution)}
                        </>
                      ) : (
                        "–"
                      )}
                    </td>
                    <td className="px-4 py-2">
                      <RunBadge run={r.runs[0]} />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
            <p className="border-t border-line px-4 py-2 text-xs text-muted-foreground">
              "Resultaat in GitHub" toont de laatste run die via de klok of met de hand gestart werd
              (bijgewerkt {ago(v.runsFetchedAt)}). Klik erop voor het logboek in GitHub.
            </p>
          </section>
          <Fold title="Proef: komt de sleutel aan bij GitHub?" hint="technische controle">
            <section className="border border-line bg-white">
              <h2 className="border-b border-line px-4 py-3 font-medium">
                Proef: komt de sleutel aan bij GitHub?
              </h2>
              <div className="px-4 py-3 text-sm">
                {!v.test && (
                  <button
                    type="button"
                    disabled={busy || !v.configured.cronKey || !v.configured.ghToken}
                    onClick={() =>
                      act(
                        async () =>
                          `Proef ingepland om ${(await startTest()).at}. Kijk 3 minuten later opnieuw (knop "GitHub opnieuw lezen").`,
                      )
                    }
                    className="border border-ink bg-ink px-3 py-1.5 text-white disabled:opacity-40"
                  >
                    Proef starten
                  </button>
                )}
                {v.test && (
                  <div className="space-y-2">
                    <p>
                      Proef ingepland om {v.test.at}. Resultaat in GitHub:{" "}
                      {testRun ? (
                        <RunBadge run={testRun} />
                      ) : (
                        <span className="text-muted-foreground">
                          nog geen run (wacht tot na {v.test.at})
                        </span>
                      )}
                    </p>
                    <p className="text-xs text-muted-foreground">
                      Een run "gelukt" betekent: cron-job.org stuurt de sleutel correct door. Geen
                      run enkele minuten na {v.test.at}: dan weigert GitHub, zie docs/planning.md.
                    </p>
                    <div className="flex gap-2">
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() =>
                          act(async () => {
                            // fetchQuery would return the cached view (staleTime) without
                            // calling the server, so the button seemed to do nothing.
                            const fresh = (await fetchPlanning({
                              data: { refreshRuns: true },
                            })) as PlanningView;
                            qc.setQueryData(["pms", "planning"], fresh);
                            return "GitHub opnieuw gelezen.";
                          })
                        }
                        className="border border-line px-3 py-1.5"
                      >
                        GitHub opnieuw lezen
                      </button>
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() =>
                          act(async () => {
                            await deleteTest();
                            return "Proeftaak verwijderd.";
                          })
                        }
                        className="border border-line px-3 py-1.5"
                      >
                        Proeftaak verwijderen
                      </button>
                    </div>
                    {busy && <p className="text-xs text-muted-foreground">Bezig…</p>}
                    {!busy && message && <p className="text-xs">{message}</p>}
                  </div>
                )}
              </div>
            </section>
          </Fold>
        </>
      )}
    </div>
  );
}
