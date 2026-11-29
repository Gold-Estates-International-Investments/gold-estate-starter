import { useQuery } from "@tanstack/react-query";
import { db } from "@/lib/pms/db";

/**
 * PMS → Blog: what refreshing an article brought (db/pms/080): Google clicks, impressions and
 * position 28 days before and after, and the requests and property alerts sent from it since.
 */
interface Effect {
  post_id: number;
  refreshed_at: string;
  clicks_before: number;
  clicks_after: number;
  impressions_before: number;
  impressions_after: number;
  position_before: number | null;
  position_after: number | null;
  leads_after: number;
  alerts_after: number;
}

export function RefreshEffectPanel() {
  const q = useQuery({
    queryKey: ["pms", "refresh-effect"],
    queryFn: async () => {
      const r = await db.rpc("blog_refresh_effect" as never, { _days: 28 } as never);
      if (r.error) return null;
      return (r.data ?? []) as Effect[];
    },
  });
  const titles = useQuery({
    queryKey: ["pms", "refresh-effect-titles", (q.data ?? []).map((e) => e.post_id).join(",")],
    enabled: !!q.data?.length,
    queryFn: async () => {
      const r = await db
        .from("blog_post_translations")
        .select("post_id, locale, title")
        .in(
          "post_id",
          (q.data ?? []).map((e) => e.post_id),
        );
      const m = new Map<number, string>();
      for (const t of (r.data ?? []) as Array<{ post_id: number; locale: string; title: string }>)
        if (!m.has(t.post_id) || t.locale === "nl") m.set(t.post_id, t.title);
      return m;
    },
  });
  if (!q.data?.length) return null;
  const pos = (n: number | null) => (n == null ? "–" : n.toFixed(1));
  const diff = (a: number, b: number) => (b - a > 0 ? `+${b - a}` : String(b - a));
  return (
    <section className="mt-6 border border-line bg-white">
      <div className="border-b border-line px-4 py-3">
        <h2 className="font-medium">Effect van de vernieuwing</h2>
        <p className="text-xs text-muted-foreground">
          Google (Search Console) 28 dagen vóór en na de vernieuwing, en de aanvragen en
          woningalerts vanuit het artikel sindsdien. Search Console loopt 2 à 3 dagen achter.
        </p>
      </div>
      <div className="overflow-x-auto">
        <table className="w-full min-w-[760px] text-sm">
          <thead className="text-left text-xs text-muted-foreground">
            <tr className="border-b border-line">
              <th className="px-3 py-2 font-medium">Artikel</th>
              <th className="px-3 py-2 font-medium">Vernieuwd</th>
              <th className="px-3 py-2 text-right font-medium">Klikken</th>
              <th className="px-3 py-2 text-right font-medium">Vertoningen</th>
              <th className="px-3 py-2 text-right font-medium">Positie</th>
              <th className="px-3 py-2 text-right font-medium">Aanvragen</th>
              <th className="px-3 py-2 text-right font-medium">Alerts</th>
            </tr>
          </thead>
          <tbody>
            {q.data.slice(0, 60).map((e) => (
              <tr key={e.post_id} className="border-b border-line last:border-0">
                <td className="max-w-sm px-3 py-2">
                  {titles.data?.get(e.post_id) ?? `#${e.post_id}`}
                </td>
                <td className="px-3 py-2 text-xs">
                  {new Date(e.refreshed_at).toLocaleDateString("nl-BE")}
                </td>
                <td className="px-3 py-2 text-right tabular-nums">
                  {e.clicks_before} → {e.clicks_after} ({diff(e.clicks_before, e.clicks_after)})
                </td>
                <td className="px-3 py-2 text-right tabular-nums">
                  {e.impressions_before} → {e.impressions_after}
                </td>
                <td className="px-3 py-2 text-right tabular-nums">
                  {pos(e.position_before)} → {pos(e.position_after)}
                </td>
                <td className="px-3 py-2 text-right tabular-nums">{e.leads_after}</td>
                <td className="px-3 py-2 text-right tabular-nums">{e.alerts_after}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </section>
  );
}
