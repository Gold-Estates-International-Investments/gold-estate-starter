import { useQuery } from "@tanstack/react-query";
import { Link, createFileRoute } from "@tanstack/react-router";
import { Icon } from "@/components/icons";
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

  const tiles = [
    { label: "Panden", value: stats.data?.total },
    { label: "Online", value: stats.data?.published },
    { label: "Uitgelicht", value: stats.data?.featured },
    { label: "Gearchiveerd", value: stats.data?.archived },
  ];

  return (
    <>
      {/* Hero band in the style of the website's home hero. */}
      <section className="relative overflow-hidden bg-board text-white">
        <img
          src="/assets/spain-cove.jpg"
          alt=""
          className="absolute inset-0 h-full w-full object-cover opacity-60"
        />
        <div className="absolute inset-0 bg-gradient-to-r from-board/90 via-board/60 to-board/10" />
        <div className="wrap relative py-14 md:py-20">
          <p className="label text-gold">Property management</p>
          <h1 className="mt-3 text-4xl font-light tracking-[-0.03em] md:text-6xl">
            {greeting()}
            {firstName ? `, ${firstName}` : ""}
          </h1>
          <div className="mt-10 grid grid-cols-2 gap-px bg-white/15 md:max-w-4xl md:grid-cols-4">
            {tiles.map((t) => (
              <div key={t.label} className="bg-board/70 px-5 py-4 backdrop-blur-sm">
                <div className="label text-white/60">{t.label}</div>
                <div className="num mt-2 text-4xl font-light">
                  {t.value === undefined ? "…" : t.value.toLocaleString("nl-BE")}
                </div>
              </div>
            ))}
          </div>
          <div className="mt-8 flex flex-wrap gap-3">
            <Link to="/pms-admin/panden" className="btn btn-gold">
              Naar alle panden <Icon name="arrow" />
            </Link>
          </div>
        </div>
      </section>

      <div className="wrap py-10 md:py-14">
        {stats.error && <SchemaHint error={stats.error} />}

        <h2 className="label border-b-2 border-ink pb-3 text-gold-ink">Feeds</h2>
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
    </>
  );
}
