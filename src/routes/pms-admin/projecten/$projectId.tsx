import { FixedUrl } from "@/components/pms/fixed-url";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { AvailabilitySelect, availabilityOf } from "@/components/pms/availability";
import { Link, createFileRoute } from "@tanstack/react-router";
import { ArrowLeft, Eye, EyeOff, ListChecks } from "lucide-react";
import { useState } from "react";
import { usePmsAuth } from "@/lib/pms/auth";
import { db, formatEuro } from "@/lib/pms/db";
import { PROJECT_STATUS, type ProjectStatus } from "@/lib/pms/projects";
import { SchemaHint } from "@/lib/pms/schema-hint";
import { ProjectPhotos } from "@/components/pms/project-photos";

export const Route = createFileRoute("/pms-admin/projecten/$projectId")({
  component: ProjectPage,
});

const LANGS = [
  ["nl-be", "BE"],
  ["nl", "NL"],
  ["en", "EN"],
  ["fr", "FR"],
  ["es", "ES"],
  ["pl", "PL"],
  ["de", "DE"],
] as const;

interface Project {
  id: number;
  name: string;
  town: string | null;
  province: string | null;
  price_from: number | null;
  status: ProjectStatus;
  featured: boolean;
  published: boolean;
  cover_image_url: string | null;
  title_i18n: Record<string, string>;
  content_i18n: Record<string, string>;
  seo_title_i18n: Record<string, string>;
  seo_description_i18n: Record<string, string>;
  slug_i18n: Record<string, string | null>;
}

interface Unit {
  id: number;
  reference: string;
  floor: string | null;
  bedrooms: number | null;
  built_m2: number | null;
  price: number | null;
  sold: boolean;
  reserved: boolean;
  published: boolean;
  show_in_listing: boolean;
  property_types: { name_i18n: Record<string, string> } | null;
}

function ProjectPage() {
  const { projectId } = Route.useParams();
  const id = Number(projectId);
  const auth = usePmsAuth();
  const qc = useQueryClient();
  const [lang, setLang] = useState<string>("nl-be");
  const refresh = () => qc.invalidateQueries({ queryKey: ["pms"] });

  const project = useQuery({
    queryKey: ["pms", "project", id],
    queryFn: async () => {
      const { data, error } = await db.from("projects").select("*").eq("id", id).single();
      if (error) throw error;
      return data as Project;
    },
  });

  const units = useQuery({
    queryKey: ["pms", "project-units", id],
    queryFn: async () => {
      const { data, error } = await db
        .from("properties")
        .select(
          "id, reference, floor, bedrooms, built_m2, price, sold, reserved, published, show_in_listing, property_types(name_i18n)",
        )
        .eq("project_id", id)
        .is("archived_at", null)
        .order("reference");
      if (error) throw error;
      return (data ?? []) as unknown as Unit[];
    },
  });

  const updateProject = useMutation({
    mutationFn: async (patch: Partial<Project>) => {
      const res = await db.from("projects").update(patch).eq("id", id);
      if (res.error) throw res.error;
    },
    onSuccess: refresh,
  });

  /** Sets show_in_listing for one property, all, only available ones, or none. */
  const setListing = useMutation({
    mutationFn: async (arg: {
      unitId?: number;
      mode?: "all" | "available" | "none";
      value?: boolean;
    }) => {
      if (arg.unitId !== undefined) {
        const res = await db
          .from("properties")
          .update({ show_in_listing: arg.value })
          .eq("id", arg.unitId);
        if (res.error) throw res.error;
        return;
      }
      const off = await db
        .from("properties")
        .update({ show_in_listing: arg.mode === "all" })
        .eq("project_id", id);
      if (off.error) throw off.error;
      if (arg.mode === "available") {
        const on = await db
          .from("properties")
          .update({ show_in_listing: true })
          .eq("project_id", id)
          .eq("sold", false);
        if (on.error) throw on.error;
      }
    },
    onSuccess: refresh,
  });

  const p = project.data;
  const list = units.data ?? [];
  const canEdit = auth.isEditor;
  const err = project.error ?? units.error ?? updateProject.error ?? setListing.error;

  return (
    <div className="wrap py-8 md:py-12">
      <Link
        to="/pms-admin/projecten"
        className="inline-flex items-center gap-2 text-sm text-muted-foreground hover:text-ink"
      >
        <ArrowLeft className="size-4" /> Alle projecten
      </Link>
      {err && <SchemaHint error={err} />}

      {p && (
        <>
          <div className="mt-4 grid gap-6 lg:grid-cols-[1.2fr_1fr]">
            <div className="aspect-[16/9] overflow-hidden bg-paper">
              {p.cover_image_url && (
                <img src={p.cover_image_url} alt="" className="h-full w-full object-cover" />
              )}
            </div>
            <div>
              <p className="label text-gold-ink">
                {[p.town, p.province].filter(Boolean).join(", ")}
              </p>
              <h1 className="mt-2 text-4xl font-light tracking-[-0.03em]">{p.name}</h1>
              {p.price_from && <p className="mt-2 text-lg">Vanaf {formatEuro(p.price_from)}</p>}
              <FixedUrl kind="project" id={p.id} canEdit={canEdit} />

              <div className="mt-6 grid grid-cols-2 sm:grid-cols-4 gap-px border border-line bg-line text-center">
                {[
                  ["Panden", list.length],
                  ["Beschikbaar", list.filter((u) => !u.sold && !u.reserved).length],
                  ["In optie", list.filter((u) => !u.sold && u.reserved).length],
                  ["Verkocht", list.filter((u) => u.sold).length],
                ].map(([label, value]) => (
                  <div key={label} className="bg-white px-3 py-3">
                    <div className="num text-2xl font-light">{value}</div>
                    <div className="text-[10px] uppercase tracking-wider text-muted-foreground">
                      {label}
                    </div>
                  </div>
                ))}
              </div>

              <div className="mt-6 grid gap-3 text-sm">
                <label className="flex items-center justify-between gap-3">
                  <span>Status</span>
                  <select
                    value={p.status}
                    disabled={!canEdit}
                    onChange={(e) =>
                      updateProject.mutate({ status: e.target.value as ProjectStatus })
                    }
                    className="h-9 border border-input bg-white px-3"
                  >
                    {(Object.keys(PROJECT_STATUS) as ProjectStatus[]).map((s) => (
                      <option key={s} value={s}>
                        {PROJECT_STATUS[s].label}
                      </option>
                    ))}
                  </select>
                </label>
                <label className="flex items-center justify-between gap-3">
                  <span>Online op de website (projectenpagina)</span>
                  <input
                    type="checkbox"
                    checked={p.published}
                    disabled={!canEdit}
                    onChange={(e) => updateProject.mutate({ published: e.target.checked })}
                  />
                </label>
                <label className="flex items-center justify-between gap-3">
                  <span>Uitgelicht</span>
                  <input
                    type="checkbox"
                    checked={p.featured}
                    disabled={!canEdit}
                    onChange={(e) => updateProject.mutate({ featured: e.target.checked })}
                  />
                </label>
              </div>
            </div>
          </div>

          <ProjectPhotos projectId={id} canEdit={canEdit} />

          <section className="mt-10 bg-white p-5">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <h2 className="label text-gold-ink">Teksten en SEO</h2>
              <div className="flex flex-wrap gap-1">
                {LANGS.map(([code, label]) => (
                  <button
                    key={code}
                    type="button"
                    onClick={() => setLang(code)}
                    className={`h-8 px-3 text-xs font-semibold ${lang === code ? "bg-ink text-white" : "bg-paper"}`}
                  >
                    {label}
                  </button>
                ))}
              </div>
            </div>
            <dl className="mt-4 grid gap-3 text-sm">
              <div>
                <dt className="text-xs text-muted-foreground">Titel</dt>
                <dd className="text-lg">{p.title_i18n[lang] ?? "—"}</dd>
              </div>
              <div>
                <dt className="text-xs text-muted-foreground">SEO-titel</dt>
                <dd>{p.seo_title_i18n[lang] ?? "—"}</dd>
              </div>
              <div>
                <dt className="text-xs text-muted-foreground">Meta-omschrijving</dt>
                <dd>{p.seo_description_i18n[lang] ?? "—"}</dd>
              </div>
              <div>
                <dt className="text-xs text-muted-foreground">URL-slug (huidige site)</dt>
                <dd className="font-mono text-xs">{p.slug_i18n[lang] ?? "—"}</dd>
              </div>
              <div>
                <dt className="text-xs text-muted-foreground">Omschrijving</dt>
                <dd
                  className="prose prose-sm mt-1 max-w-none text-ink [&_p]:my-2"
                  dangerouslySetInnerHTML={{ __html: p.content_i18n[lang] ?? "—" }}
                />
              </div>
            </dl>
          </section>

          <section className="mt-10">
            <div className="flex flex-wrap items-end justify-between gap-3 border-b-2 border-ink pb-3">
              <div>
                <h2 className="label text-gold-ink">Panden in dit project</h2>
                <p className="mt-1 text-xs text-muted-foreground">
                  {list.filter((u) => u.show_in_listing).length} van {list.length} verschijnen ook
                  in “Alle panden”.
                </p>
              </div>
              {canEdit && (
                <div className="flex flex-wrap gap-2">
                  <button
                    type="button"
                    className="pms-chip motion-pop !h-8 text-xs"
                    onClick={() => setListing.mutate({ mode: "all" })}
                  >
                    <Eye className="pms-ico !size-4" /> Alle tonen
                  </button>
                  <button
                    type="button"
                    className="pms-chip motion-bounce !h-8 text-xs"
                    onClick={() => setListing.mutate({ mode: "available" })}
                  >
                    <ListChecks className="pms-ico !size-4" /> Alleen beschikbare
                  </button>
                  <button
                    type="button"
                    className="pms-chip motion-nudge !h-8 text-xs"
                    onClick={() => setListing.mutate({ mode: "none" })}
                  >
                    <EyeOff className="pms-ico !size-4" /> Geen
                  </button>
                </div>
              )}
            </div>
            <div className="overflow-x-auto bg-white">
              <table className="w-full min-w-[760px] text-sm">
                <thead className="text-left text-xs text-muted-foreground">
                  <tr className="border-b border-line">
                    <th className="px-4 py-3 font-medium">Referentie</th>
                    <th className="px-4 py-3 font-medium">Type</th>
                    <th className="px-4 py-3 font-medium">Verdieping</th>
                    <th className="px-4 py-3 text-right font-medium">Slk</th>
                    <th className="px-4 py-3 text-right font-medium">m²</th>
                    <th className="px-4 py-3 text-right font-medium">Prijs</th>
                    <th className="px-4 py-3 font-medium">Status</th>
                    <th className="px-4 py-3 text-center font-medium">In alle panden</th>
                  </tr>
                </thead>
                <tbody>
                  {list.map((u) => (
                    <tr key={u.id} className="border-b border-line last:border-0">
                      <td className="px-4 py-2 font-medium">{u.reference}</td>
                      <td className="px-4 py-2">{u.property_types?.name_i18n?.["en"] ?? "—"}</td>
                      <td className="px-4 py-2">{u.floor ?? "—"}</td>
                      <td className="num px-4 py-2 text-right">{u.bedrooms ?? "—"}</td>
                      <td className="num px-4 py-2 text-right">{u.built_m2 ?? "—"}</td>
                      <td className="num px-4 py-2 text-right">{formatEuro(u.price)}</td>
                      <td className="px-4 py-2">
                        <AvailabilitySelect
                          id={u.id}
                          value={availabilityOf(u)}
                          canEdit={canEdit}
                          onChanged={() => void refresh()}
                        />
                      </td>
                      <td className="px-4 py-2 text-center">
                        <input
                          type="checkbox"
                          checked={u.show_in_listing}
                          disabled={!canEdit || setListing.isPending}
                          onChange={(e) =>
                            setListing.mutate({ unitId: u.id, value: e.target.checked })
                          }
                          aria-label={`${u.reference} tonen in alle panden`}
                        />
                      </td>
                    </tr>
                  ))}
                  {units.data && list.length === 0 && (
                    <tr>
                      <td colSpan={8} className="px-4 py-6 text-center text-muted-foreground">
                        Nog geen panden in dit project.
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </section>
        </>
      )}
    </div>
  );
}
