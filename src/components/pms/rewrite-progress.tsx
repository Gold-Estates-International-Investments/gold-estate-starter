import { useQuery } from "@tanstack/react-query";
import { Link } from "@tanstack/react-router";
import { Loader2 } from "lucide-react";
import { useEffect, useRef, useState } from "react";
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

/** Latest rewrite progress, reported every 15 seconds by scripts/pms-import/rewrite.mjs. */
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
    refetchInterval: 10_000,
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
  return Math.max(2, Math.min(95, ((p.succeeded + p.errored) / p.requests) * 95));
}

/**
 * Progress that keeps moving between two reports. A batch often reports nothing for minutes
 * and then delivers in big blocks, so until the first texts arrive the bar follows an
 * estimate over time (slowing down, never past 40%). After that it follows the real count
 * and moves on at the pace so far, at most a small step ahead of it.
 */
export function livePercent(p: RewriteProgress, now: number) {
  const real = percent(p);
  if (!isRunning(p) || !p.requests) return real;
  if (p.phase !== "processing" && p.phase !== "submitted") return real;
  const since = Math.max(0, now - new Date(p.started_at).getTime());
  const byTime = 2 + 38 * (1 - Math.exp(-since / (6 * 60_000)));
  const done = p.succeeded + p.errored;
  if (done === 0) return byTime;
  const elapsed = Math.max(1, new Date(p.updated_at).getTime() - new Date(p.started_at).getTime());
  const extra = (done / elapsed) * Math.max(0, now - new Date(p.updated_at).getTime());
  const capped = Math.min(extra, Math.max(1, p.requests * 0.04));
  return Math.min(95, Math.max(real, ((done + capped) / p.requests) * 95));
}

/** The bar never moves backwards while one batch runs (estimate → first real count). */
function useMonotonic(value: number, key: string | null | undefined) {
  const ref = useRef<{ key: string | null | undefined; max: number }>({ key, max: value });
  if (ref.current.key !== key) ref.current = { key, max: value };
  ref.current.max = Math.max(ref.current.max, value);
  return ref.current.max;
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
  const pct = useMonotonic(
    p ? Math.round(livePercent(p, now) * 10) / 10 : 0,
    p ? (p.batch_id ?? p.started_at) : null,
  );
  if (!p) return null;
  const running = isRunning(p);
  // Nothing running: no progress bar, only one quiet line about the last run.
  if (!running) {
    const when = new Date(p.updated_at).toLocaleString("nl-BE", {
      day: "numeric",
      month: "short",
      hour: "2-digit",
      minute: "2-digit",
    });
    const ok = p.phase === "done";
    return (
      <p className="mt-8 text-sm text-muted-foreground">
        Er loopt nu geen herschrijving. Laatste run: {when} —{" "}
        {ok ? `${p.succeeded.toLocaleString("nl-BE")} teksten klaar.` : (p.message ?? "mislukt.")}
      </p>
    );
  }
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
            className={`h-full bg-gold transition-[width] duration-1000 ease-linear ${running ? "pms-progress-live" : ""}`}
            style={{ width: `${pct}%` }}
          />
        </div>
        <span className="num w-14 text-right text-sm font-semibold">{Math.floor(pct)}%</span>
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
          {done === 0 &&
            "Claude levert de teksten in blokken; tot de eerste binnen zijn, is de balk een schatting. "}
          Laatste meting {duration(now - new Date(p.updated_at).getTime())} geleden. Er wordt elke
          15 seconden gemeten; tussendoor schuift de balk mee op het huidige tempo.
        </p>
      )}
    </section>
  );
}

/**
 * Round indicator in the header while a rewrite runs (like a phone's battery ring): a gold
 * arc fills up with the progress, the number sits in the middle and a faint sweep turns
 * around it so you always see it working. Hover or focus shows a short summary; a click
 * opens the Teksten page.
 */
export function RewriteIndicator() {
  const { data: p } = useRewriteProgress();
  const now = useNow(1000);
  const pct = useMonotonic(p ? livePercent(p, now) : 0, p ? (p.batch_id ?? p.started_at) : null);
  if (!p || !isRunning(p)) return null;
  const done = p.succeeded + p.errored;
  const elapsed = now - new Date(p.started_at).getTime();
  const eta = done > 0 && p.requests > done ? (elapsed / done) * (p.requests - done) : null;
  const R = 15;
  const C = 2 * Math.PI * R;
  const summary = [
    `Teksten herschrijven: ${Math.floor(pct)}%`,
    PHASE[p.phase],
    `${p.homes.toLocaleString("nl-BE")} panden · ${done} / ${p.requests} klaar`,
    eta != null ? `Nog ongeveer ${duration(eta)}` : `Bezig sinds ${duration(elapsed)}`,
  ];
  return (
    <Link
      to="/pms-admin/panden/teksten"
      className="tool pms-ring-tool"
      aria-label={summary.join(". ")}
    >
      <span className="pms-ring" aria-hidden="true">
        <svg viewBox="0 0 40 40" width="40" height="40">
          <circle className="pms-ring-track" cx="20" cy="20" r={R} />
          <circle
            className="pms-ring-sweep"
            cx="20"
            cy="20"
            r={R}
            strokeDasharray={`${C * 0.18} ${C}`}
          />
          <circle
            className="pms-ring-fill"
            cx="20"
            cy="20"
            r={R}
            strokeDasharray={`${(C * pct) / 100} ${C}`}
          />
        </svg>
        <span className="pms-ring-num num">{Math.floor(pct)}</span>
      </span>
      <span className="pms-ring-tip" role="tooltip">
        <strong>{summary[0]}</strong>
        {summary.slice(1).map((l) => (
          <span key={l}>{l}</span>
        ))}
        <em>Klik voor details</em>
      </span>
    </Link>
  );
}
