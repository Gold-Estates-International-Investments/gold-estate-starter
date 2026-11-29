import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { ExternalLink } from "lucide-react";
import { usePmsAuth } from "@/lib/pms/auth";
import { db } from "@/lib/pms/db";
import { SchemaHint } from "@/lib/pms/schema-hint";
import { getSocialAccounts } from "@/lib/pms/security.functions";

/**
 * PMS → SEO & Content → Social: what the social planner (db/pms/073) planned and sent to
 * HighLevel, per channel, with the text and any error. Changes to a post are made in HighLevel's
 * Social Planner itself.
 */
interface Row {
  id: number;
  channel: string;
  kind: string;
  title: string | null;
  text: string;
  link: string | null;
  images: string[];
  scheduled_at: string;
  status: string;
  error: string | null;
}
const CH: Record<string, string> = {
  facebook: "Facebook",
  instagram: "Instagram",
  linkedin: "LinkedIn",
  google: "Google Business",
};
const KIND: Record<string, string> = {
  article: "Artikel",
  guide: "Gids",
  property: "Woning",
  carousel: "Carrousel",
};
const STATUS: Record<string, string> = {
  gepland: "Gepland",
  verstuurd: "Naar HighLevel",
  mislukt: "Mislukt",
  geannuleerd: "Geannuleerd",
};

/** Which of the accounts connected in HighLevel the planner posts to (pms_settings "social_accounts"). */
function AccountChoice() {
  const auth = usePmsAuth();
  const qc = useQueryClient();
  const fetchAccounts = useServerFn(getSocialAccounts);
  const accounts = useQuery({
    queryKey: ["pms", "social-accounts"],
    queryFn: () => fetchAccounts(),
  });
  const chosen = useQuery({
    queryKey: ["pms", "social-chosen"],
    queryFn: async () => {
      const r = await db
        .from("pms_settings")
        .select("value")
        .eq("key", "social_accounts")
        .maybeSingle();
      if (r.error) throw r.error;
      const ids = (r.data as { value?: { ids?: string[] } } | null)?.value?.ids;
      return new Set(Array.isArray(ids) ? ids : []);
    },
  });
  const save = useMutation({
    mutationFn: async (ids: string[]) => {
      const r = await db
        .from("pms_settings")
        .upsert({ key: "social_accounts", value: { ids }, updated_at: new Date().toISOString() });
      if (r.error) throw r.error;
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: ["pms", "social-chosen"] }),
  });
  const list = accounts.data?.accounts ?? [];
  const set = chosen.data ?? new Set<string>();
  const toggle = (id: string, on: boolean) => {
    const next = new Set(set);
    if (on) next.add(id);
    else next.delete(id);
    save.mutate([...next]);
  };
  return (
    <section className="border border-line bg-white p-4">
      <h3 className="font-medium">Op welke pagina's posten we?</h3>
      <p className="mt-1 max-w-3xl text-xs text-muted-foreground">
        Dit zijn de accounts die in HighLevel gekoppeld zijn. De planning post alleen naar de
        pagina's die je hier aanvinkt. Een verlopen account (rood) moet je in HighLevel opnieuw
        koppelen (Marketing → Social Planner). Geen Google Business in de lijst? Koppel het daar
        eerst.
      </p>
      {accounts.data && !accounts.data.ok && (
        <p className="mt-2 text-sm text-[#b3261e]">HighLevel: {accounts.data.error}</p>
      )}
      {accounts.isLoading && <p className="mt-2 text-sm text-muted-foreground">Laden…</p>}
      <div className="mt-3 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {(["facebook", "instagram", "linkedin", "google"] as const).map((pf) => (
          <div key={pf}>
            <div className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
              {CH[pf]}
            </div>
            <ul className="mt-1 space-y-1">
              {list
                .filter((a) => a.platform === pf)
                .map((a) => (
                  <li key={a.id}>
                    <label
                      className={`flex items-start gap-2 text-sm ${a.isExpired ? "text-[#b3261e]" : ""}`}
                    >
                      <input
                        type="checkbox"
                        className="mt-1"
                        checked={set.has(a.id)}
                        disabled={!auth.isEditor || save.isPending}
                        onChange={(e) => toggle(a.id, e.target.checked)}
                      />
                      <span>
                        {a.name}
                        {a.isExpired ? " (verlopen)" : ""}
                      </span>
                    </label>
                  </li>
                ))}
              {!accounts.isLoading && !list.some((a) => a.platform === pf) && (
                <li className="text-xs text-muted-foreground">Niet gekoppeld</li>
              )}
            </ul>
          </div>
        ))}
      </div>
      {save.error && <p className="mt-2 text-sm text-[#b3261e]">{String(save.error as Error)}</p>}
    </section>
  );
}

/** Visits and leads per post, and the best times per channel so far (db/pms/074). */
function useStats() {
  return useQuery({
    queryKey: ["pms", "social-stats"],
    queryFn: async () => {
      const r = await db.rpc("social_stats" as never, { _days: 120 } as never);
      if (r.error) return [] as Stat[];
      return (r.data ?? []) as Stat[];
    },
  });
}
interface Stat {
  id: number;
  channel: string;
  scheduled_at: string;
  clicks: number;
  leads: number;
}

function BestTimes({ stats }: { stats: Stat[] }) {
  const key = (iso: string) =>
    new Date(iso).toLocaleString("nl-BE", {
      weekday: "long",
      hour: "2-digit",
      minute: "2-digit",
      timeZone: "Europe/Brussels",
    });
  const per = new Map<string, Map<string, { n: number; v: number }>>();
  for (const s of stats) {
    const m = per.get(s.channel) ?? new Map();
    const k = key(s.scheduled_at);
    const cur = m.get(k) ?? { n: 0, v: 0 };
    m.set(k, { n: cur.n + 1, v: cur.v + s.clicks + 25 * s.leads });
    per.set(s.channel, m);
  }
  if (!per.size) return null;
  return (
    <section className="border border-line bg-white p-4">
      <h3 className="font-medium">Beste momenten tot nu toe</h3>
      <p className="mt-1 max-w-3xl text-xs text-muted-foreground">
        Per kanaal de dagen en uren met het meeste resultaat per bericht (bezoekers op de site + 25
        × aanvragen). De planning gebruikt dit elke nacht en probeert wekelijks ook een ander moment
        uit, zodat ze blijft bijleren.
      </p>
      <div className="mt-3 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {[...per.entries()].map(([ch, m]) => (
          <div key={ch}>
            <div className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
              {CH[ch] ?? ch}
            </div>
            <ol className="mt-1 space-y-0.5 text-sm">
              {[...m.entries()]
                .map(([k, x]) => ({ k, avg: x.v / x.n, n: x.n }))
                .sort((a, b) => b.avg - a.avg)
                .slice(0, 3)
                .map((x) => (
                  <li key={x.k}>
                    {x.k} · {x.avg.toFixed(1)} per bericht ({x.n}×)
                  </li>
                ))}
            </ol>
          </div>
        ))}
      </div>
    </section>
  );
}

export function SocialPanel() {
  const stats = useStats();
  const byId = new Map((stats.data ?? []).map((s) => [s.id, s]));
  const list = useQuery({
    queryKey: ["pms", "social"],
    queryFn: async () => {
      const r = await db
        .from("social_posts")
        .select("id, channel, kind, title, text, link, images, scheduled_at, status, error")
        .gte("scheduled_at", new Date(Date.now() - 30 * 864e5).toISOString())
        .order("scheduled_at", { ascending: false })
        .limit(200);
      if (r.error) throw r.error;
      return (r.data ?? []) as Row[];
    },
  });
  if (list.error) return <SchemaHint error={list.error} />;
  const rows = list.data ?? [];
  const fmt = (iso: string) =>
    new Date(iso).toLocaleString("nl-BE", {
      weekday: "short",
      day: "numeric",
      month: "short",
      hour: "2-digit",
      minute: "2-digit",
      timeZone: "Europe/Brussels",
    });
  return (
    <div className="mt-4 space-y-3">
      <p className="max-w-3xl text-xs text-muted-foreground">
        Elke nacht plant de site de berichten voor de komende 7 dagen: Facebook en Instagram 4 keer
        per week, LinkedIn 2 keer (om de week een carrousel met woningen), Google Business 1 keer.
        Ze staan daarna in de Social Planner van HighLevel, die ze publiceert. Een bericht aanpassen
        of schrappen doe je daar.
      </p>
      <AccountChoice />
      <BestTimes stats={stats.data ?? []} />
      <div className="overflow-x-auto bg-white">
        <table className="w-full min-w-[820px] text-sm">
          <thead className="text-left text-xs text-muted-foreground">
            <tr className="border-b border-line">
              <th className="px-3 py-2 font-medium">Wanneer</th>
              <th className="px-3 py-2 font-medium">Kanaal</th>
              <th className="px-3 py-2 font-medium">Wat</th>
              <th className="px-3 py-2 font-medium">Tekst</th>
              <th className="px-3 py-2 font-medium">Status</th>
              <th className="px-3 py-2 text-right font-medium">Bezoekers</th>
              <th className="px-3 py-2 text-right font-medium">Aanvragen</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((r) => (
              <tr key={r.id} className="border-b border-line align-top last:border-0">
                <td className="whitespace-nowrap px-3 py-2 text-xs">{fmt(r.scheduled_at)}</td>
                <td className="px-3 py-2 text-xs">{CH[r.channel] ?? r.channel}</td>
                <td className="max-w-[220px] px-3 py-2 text-xs">
                  <div className="text-muted-foreground">{KIND[r.kind] ?? r.kind}</div>
                  {r.link ? (
                    <a
                      href={r.link}
                      target="_blank"
                      rel="noopener"
                      className="inline-flex items-center gap-1 hover:underline"
                    >
                      {r.title} <ExternalLink className="size-3" />
                    </a>
                  ) : (
                    r.title
                  )}
                </td>
                <td className="max-w-[420px] whitespace-pre-line px-3 py-2 text-xs">
                  {r.text.length > 280 ? `${r.text.slice(0, 280)}…` : r.text}
                </td>
                <td className="px-3 py-2 text-xs">
                  <span className={r.status === "mislukt" ? "text-[#b3261e]" : ""}>
                    {STATUS[r.status] ?? r.status}
                  </span>
                  {r.error && <div className="text-[#b3261e]">{r.error}</div>}
                </td>
                <td className="px-3 py-2 text-right text-xs tabular-nums">
                  {byId.get(r.id)?.clicks ?? "–"}
                </td>
                <td className="px-3 py-2 text-right text-xs tabular-nums">
                  {byId.get(r.id)?.leads ?? "–"}
                </td>
              </tr>
            ))}
            {!list.isLoading && rows.length === 0 && (
              <tr>
                <td colSpan={7} className="px-3 py-8 text-center text-muted-foreground">
                  Nog niets gepland.
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}
