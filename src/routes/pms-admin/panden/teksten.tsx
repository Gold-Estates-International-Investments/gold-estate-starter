import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { PandenTabs } from "@/components/pms/panden-tabs";
import { createFileRoute } from "@tanstack/react-router";
import { ListChecks, Play, RotateCcw, Sparkles, X } from "lucide-react";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { usePmsAuth } from "@/lib/pms/auth";
import { db, formatDate } from "@/lib/pms/db";
import { startRewriteNow } from "@/lib/pms/rewrite.functions";
import { SchemaHint } from "@/lib/pms/schema-hint";
import { RewriteProgressCard } from "@/components/pms/rewrite-progress";
import { DescriptionWithNearby, readNearby, type NearbyLocale } from "@/components/pms/nearby";
import { MAX_PICK, requestRewrite, resolveProperties } from "@/lib/pms/rewrite-request";

export const Route = createFileRoute("/pms-admin/panden/teksten")({
  component: TextsPage,
});

const STATUSES = [
  { key: "pending", label: "Wachten op tekst" },
  { key: "queued", label: "Bezig (batch)" },
  { key: "done", label: "Klaar" },
  { key: "failed", label: "Mislukt" },
] as const;

const LANGS = [
  ["nl-be", "BE"],
  ["nl", "NL"],
  ["en", "EN"],
  ["fr", "FR"],
  ["es", "ES"],
  ["pl", "PL"],
  ["de", "DE"],
] as const;

/** Rough cost per home with Claude Opus 5.5 on the Batch API (see docs/pms/README.md). */
const COST_PER_HOME_EUR = 0.055;

interface Rewritten {
  id: number;
  reference: string;
  town: string | null;
  text_generated_at: string | null;
}

function TextsPage() {
  const auth = usePmsAuth();
  const qc = useQueryClient();
  const [pilot, setPilot] = useState(20);
  const [message, setMessage] = useState<string | null>(null);
  const [open, setOpen] = useState<number | null>(null);
  const [pick, setPick] = useState("");
  const [missing, setMissing] = useState<string[]>([]);
  const refresh = () => qc.invalidateQueries({ queryKey: ["pms", "texts"] });

  const counts = useQuery({
    queryKey: ["pms", "texts", "counts"],
    queryFn: async () => {
      const out: Record<string, number> = {};
      for (const s of STATUSES) {
        const { count, error } = await db
          .from("properties")
          .select("id", { count: "exact", head: true })
          .in("source", ["feed", "mediaelx"])
          .is("archived_at", null)
          // Only homes that are online: offline ones get their text when they go online.
          .eq("published", true)
          .eq("text_status", s.key);
        if (error) throw error;
        out[s.key] = count ?? 0;
      }
      const settings = await db.from("pms_settings").select("key, value");
      if (settings.error) throw settings.error;
      const map = Object.fromEntries((settings.data ?? []).map((r) => [r.key, r.value]));
      return {
        counts: out,
        enabled: map["rewrite_enabled"] === true,
        request: map["rewrite_request"] as
          { limit: number; ids?: number[]; requested_at: string } | undefined,
      };
    },
    refetchInterval: 30_000,
  });

  const recent = useQuery({
    queryKey: ["pms", "texts", "recent"],
    queryFn: async () => {
      const { data, error } = await db
        .from("properties")
        .select("id, reference, town, text_generated_at")
        .eq("text_status", "done")
        .in("source", ["feed", "mediaelx"])
        .order("text_generated_at", { ascending: false })
        .limit(30);
      if (error) throw error;
      return (data ?? []) as Rewritten[];
    },
  });

  const failed = useQuery({
    queryKey: ["pms", "texts", "failed"],
    queryFn: async () => {
      const { data, error } = await db
        .from("properties")
        .select("id, reference, town, text_error")
        .eq("text_status", "failed")
        .is("archived_at", null)
        .limit(20);
      if (error) throw error;
      return data ?? [];
    },
  });

  async function saveSetting(key: string, value: unknown) {
    const res = await db.from("pms_settings").upsert({
      key,
      value,
      updated_by: auth.session?.user.id,
      updated_at: new Date().toISOString(),
    });
    if (res.error) throw res.error;
  }

  async function startNow(): Promise<string> {
    const r = await startRewriteNow();
    if (!r.started)
      return 'Gepland: start vannacht automatisch. Direct starten kan in GitHub (Actions → PMS import → mode "rewrite"), of hier zodra de sleutel GITHUB_DISPATCH_TOKEN in AI Studio staat.';
    return `Gestart in GitHub (${r.target}). Resultaten verschijnen hier binnen ongeveer een uur.`;
  }

  const runPilot = useMutation({
    mutationFn: async () => {
      await saveSetting("rewrite_request", {
        limit: pilot,
        requested_at: new Date().toISOString(),
      });
      return startNow();
    },
    onSuccess: (m) => {
      setMessage(m);
      void refresh();
    },
  });

  const toggle = useMutation({
    mutationFn: (enabled: boolean) => saveSetting("rewrite_enabled", enabled),
    onSuccess: refresh,
  });

  const runAll = useMutation({
    mutationFn: startNow,
    onSuccess: (m) => setMessage(m),
  });

  const redo = useMutation({
    mutationFn: (id: number) => requestRewrite([id], auth.session?.user.id),
    onSuccess: (m) => {
      setOpen(null);
      setMessage(m);
      void refresh();
    },
  });

  const runPick = useMutation({
    mutationFn: async () => {
      const { found, missing } = await resolveProperties(pick);
      setMissing(missing);
      if (!found.length) return "Geen panden gevonden voor wat je invulde.";
      if (
        !window.confirm(
          `${found.length} ${found.length === 1 ? "pand" : "panden"} (opnieuw) laten herschrijven? Kost ongeveer € ${(found.length * COST_PER_HOME_EUR).toFixed(2).replace(".", ",")}. Teksten die je zelf hebt opgeslagen (vergrendeld) blijven staan.`,
        )
      )
        return null;
      return requestRewrite(
        found.map((f) => f.id),
        auth.session?.user.id,
      );
    },
    onSuccess: (m) => {
      if (!m) return;
      setMessage(m);
      setPick("");
      void refresh();
    },
  });

  const c = counts.data?.counts;
  const pending = (c?.["pending"] ?? 0) + (c?.["failed"] ?? 0);
  const err =
    counts.error ??
    recent.error ??
    runPilot.error ??
    toggle.error ??
    runAll.error ??
    redo.error ??
    runPick.error;

  return (
    <div className="wrap py-8 md:py-12">
      <PandenTabs />
      <p className="label text-gold-ink">Unieke content</p>
      <h1 className="mt-2 text-4xl font-light tracking-[-0.03em] md:text-5xl">Teksten</h1>
      <p className="mt-2 max-w-2xl text-sm text-muted-foreground">
        Feedteksten staan op honderden andere sites. Claude Opus 5.5 schrijft voor elk pand (feeds
        én eigen projecten) nieuwe, rijke en commerciële teksten in 7 talen, met Vlaams apart. Pas
        hier aan of het automatisch gebeurt, start een proef en lees het resultaat na.
      </p>

      {err && <SchemaHint error={err} />}
      {message && <p className="mt-4 bg-white p-4 text-sm">{message}</p>}

      <RewriteProgressCard />

      <div className="mt-8 grid grid-cols-2 gap-px border border-line bg-line md:grid-cols-4">
        {STATUSES.map((s) => (
          <div key={s.key} className="bg-white px-5 py-4">
            <div className="label text-muted-foreground">{s.label}</div>
            <div className="num mt-2 text-3xl font-light">
              {c ? c[s.key]?.toLocaleString("nl-BE") : "…"}
            </div>
          </div>
        ))}
      </div>

      {auth.isAdmin && (
        <div className="mt-8 grid gap-4 lg:grid-cols-2">
          <section className="bg-white p-5">
            <h2 className="label text-gold-ink">1. Proef</h2>
            <p className="mt-2 text-sm text-muted-foreground">
              Laat een aantal panden herschrijven die nog geen nieuwe tekst hebben (reeds
              herschreven panden worden overgeslagen) en lees ze hieronder na. Kost ongeveer €{" "}
              {(pilot * COST_PER_HOME_EUR).toFixed(2).replace(".", ",")}.
            </p>
            <div className="mt-4 flex flex-wrap items-center gap-2">
              <input
                type="number"
                min={1}
                max={200}
                value={pilot}
                onChange={(e) => setPilot(Math.max(1, Math.min(200, Number(e.target.value) || 1)))}
                className="h-9 w-24 border border-input bg-white px-3 text-sm"
                aria-label="Aantal panden"
              />
              <Button
                onClick={() => runPilot.mutate()}
                disabled={runPilot.isPending || pending === 0}
              >
                <Sparkles className="size-4" /> {runPilot.isPending ? "Bezig…" : "Proef starten"}
              </Button>
            </div>
            {counts.data?.request && (
              <p className="mt-3 text-xs text-muted-foreground">
                Aangevraagd: {counts.data.request.limit} {counts.data.request.ids ? "gekozen " : ""}
                panden ({formatDate(counts.data.request.requested_at)}).
              </p>
            )}
          </section>

          <section className="bg-white p-5">
            <h2 className="label text-gold-ink">2. Alles en daarna automatisch</h2>
            <p className="mt-2 text-sm text-muted-foreground">
              {pending.toLocaleString("nl-BE")} panden wachten. Eenmalig ongeveer €{" "}
              {Math.round(pending * COST_PER_HOME_EUR).toLocaleString("nl-BE")}; daarna alleen
              nieuwe en gewijzigde panden, elke nacht.
            </p>
            <label className="mt-4 flex items-center gap-3 text-sm">
              <input
                type="checkbox"
                checked={counts.data?.enabled ?? false}
                disabled={toggle.isPending || !counts.data}
                onChange={(e) => {
                  if (
                    e.target.checked &&
                    !window.confirm(
                      `Automatisch herschrijven aanzetten? De eerste keer gaat het om ${pending.toLocaleString("nl-BE")} panden (± € ${Math.round(pending * COST_PER_HOME_EUR)}).`,
                    )
                  )
                    return;
                  toggle.mutate(e.target.checked);
                }}
              />
              Automatisch herschrijven (elke nacht)
            </label>
            {counts.data?.enabled && (
              <Button
                className="mt-4"
                variant="outline"
                onClick={() => runAll.mutate()}
                disabled={runAll.isPending}
              >
                <Play className="size-4" />{" "}
                {runAll.isPending ? "Bezig…" : "Nu starten in plaats van vannacht"}
              </Button>
            )}
          </section>

          <section className="bg-white p-5 lg:col-span-2">
            <h2 className="label flex items-center gap-2 text-gold-ink">
              <ListChecks className="size-4" /> 3. Zelf kiezen
            </h2>
            <p className="mt-2 text-sm text-muted-foreground">
              Plak referenties (nieuw of oud) of ID's, gescheiden door spaties, komma's of nieuwe
              regels. Deze panden worden meteen (opnieuw) herschreven, ook als ze al een AI-tekst
              hebben. Zelf opgeslagen teksten blijven staan. Max. {MAX_PICK} per keer; ook mogelijk
              via de knop op de pagina van een pand.
            </p>
            <textarea
              value={pick}
              onChange={(e) => setPick(e.target.value)}
              rows={3}
              placeholder="Bv. GE_PEN_TENER_I7274, GE_VIL_ALICA_I7301 of 100012"
              className="mt-3 w-full border border-input bg-white p-3 text-sm"
              aria-label="Referenties of ID's"
            />
            <div className="mt-2 flex flex-wrap items-center gap-3">
              <Button onClick={() => runPick.mutate()} disabled={runPick.isPending || !pick.trim()}>
                <Sparkles className="size-4" /> {runPick.isPending ? "Bezig…" : "Herschrijven"}
              </Button>
              {missing.length > 0 && (
                <span className="text-xs text-destructive">
                  Niet gevonden: {missing.slice(0, 10).join(", ")}
                  {missing.length > 10 ? ` en ${missing.length - 10} meer` : ""}
                </span>
              )}
            </div>
          </section>
        </div>
      )}

      <h2 className="label mt-12 border-b-2 border-ink pb-3 text-gold-ink">Laatst herschreven</h2>
      <div className="overflow-x-auto bg-white">
        <table className="w-full min-w-[560px] text-sm">
          <tbody>
            {(recent.data ?? []).map((r) => (
              <tr
                key={r.id}
                className="cursor-pointer border-b border-line last:border-0 hover:bg-paper"
                onClick={() => setOpen(r.id)}
              >
                <td className="px-4 py-3 font-medium">{r.reference}</td>
                <td className="px-4 py-3">{r.town}</td>
                <td className="px-4 py-3 text-xs text-muted-foreground">
                  {formatDate(r.text_generated_at)}
                </td>
                <td className="px-4 py-3 text-right text-xs underline underline-offset-4">
                  Bekijken
                </td>
              </tr>
            ))}
            {recent.data && recent.data.length === 0 && (
              <tr>
                <td className="px-4 py-6 text-center text-muted-foreground">
                  Nog geen herschreven panden.
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>

      {failed.data && failed.data.length > 0 && (
        <>
          <h2 className="label mt-10 border-b-2 border-ink pb-3 text-gold-ink">
            Mislukt (wordt opnieuw geprobeerd)
          </h2>
          <ul className="bg-white text-sm">
            {failed.data.map((f) => (
              <li key={f.id} className="border-b border-line px-4 py-2 last:border-0">
                <strong>{f.reference}</strong> · {f.town} —{" "}
                <span className="text-muted-foreground">{f.text_error}</span>
              </li>
            ))}
          </ul>
        </>
      )}

      {open !== null && (
        <TextsDialog
          id={open}
          onClose={() => setOpen(null)}
          onRedo={() => redo.mutate(open)}
          canEdit={auth.isAdmin}
        />
      )}
    </div>
  );
}

function TextsDialog({
  id,
  onClose,
  onRedo,
  canEdit,
}: {
  id: number;
  onClose: () => void;
  onRedo: () => void;
  canEdit: boolean;
}) {
  const [lang, setLang] = useState<string>("nl-be");
  const data = useQuery({
    queryKey: ["pms", "texts", "detail", id],
    queryFn: async () => {
      const [t, s, p] = await Promise.all([
        db
          .from("property_translations")
          .select("locale, title, description, seo_title, seo_description, origin")
          .eq("property_id", id),
        db.from("property_source_texts").select("locale, title, description").eq("property_id", id),
        db.from("properties").select("*").eq("id", id).single(),
      ]);
      if (t.error) throw t.error;
      return { t: t.data ?? [], s: s.data ?? [], p: p.data };
    },
  });
  const tr = data.data?.t.find((x) => x.locale === lang);
  const src =
    data.data?.s.find((x) => x.locale === "en" && x.description) ??
    data.data?.s.find((x) => x.description);

  return (
    <div className="fixed inset-0 z-[60] grid place-items-center bg-ink/40 p-4" onClick={onClose}>
      <div
        onClick={(e) => e.stopPropagation()}
        className="max-h-[90vh] w-full max-w-5xl overflow-y-auto bg-white p-6"
      >
        <div className="flex items-start justify-between gap-4">
          <div>
            <p className="label text-gold-ink">{data.data?.p?.reference}</p>
            <p className="text-sm text-muted-foreground">
              {[data.data?.p?.town, data.data?.p?.province].filter(Boolean).join(", ")}
            </p>
          </div>
          <button type="button" onClick={onClose} aria-label="Sluiten">
            <X className="size-5" />
          </button>
        </div>
        <div className="mt-4 flex flex-wrap gap-1">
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
        <div className="mt-5 grid gap-6 lg:grid-cols-[1.4fr_1fr]">
          <div>
            <h3 className="text-2xl font-light">{tr?.title ?? "—"}</h3>
            <p className="mt-1 text-xs text-muted-foreground">{tr?.title?.length ?? 0} tekens</p>
            <div className="mt-3 border-l-2 border-gold pl-3 text-sm">
              <div className="text-[#1a0dab]">{tr?.seo_title}</div>
              <div className="text-muted-foreground">{tr?.seo_description}</div>
            </div>
            <div className="mt-4">
              <DescriptionWithNearby
                html={tr?.description ?? ""}
                places={readNearby((data.data?.p as { nearby?: unknown } | null)?.nearby)}
                locale={lang as NearbyLocale}
              />
            </div>
          </div>
          <aside className="bg-paper p-4 text-xs">
            <p className="label text-muted-foreground">
              Brontekst uit de feed ({src?.locale ?? "—"})
            </p>
            <p className="mt-2 font-semibold">{src?.title}</p>
            <p className="mt-2 whitespace-pre-line text-muted-foreground">
              {(src?.description ?? "").replace(/<[^>]+>/g, " ").slice(0, 2500)}
            </p>
          </aside>
        </div>
        {canEdit && (
          <div className="mt-6 flex gap-2">
            <Button variant="outline" onClick={onRedo}>
              <RotateCcw className="size-4" /> Nu opnieuw laten herschrijven
            </Button>
          </div>
        )}
      </div>
    </div>
  );
}
