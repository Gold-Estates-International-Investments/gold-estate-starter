import { useQuery } from "@tanstack/react-query";
import { createFileRoute, Link } from "@tanstack/react-router";
import { usePmsAuth } from "@/lib/pms/auth";
import { db, formatDate } from "@/lib/pms/db";
import { SchemaHint } from "@/lib/pms/schema-hint";

export const Route = createFileRoute("/pms-admin/")({
  component: Dashboard,
});

function base() {
  return db.from("properties").select("id", { count: "exact", head: true });
}
async function count(build: (q: ReturnType<typeof base>) => ReturnType<typeof base>) {
  const { count, error } = await build(base());
  if (error) throw error;
  return count ?? 0;
}

interface Feed {
  id: number;
  name: string;
  prefix: string;
  active: boolean;
  last_run_at: string | null;
  last_status: string | null;
  last_count: number | null;
}
interface Dashboard {
  total: number;
  published: number;
  featured: number;
  archived: number;
  feeds: Feed[];
}

function greeting(): string {
  const h = new Date().getHours();
  if (h < 6) return "Goedenacht";
  if (h < 12) return "Goedemorgen";
  if (h < 18) return "Goedemiddag";
  return "Goedenavond";
}

function Dashboard() {
  const auth = usePmsAuth();
  const firstName = (auth.profile?.full_name ?? "").split(" ")[0];

  const stats = useQuery({
    queryKey: ["pms", "dashboard"],
    queryFn: async () => {
      // All figures and the feeds in one question (db/pms/058).
      const one = await db.rpc("pms_dashboard");
      if (!one.error && one.data) return one.data as Dashboard;
      // Before 058: the separate counts, all at the same time.
      const [total, published, featured, archived, feeds] = await Promise.all([
        count((q) => q),
        count((q) => q.eq("published", true).is("archived_at", null)),
        count((q) => q.eq("featured", true)),
        count((q) => q.not("archived_at", "is", null)),
        db
          .from("feeds")
          .select("id, name, prefix, active, last_run_at, last_status, last_count")
          .order("name"),
      ]);
      if (feeds.error) throw feeds.error;
      return { total, published, featured, archived, feeds: (feeds.data ?? []) as Feed[] };
    },
  });

  // Each count opens the property list with that filter.
  const tiles = [
    { label: "Panden", value: stats.data?.total, status: undefined },
    { label: "Online", value: stats.data?.published, status: "online" as const },
    { label: "Uitgelicht", value: stats.data?.featured, status: "featured" as const },
    { label: "Gearchiveerd", value: stats.data?.archived, status: "archived" as const },
  ];

  return (
    <div className="wrap py-8 md:py-12">
      <p className="label text-gold-ink">Overzicht</p>
      <h1 className="mt-2 text-4xl font-light tracking-[-0.03em] md:text-5xl">
        {greeting()}
        {firstName ? `, ${firstName}` : ""}
      </h1>

      {stats.error && <SchemaHint error={stats.error} />}

      <div className="mt-8 grid grid-cols-2 gap-px border border-line bg-line md:grid-cols-4">
        {tiles.map((t) => (
          <Link
            key={t.label}
            to="/pms-admin/panden"
            search={t.status ? { status: t.status } : {}}
            className="group bg-white px-5 py-4 transition-colors hover:bg-paper"
          >
            <div className="label text-muted-foreground">{t.label}</div>
            <div className="num mt-2 text-4xl font-light">
              {t.value === undefined ? "…" : t.value.toLocaleString("nl-BE")}
            </div>
            <div className="mt-1 text-xs text-muted-foreground opacity-0 transition-opacity group-hover:opacity-100">
              Bekijk de lijst →
            </div>
          </Link>
        ))}
      </div>

      <h2 className="label mt-12 border-b-2 border-ink pb-3 text-gold-ink">Feeds</h2>
      <div className="overflow-x-auto bg-white">
        <table className="w-full min-w-[640px] text-sm">
          <thead className="text-left text-xs text-muted-foreground">
            <tr className="border-b border-line">
              <th className="px-4 py-3 font-medium">Naam</th>
              <th className="px-4 py-3 font-medium">Prefix</th>
              <th className="px-4 py-3 font-medium">Actief</th>
              <th className="px-4 py-3 font-medium">Laatste import</th>
              <th className="px-4 py-3 font-medium">Panden</th>
            </tr>
          </thead>
          <tbody>
            {(stats.data?.feeds ?? []).map((f) => (
              <tr key={f.id} className="border-b border-line last:border-0">
                <td className="px-4 py-3">{f.name}</td>
                <td className="px-4 py-3">{f.prefix}</td>
                <td className="px-4 py-3">{f.active ? "Ja" : "Nee"}</td>
                <td className="px-4 py-3">
                  {formatDate(f.last_run_at)} {f.last_status ? `(${f.last_status})` : ""}
                </td>
                <td className="px-4 py-3">{f.last_count ?? "—"}</td>
              </tr>
            ))}
            {stats.data && stats.data.feeds.length === 0 && (
              <tr>
                <td colSpan={5} className="px-4 py-6 text-center text-muted-foreground">
                  Nog geen feeds.
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}
