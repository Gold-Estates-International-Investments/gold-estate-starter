import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Link, createFileRoute, useNavigate } from "@tanstack/react-router";
import { ArrowDown, ArrowLeft, ArrowUp, ExternalLink, ImagePlus, Lock, Trash2 } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { usePmsAuth } from "@/lib/pms/auth";
import { db, formatDate, formatEuro } from "@/lib/pms/db";
import { imageUrl, type PropertyImage } from "@/lib/pms/property-media";
import { SchemaHint } from "@/lib/pms/schema-hint";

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
  ["sold", "Verkocht", "bool"],
  ["reserved", "Gereserveerd", "bool"],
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
        .select("*, property_images(id, position, source_url, storage_path)")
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
            </div>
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

          <div className="mt-6">
            {tab === "general" && <GeneralTab p={p} canEdit={auth.isEditor} onSaved={refresh} />}
            {tab === "texts" && <TextsTab id={id} canEdit={auth.isEditor} />}
            {tab === "photos" && <PhotosTab p={p} canEdit={auth.isEditor} onChanged={refresh} />}
            {tab === "private" && <PrivateTab id={id} canEdit={auth.isEditor} />}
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

function TextsTab({ id, canEdit }: { id: number; canEdit: boolean }) {
  const qc = useQueryClient();
  const [lang, setLang] = useState<string>("nl-be");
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
            <Label htmlFor="t-desc">Omschrijving (HTML)</Label>
            <textarea
              id="t-desc"
              rows={14}
              value={draft.description ?? ""}
              disabled={!canEdit}
              onChange={(e) => set("description", e.target.value)}
              className="w-full border border-input bg-white px-3 py-2 font-mono text-xs"
            />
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
  const images = p.property_images ?? [];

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
    }
  }

  const move = (idx: number, dir: -1 | 1) =>
    run(async () => {
      const a = images[idx];
      const b = images[idx + dir];
      if (!a || !b) return;
      const r1 = await db.from("property_images").update({ position: b.position }).eq("id", a.id);
      const r2 = await db.from("property_images").update({ position: a.position }).eq("id", b.id);
      if (r1.error) throw r1.error;
      if (r2.error) throw r2.error;
    });

  const remove = (img: PropertyImage) =>
    run(async () => {
      if (img.storage_path) await db.storage.from("property-images").remove([img.storage_path]);
      const res = await db.from("property_images").delete().eq("id", img.id);
      if (res.error) throw res.error;
    });

  const upload = (files: FileList | null) =>
    run(async () => {
      if (!files?.length) return;
      let pos = images.reduce((m, i) => Math.max(m, i.position), -1);
      for (const file of Array.from(files)) {
        if (!file.type.startsWith("image/")) continue;
        const ext = (file.name.split(".").pop() || "jpg").toLowerCase();
        const path = `${p.id}/${Date.now()}-${Math.random().toString(36).slice(2, 8)}.${ext}`;
        const up = await db.storage
          .from("property-images")
          .upload(path, file, { contentType: file.type });
        if (up.error) throw up.error;
        pos += 1;
        const ins = await db
          .from("property_images")
          .insert({ property_id: p.id, position: pos, storage_path: path });
        if (ins.error) throw ins.error;
      }
    });

  return (
    <div className="bg-white p-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="text-sm text-muted-foreground">
          {images.length} foto's. De eerste foto is de hoofdfoto.
          {p.source === "feed" && " Feedfoto's worden elke nacht opnieuw uit de feed overgenomen."}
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
      <div className="mt-5 grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5">
        {images.map((img, i) => {
          const url = imageUrl(img);
          return (
            <figure key={img.id} className="group relative bg-paper">
              <div className="aspect-[4/3] overflow-hidden">
                {url && (
                  <img src={url} alt="" loading="lazy" className="h-full w-full object-cover" />
                )}
              </div>
              {i === 0 && (
                <span className="absolute left-2 top-2 bg-gold px-2 py-0.5 text-[10px] font-bold text-ink">
                  HOOFDFOTO
                </span>
              )}
              {canEdit && (
                <figcaption className="flex items-center justify-between gap-1 p-1">
                  <div className="flex gap-1">
                    <button
                      type="button"
                      aria-label="Naar voren"
                      disabled={busy || i === 0}
                      onClick={() => void move(i, -1)}
                      className="p-1 disabled:opacity-30"
                    >
                      <ArrowUp className="size-4" />
                    </button>
                    <button
                      type="button"
                      aria-label="Naar achteren"
                      disabled={busy || i === images.length - 1}
                      onClick={() => void move(i, 1)}
                      className="p-1 disabled:opacity-30"
                    >
                      <ArrowDown className="size-4" />
                    </button>
                  </div>
                  <div className="flex gap-1">
                    {url && (
                      <a
                        href={url}
                        target="_blank"
                        rel="noreferrer"
                        className="p-1"
                        aria-label="Openen"
                      >
                        <ExternalLink className="size-4" />
                      </a>
                    )}
                    <button
                      type="button"
                      aria-label="Verwijderen"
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
