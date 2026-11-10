import { useQuery } from "@tanstack/react-query";
import { Link, createFileRoute } from "@tanstack/react-router";
import { MapPin } from "lucide-react";
import { db, formatEuro } from "@/lib/pms/db";
import { SchemaHint } from "@/lib/pms/schema-hint";
import { PROJECT_STATUS, type ProjectRow, type ProjectUnit } from "@/lib/pms/projects";

export const Route = createFileRoute("/pms-admin/projecten/")({
  component: ProjectsPage,
});

function ProjectsPage() {
  const projects = useQuery({
    queryKey: ["pms", "projects"],
    queryFn: async () => {
      const [p, u] = await Promise.all([
        db
          .from("projects")
          .select(
            "id, name, town, province, price_from, status, featured, cover_image_url, sort_order",
          )
          .order("sort_order")
          .order("name"),
        db
          .from("properties")
          .select("id, project_id, sold, reserved, show_in_listing")
          .not("project_id", "is", null)
          .is("archived_at", null),
      ]);
      if (p.error) throw p.error;
      if (u.error) throw u.error;
      const units = (u.data ?? []) as ProjectUnit[];
      return ((p.data ?? []) as ProjectRow[]).map((proj) => {
        const mine = units.filter((x) => x.project_id === proj.id);
        return {
          ...proj,
          total: mine.length,
          sold: mine.filter((x) => x.sold).length,
          available: mine.filter((x) => !x.sold).length,
          listed: mine.filter((x) => x.show_in_listing).length,
        };
      });
    },
  });

  return (
    <div className="wrap py-8 md:py-12">
      <p className="label text-gold-ink">Eigen ontwikkelingen</p>
      <h1 className="mt-2 text-4xl font-light tracking-[-0.03em] md:text-5xl">Projecten</h1>
      <p className="mt-2 max-w-2xl text-sm text-muted-foreground">
        Projecten van Gold Estates, met al hun panden, ook de verkochte. Per project kies je welke
        panden ook in “Alle panden” op de website verschijnen.
      </p>

      {projects.error && <SchemaHint error={projects.error} />}

      <div className="mt-8 grid gap-5 sm:grid-cols-2 xl:grid-cols-3">
        {(projects.data ?? []).map((p) => (
          <Link
            key={p.id}
            to="/pms-admin/projecten/$projectId"
            params={{ projectId: String(p.id) }}
            className="group bg-white transition-shadow hover:shadow-lg"
          >
            <div className="relative aspect-[16/9] overflow-hidden bg-paper">
              {p.cover_image_url && (
                <img
                  src={p.cover_image_url}
                  alt=""
                  loading="lazy"
                  className="h-full w-full object-cover transition-transform duration-500 group-hover:scale-105"
                />
              )}
              <span
                className={`absolute left-3 top-3 px-2 py-0.5 text-xs font-semibold ${PROJECT_STATUS[p.status].cls}`}
              >
                {PROJECT_STATUS[p.status].label}
              </span>
            </div>
            <div className="p-5">
              <h2 className="text-lg font-semibold">{p.name}</h2>
              <div className="mt-1 flex items-center gap-1 text-sm text-muted-foreground">
                <MapPin className="size-3.5" /> {[p.town, p.province].filter(Boolean).join(", ")}
                {p.price_from ? ` · vanaf ${formatEuro(p.price_from)}` : ""}
              </div>
              <dl className="mt-4 grid grid-cols-4 gap-2 text-center text-xs">
                {[
                  ["Panden", p.total],
                  ["Beschikbaar", p.available],
                  ["Verkocht", p.sold],
                  ["In alle panden", p.listed],
                ].map(([label, value]) => (
                  <div key={label} className="bg-paper px-1 py-2">
                    <dd className="num text-xl font-light">{value}</dd>
                    <dt className="mt-0.5 text-[10px] uppercase tracking-wider text-muted-foreground">
                      {label}
                    </dt>
                  </div>
                ))}
              </dl>
            </div>
          </Link>
        ))}
        {projects.data && projects.data.length === 0 && (
          <p className="text-sm text-muted-foreground">
            Nog geen projecten. Ze verschijnen na de projectimport.
          </p>
        )}
      </div>
    </div>
  );
}
