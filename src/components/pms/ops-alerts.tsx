import { useQuery } from "@tanstack/react-query";
import { getOpsAlerts } from "@/lib/pms/content-plan.functions";

/**
 * Top of every PMS page: open problems (a scheduled task failed, no approved article planned
 * within 10 days). src/lib/pms/alerts.server.ts; the same problem is mailed at most once a day.
 */
export function OpsAlerts() {
  const q = useQuery({
    queryKey: ["pms", "ops-alerts"],
    queryFn: () => getOpsAlerts(),
    staleTime: 5 * 60_000,
    refetchInterval: 15 * 60_000,
  });
  const items = q.data ?? [];
  if (!items.length) return null;
  return (
    <div role="status" className="border-b border-red-200 bg-red-50 text-sm text-red-900">
      <ul className="wrap divide-y divide-red-100">
        {items.map((a) => (
          <li key={a.key} className="flex flex-wrap items-baseline gap-x-3 py-2">
            <strong className="font-semibold">{a.title}</strong>
            <span className="text-red-800">{a.detail}</span>
            {a.url && (
              <a
                href={a.url}
                className="underline underline-offset-2"
                {...(a.url.startsWith("http") && !a.url.includes("/pms-admin")
                  ? { target: "_blank", rel: "noreferrer" }
                  : {})}
              >
                Bekijken
              </a>
            )}
            <span className="ml-auto text-xs text-red-700">
              sinds{" "}
              {new Date(a.first_at).toLocaleString("nl-BE", {
                dateStyle: "short",
                timeStyle: "short",
              })}
            </span>
          </li>
        ))}
      </ul>
    </div>
  );
}
