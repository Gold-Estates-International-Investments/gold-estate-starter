import { useRouterState } from "@tanstack/react-router";
import { useEffect, useState } from "react";

/**
 * Admins only: "langste databankvraag op deze pagina", from the browser's own timing of the
 * requests to the database (and to the site's server functions, which ask the database).
 * Green under 0.2 s, orange under 1 s, red above. Starts again on every page.
 */
export function DbMeter() {
  const pathname = useRouterState({ select: (s) => s.location.pathname });
  const [worst, setWorst] = useState<{ ms: number; what: string; n: number } | null>(null);

  useEffect(() => {
    if (typeof PerformanceObserver === "undefined") return;
    setWorst(null);
    const since = performance.now();
    const db = (import.meta.env["VITE_SUPABASE_URL"] as string | undefined) ?? "";
    const label = (url: string) => {
      const u = new URL(url);
      if (u.pathname.startsWith("/_serverFn")) return "serverfunctie";
      return u.pathname.replace(/^\/rest\/v1\/(rpc\/)?/, "").split("/")[0] || u.pathname;
    };
    const look = (list: PerformanceEntryList) => {
      for (const e of list as PerformanceResourceTiming[]) {
        if (e.startTime < since) continue;
        const isDb = (db && e.name.startsWith(`${db}/rest/`)) || e.name.includes("/_serverFn/");
        if (!isDb) continue;
        setWorst((w) => {
          const n = (w?.n ?? 0) + 1;
          return !w || e.duration > w.ms ? { ms: e.duration, what: label(e.name), n } : { ...w, n };
        });
      }
    };
    const obs = new PerformanceObserver((l) => look(l.getEntries()));
    obs.observe({ type: "resource", buffered: false });
    return () => obs.disconnect();
  }, [pathname]);

  if (!worst) return null;
  const s = worst.ms / 1000;
  const color = worst.ms < 200 ? "#2e7d4f" : worst.ms < 1000 ? "#b26a00" : "#b3261e";
  return (
    <div
      className="fixed bottom-3 left-3 z-50 lg:left-auto lg:right-3 border border-line bg-white px-3 py-1.5 text-xs shadow-sm"
      title={`${worst.n} databankvragen op deze pagina`}
      role="status"
    >
      <span
        aria-hidden="true"
        className="mr-2 inline-block size-2 rounded-full align-middle"
        style={{ background: color }}
      />
      Langste databankvraag: {s.toLocaleString("nl-BE", { maximumFractionDigits: 2 })} s ·{" "}
      {worst.what} · {worst.n}×
    </div>
  );
}
