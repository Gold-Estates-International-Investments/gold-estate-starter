import { useQuery } from "@tanstack/react-query";
import { Link, createFileRoute } from "@tanstack/react-router";
import { db, formatDate } from "@/lib/pms/db";
import { SchemaHint } from "@/lib/pms/schema-hint";

export const Route = createFileRoute("/pms-admin/")({
  component: Dashboard,
});

async function count(build: (q: ReturnType<typeof base>) => ReturnType<typeof base>) {
  const { count, error } = await build(base());
  if (error) throw error;
  return count ?? 0;
}
function base() {
  return db.from("properties").select("id", { count: "exact", head: true });
}

function Dashboard() {
  const stats = useQuery({
    queryKey: ["pms", "dashboard"],
    queryFn: async () => {
      const [total, published, featured, archived] = await Promise.all([
        count((q) => q),
        count((q) => q.eq("published", true).is("archived_at", null)),
        count((q) => q.eq("featured", true)),
        count((q) => q.not("archived_at", "is", null)),
      ]);
      const feeds = await db
        .from("feeds")
        .select("id, name, prefix, active, last_run_at, last_status, last_count")
        .order("name");
      if (feeds.error) throw feeds.error;
      return { total, published, featured, archived, feeds: feeds.data ?? [] };
    },
  });

  return (
    <div className="max-w-5xl">
      <h1 className="text-2xl font-light">Overzicht</h1>

      {stats.error && <SchemaHint error={stats.error} />}

      <div className="mt-6 grid grid-cols-2 gap-px bg-line md:grid-cols-4">
        <Stat label="Panden" value={stats.data?.total} />
        <Stat label="Online" value={stats.data?.published} />
        <Stat label="Uitgelicht" value={stats.data?.featured} />
        <Stat label="Gearchiveerd" value={stats.data?.archived} />
      </div>

      <section className="mt-10">
        <h2 className="text-sm font-semibold tracking-[0.15em] text-gold-ink">FEEDS</h2>
        <div className="mt-3 overflow-x-auto bg-white">
          <table className="w-full text-sm">
            <thead className="text-left text-xs text-muted-foreground">
              <tr className="border-b border-line">
                <th className="px-4 py-2 font-medium">Naam</th>
                <th className="px-4 py-2 font-medium">Prefix</th>
                <th className="px-4 py-2 font-medium">Actief</th>
                <th className="px-4 py-2 font-medium">Laatste import</th>
                <th className="px-4 py-2 font-medium">Panden</th>
              </tr>
            </thead>
            <tbody>
              {(stats.data?.feeds ?? []).map((f) => (
                <tr key={f.id} className="border-b border-line last:border-0">
                  <td className="px-4 py-2">{f.name}</td>
                  <td className="px-4 py-2">{f.prefix}</td>
                  <td className="px-4 py-2">{f.active ? "Ja" : "Nee"}</td>
                  <td className="px-4 py-2">
                    {formatDate(f.last_run_at)} {f.last_status ? `(${f.last_status})` : ""}
                  </td>
                  <td className="px-4 py-2">{f.last_count ?? "—"}</td>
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
      </section>

      <p className="mt-8 text-sm">
        <Link to="/pms-admin/panden" className="underline underline-offset-4">
          Naar alle panden →
        </Link>
      </p>
    </div>
  );
}

function Stat({ label, value }: { label: string; value: number | undefined }) {
  return (
    <div className="bg-white px-5 py-4">
      <div className="text-xs text-muted-foreground">{label}</div>
      <div className="mt-1 text-2xl font-light">
        {value === undefined ? "…" : value.toLocaleString("nl-BE")}
      </div>
    </div>
  );
}
