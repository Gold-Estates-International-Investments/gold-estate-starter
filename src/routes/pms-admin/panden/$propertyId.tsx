import { FixedUrl } from "@/components/pms/fixed-url";
import { SiteLink, usePropertyUrlSlugs } from "@/components/pms/site-link";
import { YoutubePanel } from "@/components/pms/youtube-panel";
import { MetaPanel } from "@/components/pms/meta-panel";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { shrinkImage } from "@/lib/shrink-image";
import { AvailabilitySwitch, availabilityOf } from "@/components/pms/availability";
import { Link, createFileRoute, useNavigate } from "@tanstack/react-router";
import {
  ArrowLeft,
  ArrowRight,
  ExternalLink,
  ImagePlus,
  Lock,
  Sparkles,
  Star,
  Trash2,
} from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { usePmsAuth } from "@/lib/pms/auth";
import { db, formatDate, formatEuro } from "@/lib/pms/db";
import { imageUrl, type PropertyImage } from "@/lib/pms/property-media";
import { SchemaHint } from "@/lib/pms/schema-hint";
import { requestRewrite } from "@/lib/pms/rewrite-request";
import { DescriptionWithNearby, readNearby, type NearbyLocale } from "@/components/pms/nearby";

export const Route = createFileRoute("/pms-admin/panden/$propertyId")({
  component: PropertyPage,
});

type Tab = "general" | "texts" | "photos" | "private";
const TABS: Array<[Tab, string]> = [
  ["general", "Algemeen"],
  ["texts", "Teksten"],
  ["photos", "Foto's"],
  ["private", "Privé"],
];
const LANGS = [
  ["nl-be", "BE (Vlaams)"],
  ["nl", "NL"],
  ["en", "EN"],
  ["fr", "FR"],
  ["es", "ES"],
  ["pl", "PL"],
  ["de", "DE"],
] as const;

type Prop = Record<string, unknown> & {
  id: number;
  reference: string;
  legacy_reference: string | null;
  source: "manual" | "mediaelx" | "feed";
  feed_id: number | null;
  published: boolean;
  archived_at: string | null;
  updated_at: string;
  property_images: PropertyImage[];
};

/** Editable fields of the general tab: [column, label, kind]. */
const GENERAL: Array<[string, string, "text" | "number" | "date" | "bool" | "select"]> = [
  ["published", "Online op de website", "bool"],
  ["featured", "Uitgelicht", "bool"],
  ["show_in_listing", "Tonen in “Alle panden” op de site", "bool"],
  ["operation", "Aanbod", "select"],
  ["condition", "Staat", "select"],
  ["type_id", "Type", "select"],
  ["project_id", "Project", "select"],
  ["price", "Prijs (€)", "number"],
  ["price_previous", "Vorige prijs (€)", "number"],
  ["bedrooms", "Slaapkamers", "number"],
  ["bathrooms", "Badkamers", "number"],
  ["toilets", "Gastentoiletten", "number"],
  ["built_m2", "Bebouwde m²", "number"],
  ["useful_m2", "Bruikbare m²", "number"],
  ["plot_m2", "Perceel m²", "number"],
  ["terrace_m2", "Terras m²", "number"],
  ["garden_m2", "Tuin m²", "number"],
  ["solarium_m2", "Solarium m²", "number"],
  ["floor", "Verdieping", "text"],
  ["pool", "Zwembad", "text"],
  ["parking", "Parking", "text"],
  ["year_built", "Bouwjaar", "number"],
  ["delivery_date", "Oplevering", "date"],
  ["energy_consumption", "Energielabel", "text"],
  ["province", "Provincie", "text"],
  ["town", "Plaats", "text"],
  ["area", "Wijk / zone", "text"],
  ["costa", "Costa", "text"],
  ["postal_code", "Postcode", "text"],
  ["lat", "Breedtegraad", "number"],
  ["lng", "Lengtegraad", "number"],
  ["distance_beach_m", "Afstand strand (m)", "number"],
  ["distance_golf_m", "Afstand golf (m)", "number"],
  ["distance_airport_m", "Afstand luchthaven (m)", "number"],
  ["video_url", "Video-URL", "text"],
  ["tour_url", "360°-tour URL", "text"],
];
/** Columns the nightly feed import overwrites for feed properties. */
const FEED_MANAGED = new Set([
  "operation",
  "condition",
  "type_id",
  "price",
  "bedrooms",
  "bathrooms",
  "built_m2",
  "useful_m2",
  "plot_m2",
  "terrace_m2",
  "solarium_m2",
  "pool",
  "energy_consumption",
  "province",
  "town",
  "area",
  "costa",
  "postal_code",
  "lat",
  "lng",
  "distance_beach_m",
  "video_url",
  "tour_url",
]);

function PropertyPage() {
  const { propertyId } = Route.useParams();
  const id = Number(propertyId);
  const auth = usePmsAuth();
  const qc = useQueryClient();
  const navigate = useNavigate();
  const [tab, setTab] = useState<Tab>("general");
  const refresh = () => qc.invalidateQueries({ queryKey: ["pms"] });

  const prop = useQuery({
    queryKey: ["pms", "property", id],
    queryFn: async () => {
      const { data, error } = await db
        .from("properties")
        .select("*, property_images(*)")
        .eq("id", id)
        .order("position", { referencedTable: "property_images" })
        .single();
      if (error) throw error;
      return data as Prop;
    },
  });

  const remove = useMutation({
    mutationFn: async (mode: "offline" | "delete") => {
      const res =
        mode === "offline"
          ? await db.from("properties").update({ published: false }).eq("id", id)
          : await db.from("properties").delete().eq("id", id);
      if (res.error) throw res.error;
      return mode;
    },
    onSuccess: (mode) => {
      void refresh();
      if (mode === "delete") void navigate({ to: "/pms-admin/panden" });
    },
  });

  const p = prop.data;
  const urlSlugs = usePropertyUrlSlugs(p?.published ? [id] : []);
  const cover = imageUrl(p?.property_images?.[0]);
  const isFeed = p?.source === "feed";

  return (
    <div className="wrap py-8 md:py-12">
      <Link
        to="/pms-admin/panden"
        className="inline-flex items-center gap-2 text-sm text-muted-foreground hover:text-ink"
      >
        <ArrowLeft className="size-4" /> Alle panden
      </Link>
      {prop.error && <SchemaHint error={prop.error} />}

      {p && (
        <>
          <div className="mt-4 flex flex-wrap items-start gap-5">
            <div className="h-28 w-40 shrink-0 overflow-hidden bg-paper">
              {cover && <img src={cover} alt="" className="h-full w-full object-cover" />}
            </div>
            <div className="min-w-0 flex-1">
              <p className="label text-gold-ink">
                {p.source === "feed"
                  ? "Feedpand"
                  : p.source === "mediaelx"
                    ? "Eigen project"
                    : "Zelf ingevoerd"}
              </p>
              <h1 className="mt-1 text-3xl font-light tracking-[-0.02em] md:text-4xl">
                {p.reference}
              </h1>
              <p className="mt-1 text-sm text-muted-foreground">
                {p.legacy_reference ? `Oude referentie: ${p.legacy_reference} · ` : ""}
                {[p["town"], p["province"]].filter(Boolean).join(", ")} ·{" "}
                {formatEuro((p["price"] as number) ?? null)} · gewijzigd {formatDate(p.updated_at)}
              </p>
              <FixedUrl kind="property" id={p.id} reference={p.reference} canEdit={auth.isEditor} />
              <div className="mt-4">
                <AvailabilitySwitch
                  id={p.id}
                  value={availabilityOf(p as { sold?: boolean; reserved?: boolean })}
                  canEdit={auth.isEditor}
                  onChanged={() => void refresh()}
                />
              </div>
            </div>
            <div className="flex flex-wrap items-start gap-2">
              <SiteLink
                reference={p.reference}
                slugs={urlSlugs.data?.get(p.id)}
                published={Boolean(p.published)}
                archived={Boolean(p["archived_at"])}
              />
              {auth.isEditor && (
                <div className="flex flex-wrap gap-2">
                  {p.published && (
                    <Button
                      variant="outline"
                      onClick={() => remove.mutate("offline")}
                      disabled={remove.isPending}
                    >
                      Offline zetten
                    </Button>
                  )}
                  {auth.isAdmin && (
                    <Button
                      variant="outline"
                      className="text-destructive"
                      disabled={remove.isPending}
                      onClick={() => {
                        const msg = isFeed
                          ? `${p.reference} komt uit een feed en wordt bij de volgende nachtelijke import opnieuw aangemaakt. Zet hem liever offline.\n\nToch definitief verwijderen?`
                          : `${p.reference} definitief verwijderen, met alle teksten en foto's?`;
                        if (window.confirm(msg)) remove.mutate("delete");
                      }}
                    >
                      <Trash2 className="size-4" /> Verwijderen
                    </Button>
                  )}
                </div>
              )}
            </div>
          </div>

          {isFeed && (
            <p className="mt-4 border-l-2 border-gold bg-white p-3 text-xs text-muted-foreground">
              Dit pand komt uit een feed. Prijs, oppervlaktes, ligging en foto's worden elke nacht
              bijgewerkt vanuit de feed; die velden zijn gemarkeerd met{" "}
              <Lock className="inline size-3" />. Teksten die je hier aanpast, blijven altijd
              behouden.
            </p>
          )}
          {remove.error && <SchemaHint error={remove.error} />}

          <nav className="mt-6 flex gap-6 border-b border-line" aria-label="Pand">
            {TABS.map(([key, label]) => (
              <button
                key={key}
                type="button"
                onClick={() => setTab(key)}
                className={`border-b-2 px-1 pb-2 text-sm font-semibold ${tab === key ? "border-gold text-ink" : "border-transparent text-muted-foreground hover:text-ink"}`}
              >
                {label}
              </button>
            ))}
          </nav>

          <div className="mt-6 grid gap-8 xl:grid-cols-[minmax(0,1fr)_360px]">
            <div className="min-w-0">
              {tab === "general" && <GeneralTab p={p} canEdit={auth.isEditor} onSaved={refresh} />}
              {tab === "texts" && (
                <TextsTab
                  id={id}
                  canEdit={auth.isEditor}
                  canRewrite={auth.isAdmin && (p.source === "feed" || p.source === "mediaelx")}
                  nearby={(p as { nearby?: unknown }).nearby}
                  userId={auth.session?.user.id}
                />
              )}
              {tab === "photos" && <PhotosTab p={p} canEdit={auth.isEditor} onChanged={refresh} />}
              {tab === "private" && <PrivateTab id={id} canEdit={auth.isEditor} />}
            </div>
            {/* Side bar: everything to put the video on YouTube by hand. */}
            <aside className="xl:sticky xl:top-[96px] xl:self-start">
              <YoutubePanel
                propertyId={id}
                canEdit={auth.isEditor}
                videoUrl={(p as { video_url?: string | null }).video_url ?? null}
              />
              <MetaPanel propertyId={id} canEdit={auth.isEditor} />
            </aside>
          </div>
        </>
      )}
    </div>
  );
}

function GeneralTab({ p, canEdit, onSaved }: { p: Prop; canEdit: boolean; onSaved: () => void }) {
  const auth = usePmsAuth();
  const [form, setForm] = useState<Record<string, unknown>>({});
  const [saved, setSaved] = useState(false);
  useEffect(() => setForm(Object.fromEntries(GENERAL.map(([k]) => [k, p[k] ?? null]))), [p]);

  const lookups = useQuery({
    queryKey: ["pms", "lookups"],
    queryFn: async () => {
      const [t, pr] = await Promise.all([
        db.from("property_types").select("id, code, name_i18n").order("code"),
        db.from("projects").select("id, name").order("name"),
      ]);
      if (t.error) throw t.error;
      if (pr.error) throw pr.error;
      return { types: t.data ?? [], projects: pr.data ?? [] };
    },
  });

  const save = useMutation({
    mutationFn: async () => {
      const changes = Object.fromEntries(
        Object.entries(form).filter(([k, v]) => v !== (p[k] ?? null)),
      );
      if (!Object.keys(changes).length) return;
      const res = await db
        .from("properties")
        .update({ ...changes, updated_by: auth.session?.user.id })
        .eq("id", p.id);
      if (res.error) throw res.error;
      await db.from("property_changes").insert({
        property_id: p.id,
        user_id: auth.session?.user.id,
        action: "updated",
        changes,
      });
    },
    onSuccess: () => {
      setSaved(true);
      setTimeout(() => setSaved(false), 2500);
      onSaved();
    },
  });

  const options: Record<string, Array<[string, string]>> = {
    operation: [
      ["sale", "Verkoop"],
      ["rent_long", "Huur lang"],
      ["rent_short", "Huur kort"],
    ],
    condition: [
      ["new_build", "Nieuwbouw"],
      ["resale", "Herverkoop"],
    ],
    type_id: (lookups.data?.types ?? []).map((t) => [
      String(t.id),
      (t.name_i18n as Record<string, string>)?.["en"] ?? t.code,
    ]),
    project_id: (lookups.data?.projects ?? []).map((x) => [String(x.id), x.name as string]),
  };

  const set = (k: string, v: unknown) => setForm((f) => ({ ...f, [k]: v }));

  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        save.mutate();
      }}
      className="bg-white p-5"
    >
      <div className="grid gap-x-6 gap-y-4 sm:grid-cols-2 lg:grid-cols-3">
        {GENERAL.map(([k, label, kind]) => {
          const lock = p.source === "feed" && FEED_MANAGED.has(k);
          const v = form[k];
          if (kind === "bool") {
            return (
              <label key={k} className="flex items-center gap-2 text-sm">
                <input
                  type="checkbox"
                  checked={Boolean(v)}
                  disabled={!canEdit}
                  onChange={(e) => set(k, e.target.checked)}
                />
                {label}
              </label>
            );
          }
          return (
            <div key={k} className="space-y-1.5">
              <Label htmlFor={`g-${k}`} className="flex items-center gap-1">
                {label}{" "}
                {lock && (
                  <Lock
                    className="size-3 text-muted-foreground"
                    aria-label="Bijgewerkt door de feed"
                  />
                )}
              </Label>
              {kind === "select" ? (
                <select
                  id={`g-${k}`}
                  value={v == null ? "" : String(v)}
                  disabled={!canEdit}
                  onChange={(e) =>
                    set(
                      k,
                      e.target.value === ""
                        ? null
                        : k.endsWith("_id")
                          ? Number(e.target.value)
                          : e.target.value,
                    )
                  }
                  className="h-9 w-full border border-input bg-white px-3 text-sm"
                >
                  <option value="">—</option>
                  {(options[k] ?? []).map(([val, lab]) => (
                    <option key={val} value={val}>
                      {lab}
                    </option>
                  ))}
                </select>
              ) : (
                <Input
                  id={`g-${k}`}
                  type={kind === "date" ? "date" : "text"}
                  inputMode={kind === "number" ? "decimal" : undefined}
                  value={v == null ? "" : String(v)}
                  disabled={!canEdit}
                  onChange={(e) => {
                    const raw = e.target.value;
                    set(
                      k,
                      raw === "" ? null : kind === "number" ? Number(raw.replace(",", ".")) : raw,
                    );
                  }}
                />
              )}
            </div>
          );
        })}
      </div>
      {save.error && <SchemaHint error={save.error} />}
      {canEdit && (
        <div className="mt-6 flex items-center gap-3">
          <Button type="submit" disabled={save.isPending}>
            {save.isPending ? "Opslaan…" : "Opslaan"}
          </Button>
          {saved && <span className="text-sm text-gold-ink">Opgeslagen.</span>}
        </div>
      )}
    </form>
  );
}

interface Tr {
  locale: string;
  title: string | null;
  description: string | null;
  seo_title: string | null;
  seo_description: string | null;
  locked: boolean;
  origin: string;
}

function TextsTab({
  id,
  canEdit,
  canRewrite,
  nearby,
  userId,
}: {
  id: number;
  canEdit: boolean;
  canRewrite: boolean;
  nearby: unknown;
  userId: string | undefined;
}) {
  const qc = useQueryClient();
  const rewrite = useMutation({
    mutationFn: () => {
      if (
        !window.confirm(
          "Dit pand nu (opnieuw) laten herschrijven door Claude, in alle talen? Kost ongeveer € 0,06. Teksten die je zelf opsloeg (vergrendeld) blijven staan.",
        )
      )
        return Promise.resolve(null);
      return requestRewrite([id], userId);
    },
  });
  const [lang, setLang] = useState<string>("nl-be");
  const [view, setView] = useState<"preview" | "html">("preview");
  const [draft, setDraft] = useState<Tr | null>(null);
  const [saved, setSaved] = useState(false);

  const texts = useQuery({
    queryKey: ["pms", "property-texts", id],
    queryFn: async () => {
      const { data, error } = await db
        .from("property_translations")
        .select("locale, title, description, seo_title, seo_description, locked, origin")
        .eq("property_id", id);
      if (error) throw error;
      return (data ?? []) as Tr[];
    },
  });

  useEffect(() => {
    const t = texts.data?.find((x) => x.locale === lang);
    setDraft(
      t ?? {
        locale: lang,
        title: "",
        description: "",
        seo_title: "",
        seo_description: "",
        locked: false,
        origin: "manual",
      },
    );
  }, [texts.data, lang]);

  const save = useMutation({
    mutationFn: async () => {
      if (!draft) return;
      const res = await db
        .from("property_translations")
        .upsert(
          { property_id: id, ...draft, locked: true, origin: "manual" },
          { onConflict: "property_id,locale" },
        );
      if (res.error) throw res.error;
    },
    onSuccess: () => {
      setSaved(true);
      setTimeout(() => setSaved(false), 2500);
      void qc.invalidateQueries({ queryKey: ["pms", "property-texts", id] });
    },
  });

  const unlock = useMutation({
    mutationFn: async () => {
      const res = await db
        .from("property_translations")
        .update({ locked: false })
        .eq("property_id", id)
        .eq("locale", lang);
      if (res.error) throw res.error;
    },
    onSuccess: () => void qc.invalidateQueries({ queryKey: ["pms", "property-texts", id] }),
  });

  const set = (k: keyof Tr, v: string) => setDraft((d) => (d ? { ...d, [k]: v } : d));
  const origin: Record<string, string> = {
    ai: "AI (Opus 5.5)",
    manual: "Handmatig",
    mediaelx: "Mediaelx",
    feed: "Feed",
  };

  return (
    <div className="bg-white p-5">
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
      {draft && (
        <form
          className="mt-5 grid gap-4"
          onSubmit={(e) => {
            e.preventDefault();
            save.mutate();
          }}
        >
          <p className="text-xs text-muted-foreground">
            Bron: {origin[draft.origin] ?? draft.origin}
            {draft.locked && " · vergrendeld: wordt niet meer overschreven door de AI of de feed"}
          </p>
          <div className="space-y-1.5">
            <Label htmlFor="t-title">Titel ({(draft.title ?? "").length} tekens)</Label>
            <Input
              id="t-title"
              value={draft.title ?? ""}
              disabled={!canEdit}
              onChange={(e) => set("title", e.target.value)}
            />
          </div>
          <div className="space-y-1.5">
            <div className="flex flex-wrap items-end justify-between gap-2">
              <Label htmlFor={view === "html" ? "t-desc" : undefined}>Omschrijving</Label>
              <div className="flex border border-line" role="tablist" aria-label="Weergave">
                {(
                  [
                    ["preview", "Zoals op de site"],
                    ["html", "HTML bewerken"],
                  ] as const
                ).map(([k, label]) => (
                  <button
                    key={k}
                    type="button"
                    role="tab"
                    aria-selected={view === k}
                    onClick={() => setView(k)}
                    className={`h-8 px-3 text-xs font-semibold ${view === k ? "bg-ink text-white" : "bg-white hover:bg-paper"}`}
                  >
                    {label}
                  </button>
                ))}
              </div>
            </div>
            {view === "preview" ? (
              <div className="border border-line bg-white p-5 md:p-8">
                <h2 className="text-2xl font-light tracking-[-0.02em] md:text-3xl">
                  {draft.title || "—"}
                </h2>
                {draft.description ? (
                  <div className="mt-4 max-w-3xl">
                    <DescriptionWithNearby
                      html={draft.description}
                      places={readNearby(nearby)}
                      locale={lang as NearbyLocale}
                    />
                  </div>
                ) : (
                  <p className="mt-4 text-sm text-muted-foreground">Nog geen omschrijving.</p>
                )}
              </div>
            ) : (
              <textarea
                id="t-desc"
                rows={18}
                value={draft.description ?? ""}
                disabled={!canEdit}
                onChange={(e) => set("description", e.target.value)}
                className="w-full border border-input bg-white px-3 py-2 font-mono text-xs"
              />
            )}
          </div>
          <div className="grid gap-4 md:grid-cols-2">
            <div className="space-y-1.5">
              <Label htmlFor="t-seo">SEO-titel ({(draft.seo_title ?? "").length}/60)</Label>
              <Input
                id="t-seo"
                value={draft.seo_title ?? ""}
                disabled={!canEdit}
                onChange={(e) => set("seo_title", e.target.value)}
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="t-meta">
                Meta-omschrijving ({(draft.seo_description ?? "").length}/155)
              </Label>
              <Input
                id="t-meta"
                value={draft.seo_description ?? ""}
                disabled={!canEdit}
                onChange={(e) => set("seo_description", e.target.value)}
              />
            </div>
          </div>
          {save.error && <SchemaHint error={save.error} />}
          {canEdit && (
            <div className="flex flex-wrap items-center gap-3">
              <Button type="submit" disabled={save.isPending}>
                {save.isPending ? "Opslaan…" : "Opslaan en vergrendelen"}
              </Button>
              {draft.locked && (
                <Button type="button" variant="outline" onClick={() => unlock.mutate()}>
                  Ontgrendelen (AI mag opnieuw schrijven)
                </Button>
              )}
              {saved && <span className="text-sm text-gold-ink">Opgeslagen.</span>}
            </div>
          )}
        </form>
      )}
      {canRewrite && (
        <div className="mt-6 flex flex-wrap items-center gap-3 border-t border-line pt-5">
          <Button
            type="button"
            variant="outline"
            onClick={() => rewrite.mutate()}
            disabled={rewrite.isPending}
          >
            <Sparkles className="size-4" />{" "}
            {rewrite.isPending ? "Aanvragen…" : "Nu laten herschrijven door Claude"}
          </Button>
          {rewrite.data && <span className="text-sm text-gold-ink">{rewrite.data}</span>}
          {rewrite.error && <SchemaHint error={rewrite.error} />}
        </div>
      )}
    </div>
  );
}

function PhotosTab({
  p,
  canEdit,
  onChanged,
}: {
  p: Prop;
  canEdit: boolean;
  onChanged: () => void;
}) {
  const input = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<unknown>(null);
  const all = p.property_images ?? [];
  const images = all.filter((i) => !i.hidden);
  const hidden = all.filter((i) => i.hidden);
  const [order, setOrder] = useState<PropertyImage[] | null>(null);
  const [drag, setDrag] = useState<number | null>(null);
  const shown = order ?? images;

  async function run(task: () => Promise<void>) {
    setBusy(true);
    setError(null);
    try {
      await task();
      onChanged();
    } catch (err) {
      setError(err);
    } finally {
      setBusy(false);
      setOrder(null);
    }
  }

  /** Marks the photos as arranged by hand, so the feed import keeps this order. */
  async function markCustom() {
    const res = await db.from("properties").update({ images_custom: true }).eq("id", p.id);
    // Before db/pms/011_nearby.sql the column does not exist; the order is still saved.
    if (res.error && !/images_custom/i.test(res.error.message)) throw res.error;
  }

  /** Saves a new order: positions 0..n-1, only for the photos that moved. */
  const saveOrder = (next: PropertyImage[]) => {
    setOrder(next);
    return run(async () => {
      const changed = next
        .map((img, position) => ({ img, position }))
        .filter(({ img, position }) => img.position !== position);
      const results = await Promise.all(
        changed.map(({ img, position }) =>
          db.from("property_images").update({ position }).eq("id", img.id),
        ),
      );
      const failed = results.find((r) => r.error);
      if (failed?.error) throw failed.error;
      await markCustom();
    });
  };

  const moveTo = (from: number, to: number) => {
    if (from === to || to < 0 || to >= shown.length) return;
    const next = [...shown];
    const [img] = next.splice(from, 1);
    next.splice(to, 0, img!);
    void saveOrder(next);
  };

  const remove = (img: PropertyImage) =>
    run(async () => {
      if (img.storage_path) {
        await db.storage.from("property-images").remove([img.storage_path]);
        const res = await db.from("property_images").delete().eq("id", img.id);
        if (res.error) throw res.error;
        return;
      }
      // A feed photo is hidden (and moved to the end), so the feed cannot bring it back.
      const res = await db
        .from("property_images")
        .update({ hidden: true, position: 10000 + (img.id % 10000) })
        .eq("id", img.id);
      if (res.error) {
        if (!/hidden/i.test(res.error.message)) throw res.error;
        const del = await db.from("property_images").delete().eq("id", img.id);
        if (del.error) throw del.error;
        return;
      }
      await markCustom();
    });

  const restore = (img: PropertyImage) =>
    run(async () => {
      const res = await db
        .from("property_images")
        .update({ hidden: false, position: images.length })
        .eq("id", img.id);
      if (res.error) throw res.error;
    });

  const upload = (files: FileList | null) =>
    run(async () => {
      if (!files?.length) return;
      let pos = images.reduce((m, i) => Math.max(m, i.position), -1);
      for (const file of Array.from(files)) {
        if (!file.type.startsWith("image/")) continue;
        const img = await shrinkImage(file);
        const path = `${p.id}/${Date.now()}-${Math.random().toString(36).slice(2, 8)}.${img.ext}`;
        const up = await db.storage
          .from("property-images")
          .upload(path, img.blob, { contentType: img.type });
        if (up.error) throw up.error;
        pos += 1;
        const ins = await db
          .from("property_images")
          .insert({ property_id: p.id, position: pos, storage_path: path });
        if (ins.error) throw ins.error;
      }
      // Own photos: the feed import must keep them (and never replace them by the feed's).
      await markCustom();
    });

  return (
    <div className="bg-white p-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="text-sm text-muted-foreground">
          {images.length} foto's. De eerste foto is de hoofdfoto.
          {p.source === "feed" &&
            " Je volgorde blijft bewaard; nieuwe foto's uit de feed komen achteraan erbij."}
        </p>
        {canEdit && (
          <>
            <Button type="button" onClick={() => input.current?.click()} disabled={busy}>
              <ImagePlus className="size-4" /> Foto's toevoegen
            </Button>
            <input
              ref={input}
              type="file"
              accept="image/*"
              multiple
              className="hidden"
              onChange={(e) => {
                void upload(e.target.files);
                e.target.value = "";
              }}
            />
          </>
        )}
      </div>
      {busy && <p className="mt-3 text-sm text-muted-foreground">Bezig…</p>}
      {error != null && <SchemaHint error={error} />}
      {canEdit && images.length > 1 && (
        <p className="mt-2 text-xs text-muted-foreground">
          Sleep een foto naar een andere plaats, of klik op het sterretje om er de hoofdfoto van te
          maken.
        </p>
      )}
      <div className="mt-5 grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5">
        {shown.map((img, i) => {
          const url = imageUrl(img);
          return (
            <figure
              key={img.id}
              draggable={canEdit && !busy}
              onDragStart={(e) => {
                setDrag(i);
                e.dataTransfer.effectAllowed = "move";
              }}
              onDragOver={(e) => {
                if (drag == null) return;
                e.preventDefault();
                e.dataTransfer.dropEffect = "move";
              }}
              onDrop={(e) => {
                e.preventDefault();
                if (drag != null) moveTo(drag, i);
                setDrag(null);
              }}
              onDragEnd={() => setDrag(null)}
              className={`group relative bg-paper transition ${canEdit ? "cursor-grab active:cursor-grabbing" : ""} ${drag === i ? "opacity-40" : ""} ${drag != null && drag !== i ? "outline-dashed outline-1 outline-gold" : ""}`}
            >
              <div className="aspect-[4/3] overflow-hidden">
                {url && (
                  <img
                    src={url}
                    alt=""
                    loading="lazy"
                    draggable={false}
                    className="h-full w-full object-cover"
                  />
                )}
              </div>
              {i === 0 && (
                <span className="absolute left-2 top-2 inline-flex items-center gap-1 bg-gold px-2 py-0.5 text-[10px] font-bold text-ink">
                  <Star className="size-3 fill-current" /> HOOFDFOTO
                </span>
              )}
              {canEdit && (
                <figcaption className="flex items-center justify-between gap-1 p-1">
                  <div className="flex gap-1">
                    <button
                      type="button"
                      aria-label="Naar voren"
                      title="Naar voren"
                      disabled={busy || i === 0}
                      onClick={() => moveTo(i, i - 1)}
                      className="p-1 disabled:opacity-30"
                    >
                      <ArrowLeft className="size-4" />
                    </button>
                    <button
                      type="button"
                      aria-label="Naar achteren"
                      title="Naar achteren"
                      disabled={busy || i === shown.length - 1}
                      onClick={() => moveTo(i, i + 1)}
                      className="p-1 disabled:opacity-30"
                    >
                      <ArrowRight className="size-4" />
                    </button>
                    {i > 0 && (
                      <button
                        type="button"
                        aria-label="Hoofdfoto maken"
                        title="Hoofdfoto maken"
                        disabled={busy}
                        onClick={() => moveTo(i, 0)}
                        className="p-1 text-gold-ink"
                      >
                        <Star className="size-4" />
                      </button>
                    )}
                  </div>
                  <div className="flex gap-1">
                    {url && (
                      <a
                        href={url}
                        target="_blank"
                        rel="noreferrer"
                        className="p-1"
                        aria-label="Openen"
                        title="Openen"
                      >
                        <ExternalLink className="size-4" />
                      </a>
                    )}
                    <button
                      type="button"
                      aria-label="Verwijderen"
                      title="Verwijderen"
                      disabled={busy}
                      onClick={() => window.confirm("Deze foto verwijderen?") && void remove(img)}
                      className="p-1 text-destructive"
                    >
                      <Trash2 className="size-4" />
                    </button>
                  </div>
                </figcaption>
              )}
            </figure>
          );
        })}
      </div>
      {canEdit && hidden.length > 0 && (
        <div className="mt-8 border-t border-line pt-5">
          <p className="text-sm text-muted-foreground">
            Verwijderde feedfoto's ({hidden.length}): ze komen niet terug bij de volgende import.
          </p>
          <div className="mt-3 grid grid-cols-3 gap-3 sm:grid-cols-5 lg:grid-cols-8">
            {hidden.map((img) => (
              <figure key={img.id} className="bg-paper">
                <div className="aspect-[4/3] overflow-hidden opacity-50 grayscale">
                  {imageUrl(img) && (
                    <img
                      src={imageUrl(img)!}
                      alt=""
                      loading="lazy"
                      className="h-full w-full object-cover"
                    />
                  )}
                </div>
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => void restore(img)}
                  className="w-full p-1 text-xs underline underline-offset-4"
                >
                  Terugzetten
                </button>
              </figure>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}

const PRIVATE: Array<[string, string]> = [
  ["owner_name", "Naam eigenaar / promotor"],
  ["owner_phone", "Telefoon"],
  ["owner_email", "E-mail"],
  ["owner_price", "Prijs eigenaar (€)"],
  ["commission_pct", "Commissie (%)"],
  ["commission_amount", "Commissie (€)"],
  ["address", "Adres"],
  ["cadastral_ref", "Kadastrale referentie"],
  ["community_fees", "Gemeenschapskosten (€/maand)"],
  ["ibi_tax", "IBI (€/jaar)"],
  ["keys_info", "Sleutels"],
];

function PrivateTab({ id, canEdit }: { id: number; canEdit: boolean }) {
  const qc = useQueryClient();
  const [form, setForm] = useState<Record<string, string>>({});
  const [saved, setSaved] = useState(false);
  const data = useQuery({
    queryKey: ["pms", "property-private", id],
    queryFn: async () => {
      const { data, error } = await db
        .from("property_private")
        .select("*")
        .eq("property_id", id)
        .maybeSingle();
      if (error) throw error;
      return (data ?? {}) as Record<string, unknown>;
    },
  });
  useEffect(() => {
    if (data.data)
      setForm(
        Object.fromEntries(
          [...PRIVATE.map(([k]) => k), "notes"].map((k) => [
            k,
            data.data[k] == null ? "" : String(data.data[k]),
          ]),
        ),
      );
  }, [data.data]);

  const save = useMutation({
    mutationFn: async () => {
      const numeric = new Set([
        "owner_price",
        "commission_pct",
        "commission_amount",
        "community_fees",
        "ibi_tax",
      ]);
      const row = Object.fromEntries(
        Object.entries(form).map(([k, v]) => [
          k,
          v.trim() === "" ? null : numeric.has(k) ? Number(v.replace(",", ".")) : v,
        ]),
      );
      const res = await db
        .from("property_private")
        .upsert({ property_id: id, ...row }, { onConflict: "property_id" });
      if (res.error) throw res.error;
    },
    onSuccess: () => {
      setSaved(true);
      setTimeout(() => setSaved(false), 2500);
      void qc.invalidateQueries({ queryKey: ["pms", "property-private", id] });
    },
  });

  return (
    <form
      className="bg-white p-5"
      onSubmit={(e) => {
        e.preventDefault();
        save.mutate();
      }}
    >
      <p className="mb-4 text-xs text-muted-foreground">
        Interne gegevens; nooit zichtbaar op de website.
      </p>
      <div className="grid gap-x-6 gap-y-4 sm:grid-cols-2 lg:grid-cols-3">
        {PRIVATE.map(([k, label]) => (
          <div key={k} className="space-y-1.5">
            <Label htmlFor={`p-${k}`}>{label}</Label>
            <Input
              id={`p-${k}`}
              value={form[k] ?? ""}
              disabled={!canEdit}
              onChange={(e) => setForm((f) => ({ ...f, [k]: e.target.value }))}
            />
          </div>
        ))}
      </div>
      <div className="mt-4 space-y-1.5">
        <Label htmlFor="p-notes">Notities</Label>
        <textarea
          id="p-notes"
          rows={5}
          value={form["notes"] ?? ""}
          disabled={!canEdit}
          onChange={(e) => setForm((f) => ({ ...f, notes: e.target.value }))}
          className="w-full border border-input bg-white px-3 py-2 text-sm"
        />
      </div>
      {save.error && <SchemaHint error={save.error} />}
      {canEdit && (
        <div className="mt-6 flex items-center gap-3">
          <Button type="submit" disabled={save.isPending}>
            {save.isPending ? "Opslaan…" : "Opslaan"}
          </Button>
          {saved && <span className="text-sm text-gold-ink">Opgeslagen.</span>}
        </div>
      )}
    </form>
  );
}
