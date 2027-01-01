import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { ExternalLink } from "lucide-react";
import { SocialComments, SocialReplies } from "@/components/pms/social-comments";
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
  voice?: string;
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

const ROLE: Record<string, string> = {
  bedrijf: "Gold Estates-pagina",
  eigenaar: "Jouw eigen account (eigen tekst)",
  nooit: "Niet posten",
};

/**
 * Where the planner posts: worked out by the site itself (Gold Estates pages, the founder's own
 * accounts; never advisers' or project pages). An account can be overridden here
 * (pms_settings "social_roles").
 */
function AccountChoice() {
  const auth = usePmsAuth();
  const qc = useQueryClient();
  const fetchAccounts = useServerFn(getSocialAccounts);
  const accounts = useQuery({
    queryKey: ["pms", "social-accounts"],
    queryFn: () => fetchAccounts(),
  });
  const overrides = useQuery({
    queryKey: ["pms", "social-roles"],
    queryFn: async () => {
      const r = await db
        .from("pms_settings")
        .select("value")
        .eq("key", "social_roles")
        .maybeSingle();
      if (r.error) throw r.error;
      const roles = (r.data as { value?: { roles?: Record<string, string> } } | null)?.value?.roles;
      return roles && typeof roles === "object" ? roles : {};
    },
  });
  const save = useMutation({
    mutationFn: async (roles: Record<string, string>) => {
      const r = await db
        .from("pms_settings")
        .upsert({ key: "social_roles", value: { roles }, updated_at: new Date().toISOString() });
      if (r.error) throw r.error;
    },
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: ["pms", "social-roles"] });
      void qc.invalidateQueries({ queryKey: ["pms", "social-accounts"] });
    },
  });
  const list = accounts.data?.accounts ?? [];
  const set = (id: string, v: string) => {
    const next = { ...(overrides.data ?? {}) };
    if (v === "auto") delete next[id];
    else next[id] = v;
    save.mutate(next);
  };
  return (
    <section className="border border-line bg-white p-4">
      <h3 className="font-medium">Waar posten we?</h3>
      <p className="mt-1 max-w-3xl text-xs text-muted-foreground">
        De site bepaalt dit zelf. Naar de Gold Estates-pagina's gaat het bedrijfsbericht. Naar jouw
        eigen accounts gaat een eigen bericht in jouw naam en stijl, een paar uur later, over
        hetzelfde. Pagina's van adviseurs en projecten krijgen niets. Klopt een account niet? Kies
        het hier anders. Een verlopen account (rood) koppel je opnieuw in HighLevel (Marketing →
        Social Planner).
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
            <ul className="mt-1 space-y-2">
              {list
                .filter((a) => a.platform === pf)
                .sort((a, b) => (a.role === "nooit" ? 1 : 0) - (b.role === "nooit" ? 1 : 0))
                .map((a) => (
                  <li key={a.id} className="text-sm">
                    <div
                      className={`${a.isExpired ? "text-[#b3261e]" : ""} ${a.role === "nooit" ? "text-muted-foreground" : "font-medium"}`}
                    >
                      {a.name}
                      {a.isExpired ? " (verlopen)" : ""}
                    </div>
                    <select
                      className="mt-0.5 w-full border border-line bg-white px-1 py-0.5 text-xs"
                      value={a.overridden ? a.role : "auto"}
                      disabled={!auth.isEditor || save.isPending}
                      onChange={(e) => set(a.id, e.target.value)}
                    >
                      <option value="auto">Automatisch: {ROLE[a.auto]}</option>
                      <option value="bedrijf">{ROLE["bedrijf"]}</option>
                      <option value="eigenaar">{ROLE["eigenaar"]}</option>
                      <option value="nooit">{ROLE["nooit"]}</option>
                    </select>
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
  voice?: string;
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
    const ch = s.voice === "eigenaar" ? `${s.channel}|eigenaar` : s.channel;
    const m = per.get(ch) ?? new Map();
    const k = key(s.scheduled_at);
    const cur = m.get(k) ?? { n: 0, v: 0 };
    m.set(k, { n: cur.n + 1, v: cur.v + s.clicks + 25 * s.leads });
    per.set(ch, m);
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
              {CH[ch.split("|")[0] ?? ch] ?? ch}
              {ch.endsWith("|eigenaar") ? " · jouw account" : ""}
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
        .select("*")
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
        Elke nacht plant de site de berichten voor de komende 7 dagen. Op de Gold Estates-pagina's:
        Facebook en Instagram 4 keer per week, LinkedIn 2 keer (om de week een carrousel met
        woningen), Google Business 1 keer. Op jouw eigen accounts: per kanaal 2 keer per week een
        eigen bericht in jouw stijl. Ze staan daarna in de Social Planner van HighLevel, die ze
        publiceert. Een bericht aanpassen of schrappen doe je daar.
      </p>
      <SocialReplies />
      <SocialComments />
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
                <td className="px-3 py-2 text-xs">
                  {CH[r.channel] ?? r.channel}
                  {r.voice === "eigenaar" && (
                    <div className="text-muted-foreground">Jouw account</div>
                  )}
                </td>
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
