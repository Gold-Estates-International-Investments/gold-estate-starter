import { useQuery } from "@tanstack/react-query";
import { Link } from "@tanstack/react-router";
import { Loader2, Sparkles } from "lucide-react";
import { useEffect, useState } from "react";
import { db } from "@/lib/pms/db";

export interface RewriteProgress {
  batch_id: string | null;
  phase: "submitted" | "processing" | "saving" | "done" | "failed";
  homes: number;
  requests: number;
  succeeded: number;
  errored: number;
  saved: number;
  started_at: string;
  updated_at: string;
  message: string | null;
}

/** Latest rewrite progress, reported every minute by scripts/pms-import/rewrite.mjs. */
export function useRewriteProgress() {
  return useQuery({
    queryKey: ["pms", "rewrite-progress"],
    queryFn: async () => {
      const { data, error } = await db
        .from("pms_settings")
        .select("value")
        .eq("key", "rewrite_progress")
        .maybeSingle();
      if (error) throw error;
      return (data?.value ?? null) as RewriteProgress | null;
    },
    refetchInterval: 20_000,
    refetchIntervalInBackground: true,
  });
}

/** Running = not finished and reported within the last 3 hours. */
export function isRunning(p: RewriteProgress | null | undefined) {
  if (!p || p.phase === "done" || p.phase === "failed") return false;
  return Date.now() - new Date(p.updated_at).getTime() < 3 * 3600_000;
}

export function percent(p: RewriteProgress) {
  if (p.phase === "done") return 100;
  if (p.phase === "saving") return 97;
  if (!p.requests) return 2;
  return Math.max(2, Math.min(95, Math.round(((p.succeeded + p.errored) / p.requests) * 95)));
}

function useNow(ms = 1000) {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), ms);
    return () => clearInterval(t);
  }, [ms]);
  return now;
}

function duration(ms: number) {
  const m = Math.max(0, Math.round(ms / 60000));
  if (m < 1) return "minder dan een minuut";
  if (m < 60) return `${m} min`;
  return `${Math.floor(m / 60)} u ${m % 60} min`;
}

const PHASE: Record<RewriteProgress["phase"], string> = {
  submitted: "Verstuurd naar Claude, wacht op start",
  processing: "Claude schrijft de teksten",
  saving: "Teksten worden opgeslagen",
  done: "Klaar",
  failed: "Mislukt",
};

/** Big progress card for the Teksten page. */
export function RewriteProgressCard() {
  const { data: p } = useRewriteProgress();
  const now = useNow();
  if (!p) return null;
  const running = isRunning(p);
  const pct = percent(p);
  const elapsed = now - new Date(p.started_at).getTime();
  const done = p.succeeded + p.errored;
  // Rough estimate from the pace so far (batches speed up and slow down; it is a guide).
  const eta =
    running && done > 0 && p.requests > done ? (elapsed / done) * (p.requests - done) : null;

  return (
    <section className="mt-8 bg-white p-5" aria-live="polite">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <h2 className="label text-gold-ink">{running ? "Bezig" : "Laatste herschrijving"}</h2>
        <span className="text-xs text-muted-foreground">
          {running ? "Loopt op de achtergrond door, ook als je deze pagina sluit." : p.message}
        </span>
      </div>
      <div className="mt-3 flex items-center gap-3">
        <div className="relative h-3 flex-1 overflow-hidden bg-paper">
          <div
            className={`h-full bg-gold transition-[width] duration-1000 ${running ? "pms-progress-live" : ""}`}
            style={{ width: `${pct}%` }}
          />
        </div>
        <span className="num w-12 text-right text-sm font-semibold">{pct}%</span>
      </div>
      <div className="mt-3 grid gap-2 text-sm sm:grid-cols-4">
        <div>
          <div className="text-xs text-muted-foreground">Status</div>
          <div className="flex items-center gap-1.5">
            {running && <Loader2 className="size-3.5 animate-spin text-gold-ink" />}
            {PHASE[p.phase]}
          </div>
        </div>
        <div>
          <div className="text-xs text-muted-foreground">Panden</div>
          <div className="num">{p.homes.toLocaleString("nl-BE")}</div>
        </div>
        <div>
          <div className="text-xs text-muted-foreground">Teksten klaar</div>
          <div className="num">
            {done.toLocaleString("nl-BE")} / {p.requests.toLocaleString("nl-BE")}
            {p.errored ? ` (${p.errored} fout)` : ""}
          </div>
        </div>
        <div>
          <div className="text-xs text-muted-foreground">
            {running ? "Bezig sinds / nog ongeveer" : "Duur"}
          </div>
          <div>
            {duration(
              running
                ? elapsed
                : new Date(p.updated_at).getTime() - new Date(p.started_at).getTime(),
            )}
            {eta != null ? ` · ${duration(eta)}` : ""}
          </div>
        </div>
      </div>
      {running && (
        <p className="mt-3 text-xs text-muted-foreground">
          Bijgewerkt {duration(now - new Date(p.updated_at).getTime())} geleden. De stand wordt elke
          minuut ververst.
        </p>
      )}
    </section>
  );
}

/** Small pill in the header bar while a rewrite runs; links to the Teksten page. */
export function RewriteIndicator() {
  const { data: p } = useRewriteProgress();
  if (!isRunning(p)) return null;
  return (
    <Link
      to="/pms-admin/panden/teksten"
      className="pms-indicator"
      title="Teksten worden herschreven. Klik voor de voortgang."
    >
      <Sparkles className="size-3.5 animate-pulse" aria-hidden="true" />
      <span className="hidden sm:inline">Teksten</span>
      <span className="num">{percent(p!)}%</span>
    </Link>
  );
}
