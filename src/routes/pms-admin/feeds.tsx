import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { createFileRoute } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { ExternalLink, Pencil, Plus, Rss } from "lucide-react";
import { useState, type FormEvent } from "react";
import { Fold } from "@/components/pms/ux";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { usePmsAuth } from "@/lib/pms/auth";
import { alnairPhotosCopy, alnairPhotosLeft } from "@/lib/pms/alnair-photos.functions";
import { db, formatDate } from "@/lib/pms/db";
import { SchemaHint } from "@/lib/pms/schema-hint";

export const Route = createFileRoute("/pms-admin/feeds")({
  component: FeedsPage,
});

type FeedFormat = "kyero" | "redsp" | "inmovilla" | "resales_online" | "mediaelx";

interface Feed {
  id: number;
  name: string;
  prefix: string;
  format: FeedFormat;
  url: string;
  active: boolean;
  auto_publish: boolean;
  /** db/pms/041: show this feed's resale homes on the website. Undefined before 041. */
  show_resale?: boolean;
  mediaelx_partner: string | null;
  source_count: number | null;
  source_latest_date: string | null;
  source_checked_at: string | null;
  last_run_at: string | null;
  last_status: "running" | "success" | "failed" | null;
  last_count: number | null;
  last_error: string | null;
  notes: string | null;
}

interface FeedRow extends Feed {
  inPms: number;
  online: number;
}

const FORMAT_LABELS: Record<FeedFormat, string> = {
  kyero: "Kyero",
  redsp: "REDSP",
  inmovilla: "Inmovilla",
  resales_online: "Resales-online",
  mediaelx: "Mediaelx",
};

async function countProps(feedId: number, onlineOnly: boolean) {
  let q = db
    .from("properties")
    .select("id", { count: "exact", head: true })
    .eq("feed_id", feedId)
    .is("archived_at", null);
  if (onlineOnly) q = q.eq("published", true);
  const { count, error } = await q;
  if (error) throw error;
  return count ?? 0;
}

function FeedsPage() {
  const auth = usePmsAuth();
  const qc = useQueryClient();
  const [editing, setEditing] = useState<Feed | "new" | null>(null);

  const feeds = useQuery({
    queryKey: ["pms", "feeds"],
    queryFn: async (): Promise<FeedRow[]> => {
      const { data, error } = await db
        .from("feeds")
        .select("*")
        .order("active", { ascending: false })
        .order("name");
      if (error) throw error;
      return Promise.all(
        ((data ?? []) as Feed[]).map(async (f) => ({
          ...f,
          inPms: await countProps(f.id, false),
          online: await countProps(f.id, true),
        })),
      );
    },
  });

  const runs = useQuery({
    queryKey: ["pms", "import-runs"],
    queryFn: async () => {
      const { data, error } = await db
        .from("import_runs")
        .select(
          "id, feed_id, started_at, finished_at, status, created_count, updated_count, removed_count, error_count",
        )
        .order("started_at", { ascending: false })
        .limit(15);
      if (error) throw error;
      return data ?? [];
    },
  });

  const toggle = useMutation({
    mutationFn: async ({ id, active }: { id: number; active: boolean }) => {
      const res = await db.from("feeds").update({ active }).eq("id", id);
      if (res.error) throw res.error;
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: ["pms", "feeds"] }),
  });

  const rows = feeds.data ?? [];
  const totals = rows.reduce(
    (t, f) => ({
      source: t.source + (f.active ? (f.source_count ?? 0) : 0),
      inPms: t.inPms + f.inPms,
      online: t.online + f.online,
    }),
    { source: 0, inPms: 0, online: 0 },
  );
  const feedName = new Map(rows.map((f) => [f.id, f.name]));

  return (
    <div className="wrap py-8 md:py-12">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="label text-gold-ink">Import</p>
          <h1 className="mt-2 text-4xl font-light tracking-[-0.03em] md:text-5xl">Feeds</h1>
          <p className="mt-2 max-w-2xl text-sm text-muted-foreground">
            Partnerfeeds worden elke nacht automatisch opgehaald. Inactieve feeds worden alleen
            geteld; hun panden komen niet online. De URL blijft bewaard.
          </p>
        </div>
        {auth.isAdmin && (
          <Button onClick={() => setEditing("new")}>
            <Plus className="size-4" /> Feed toevoegen
          </Button>
        )}
      </div>

      {feeds.error && <SchemaHint error={feeds.error} />}
      {toggle.error && <SchemaHint error={toggle.error} />}

      <div className="mt-8 grid grid-cols-3 gap-px border border-line bg-line md:max-w-2xl">
        {[
          { label: "In actieve feeds", value: totals.source },
          { label: "In het PMS", value: totals.inPms },
          { label: "Online", value: totals.online },
        ].map((t) => (
          <div key={t.label} className="bg-white px-5 py-4">
            <div className="label text-muted-foreground">{t.label}</div>
            <div className="num mt-2 text-3xl font-light">
              {feeds.data ? t.value.toLocaleString("nl-BE") : "…"}
            </div>
          </div>
        ))}
      </div>

      {auth.isAdmin && <AlnairPhotos />}

      <div className="mt-8 grid gap-4 lg:grid-cols-2">
        {rows.map((f) => (
          <article key={f.id} className={`bg-white p-5 ${f.active ? "" : "opacity-75"}`}>
            <div className="flex items-start justify-between gap-3">
              <div className="flex min-w-0 items-center gap-3">
                <span
                  className={`grid size-9 shrink-0 place-items-center rounded-full ${f.active ? "bg-ink text-gold-hi" : "bg-paper text-muted-foreground"}`}
                >
                  <Rss className="size-4" />
                </span>
                <div className="min-w-0">
                  <h2 className="truncate text-lg font-semibold">{f.name}</h2>
                  <div className="text-xs text-muted-foreground">
                    {f.prefix} · {FORMAT_LABELS[f.format]} · ID {f.id}
                  </div>
                </div>
              </div>
              <span
                className={`shrink-0 px-2 py-0.5 text-xs font-semibold ${f.active ? "bg-emerald-50 text-emerald-800" : "bg-paper text-muted-foreground"}`}
              >
                {f.active ? "Actief" : "Inactief"}
              </span>
            </div>

            <dl className="mt-5 grid grid-cols-3 gap-3 text-sm">
              <div>
                <dt className="label !text-[10px] text-muted-foreground">In de feed</dt>
                <dd className="num mt-1 text-2xl font-light">
                  {f.source_count?.toLocaleString("nl-BE") ?? "—"}
                </dd>
              </div>
              <div>
                <dt className="label !text-[10px] text-muted-foreground">In het PMS</dt>
                <dd className="num mt-1 text-2xl font-light">{f.inPms.toLocaleString("nl-BE")}</dd>
              </div>
              <div>
                <dt className="label !text-[10px] text-muted-foreground">Online</dt>
                <dd className="num mt-1 text-2xl font-light">{f.online.toLocaleString("nl-BE")}</dd>
              </div>
            </dl>

            <div className="mt-4 space-y-1 text-xs text-muted-foreground">
              <div>
                Nieuwste pand in feed: {f.source_latest_date ?? "—"} · Gecontroleerd:{" "}
                {formatDate(f.source_checked_at)}
              </div>
              <div>
                Laatste import: {formatDate(f.last_run_at)}
                {f.last_status
                  ? ` (${f.last_status === "success" ? "gelukt" : f.last_status === "failed" ? "met fouten" : "bezig"})`
                  : ""}
              </div>
              {f.last_error && <div className="text-destructive">Fout: {f.last_error}</div>}
              {f.notes && <div className="text-ink">{f.notes}</div>}
            </div>

            <div className="mt-4 flex flex-wrap items-center gap-2">
              <a
                href={f.url}
                target="_blank"
                rel="noreferrer"
                className="pms-chip motion-nudge !h-8 text-xs"
              >
                <ExternalLink className="pms-ico !size-4" /> URL openen
              </a>
              {auth.isAdmin && (
                <>
                  <button
                    type="button"
                    className="pms-chip motion-pop !h-8 text-xs"
                    onClick={() => setEditing(f)}
                  >
                    <Pencil className="pms-ico !size-4" /> Wijzigen
                  </button>
                  <label className="ml-auto flex cursor-pointer items-center gap-2 text-xs">
                    <input
                      type="checkbox"
                      checked={f.active}
                      disabled={toggle.isPending}
                      onChange={(e) => toggle.mutate({ id: f.id, active: e.target.checked })}
                    />
                    Actief
                  </label>
                </>
              )}
            </div>
          </article>
        ))}
      </div>

      <Fold title="Laatste imports" hint="logboek per feed">
        <div className="overflow-x-auto bg-white">
          <table className="w-full min-w-[720px] text-sm">
            <thead className="text-left text-xs text-muted-foreground">
              <tr className="border-b border-line">
                <th className="px-4 py-3 font-medium">Gestart</th>
                <th className="px-4 py-3 font-medium">Feed</th>
                <th className="px-4 py-3 font-medium">Status</th>
                <th className="px-4 py-3 text-right font-medium">Nieuw</th>
                <th className="px-4 py-3 text-right font-medium">Gewijzigd</th>
                <th className="px-4 py-3 text-right font-medium">Verwijderd</th>
                <th className="px-4 py-3 text-right font-medium">Fouten</th>
              </tr>
            </thead>
            <tbody>
              {(runs.data ?? []).map((r) => (
                <tr key={r.id} className="border-b border-line last:border-0">
                  <td className="px-4 py-3">{formatDate(r.started_at)}</td>
                  <td className="px-4 py-3">{feedName.get(r.feed_id) ?? r.feed_id}</td>
                  <td className="px-4 py-3">
                    {r.status === "success"
                      ? "Gelukt"
                      : r.status === "failed"
                        ? "Met fouten"
                        : "Bezig"}
                  </td>
                  <td className="num px-4 py-3 text-right">{r.created_count}</td>
                  <td className="num px-4 py-3 text-right">{r.updated_count}</td>
                  <td className="num px-4 py-3 text-right">{r.removed_count}</td>
                  <td className="num px-4 py-3 text-right">{r.error_count}</td>
                </tr>
              ))}
              {runs.data && runs.data.length === 0 && (
                <tr>
                  <td colSpan={7} className="px-4 py-6 text-center text-muted-foreground">
                    Nog geen imports. De eerste start na het instellen van de importsleutel.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </Fold>

      {editing && (
        <FeedDialog
          feed={editing === "new" ? null : editing}
          onClose={() => setEditing(null)}
          onSaved={() => {
            setEditing(null);
            void qc.invalidateQueries({ queryKey: ["pms", "feeds"] });
          }}
        />
      )}
    </div>
  );
}

function FeedDialog({
  feed,
  onClose,
  onSaved,
}: {
  feed: Feed | null;
  onClose: () => void;
  onSaved: () => void;
}) {
  const [form, setForm] = useState({
    name: feed?.name ?? "",
    url: feed?.url ?? "",
    prefix: feed?.prefix ?? "",
    format: feed?.format ?? ("kyero" as FeedFormat),
    active: feed?.active ?? true,
    auto_publish: feed?.auto_publish ?? true,
    show_resale: feed?.show_resale ?? false,
    notes: feed?.notes ?? "",
  });
  const save = useMutation({
    mutationFn: async () => {
      const { show_resale, ...rest } = form;
      const row = {
        ...rest,
        notes: form.notes || null,
        prefix: form.prefix.toUpperCase(),
        // Only once db/pms/041 has run (the column is then part of the loaded feed).
        ...(feed && "show_resale" in feed ? { show_resale } : {}),
      };
      const res = feed
        ? await db.from("feeds").update(row).eq("id", feed.id)
        : await db.from("feeds").insert(row);
      if (res.error) throw res.error;
    },
    onSuccess: onSaved,
  });
  const set = <K extends keyof typeof form>(k: K, v: (typeof form)[K]) =>
    setForm((f) => ({ ...f, [k]: v }));

  function onSubmit(e: FormEvent) {
    e.preventDefault();
    save.mutate();
  }

  return (
    <div className="fixed inset-0 z-[60] grid place-items-center bg-ink/40 p-4" onClick={onClose}>
      <form
        onSubmit={onSubmit}
        onClick={(e) => e.stopPropagation()}
        className="grid w-full max-w-lg gap-4 bg-white p-6"
      >
        <h2 className="text-2xl font-light">{feed ? "Feed wijzigen" : "Feed toevoegen"}</h2>
        <div className="space-y-1.5">
          <Label htmlFor="f-name">Naam</Label>
          <Input
            id="f-name"
            value={form.name}
            onChange={(e) => set("name", e.target.value)}
            required
          />
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="f-url">URL van de XML-feed</Label>
          <Input
            id="f-url"
            type="url"
            value={form.url}
            onChange={(e) => set("url", e.target.value)}
            required
          />
        </div>
        <div className="grid grid-cols-2 gap-4">
          <div className="space-y-1.5">
            <Label htmlFor="f-prefix">Prefix referentie</Label>
            <Input
              id="f-prefix"
              value={form.prefix}
              onChange={(e) => set("prefix", e.target.value)}
              maxLength={10}
              required
            />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="f-format">Formaat</Label>
            <select
              id="f-format"
              value={form.format}
              onChange={(e) => set("format", e.target.value as FeedFormat)}
              className="h-9 w-full border border-input bg-white px-3 text-sm"
            >
              {(["kyero", "redsp"] as const).map((f) => (
                <option key={f} value={f}>
                  {FORMAT_LABELS[f]}
                </option>
              ))}
            </select>
          </div>
        </div>
        <label className="flex items-center gap-2 text-sm">
          <input
            type="checkbox"
            checked={form.active}
            onChange={(e) => set("active", e.target.checked)}
          />
          Actief: elke nacht importeren
        </label>
        <label className="flex items-center gap-2 text-sm">
          <input
            type="checkbox"
            checked={form.auto_publish}
            onChange={(e) => set("auto_publish", e.target.checked)}
          />
          Nieuwe panden automatisch online zetten
        </label>
        <label className="flex items-center gap-2 text-sm">
          <input
            type="checkbox"
            checked={form.show_resale}
            onChange={(e) => set("show_resale", e.target.checked)}
          />
          Herverkoop tonen op de website (uit: wel in het PMS, niet online)
        </label>
        <div className="space-y-1.5">
          <Label htmlFor="f-notes">Notities</Label>
          <textarea
            id="f-notes"
            value={form.notes}
            onChange={(e) => set("notes", e.target.value)}
            rows={3}
            className="w-full border border-input bg-white px-3 py-2 text-sm"
          />
        </div>
        {save.error && <SchemaHint error={save.error} />}
        <div className="flex gap-2">
          <Button type="submit" disabled={save.isPending}>
            {save.isPending ? "Opslaan…" : "Opslaan"}
          </Button>
          <Button type="button" variant="outline" onClick={onClose}>
            Annuleren
          </Button>
        </div>
      </form>
    </div>
  );
}

/**
 * Dubai photos still on Alnair's servers → our own storage (18 Dec 2026, before the Alnair
 * subscription stops). Runs in small batches while this page stays open.
 */
function AlnairPhotos() {
  const left = useServerFn(alnairPhotosLeft);
  const copy = useServerFn(alnairPhotosCopy);
  const count = useQuery({ queryKey: ["pms", "alnair-photos"], queryFn: () => left() });
  const [state, setState] = useState<{
    running: boolean;
    copied: number;
    failed: number;
    left: number | null;
    error: string | null;
    done: boolean;
  }>({ running: false, copied: 0, failed: 0, left: null, error: null, done: false });

  async function run() {
    setState((s) => ({ ...s, running: true, error: null, done: false }));
    let after = 0;
    let afterProject = 0;
    let copied = 0;
    let failed = 0;
    try {
      for (let i = 0; i < 2000; i++) {
        const r = await copy({ data: { after, afterProject } });
        after = r.after;
        afterProject = r.afterProject;
        copied += r.copied;
        failed += r.failed.length;
        setState((s) => ({ ...s, copied, failed, left: r.left }));
        if (r.done) break;
      }
      setState((s) => ({ ...s, running: false, done: true }));
    } catch (e) {
      setState((s) => ({
        ...s,
        running: false,
        error: e instanceof Error ? e.message : String(e),
      }));
    }
    void count.refetch();
  }

  const total = state.left ?? count.data?.left ?? null;
  if (total === 0 && !state.copied) return null;
  return (
    <section className="mt-8 border border-line bg-white p-5 md:max-w-2xl">
      <h2 className="text-lg font-medium">Dubai-foto's van Alnair naar eigen opslag</h2>
      <p className="mt-1 text-sm text-muted-foreground">
        Kopieert de foto's van de Dubai-woningen die online staan en nog op de servers van Alnair
        staan, zodat ze hun foto's houden als het Alnair-abonnement stopt. Laat deze pagina open tot
        het klaar is; stoppen en later opnieuw starten kan, wat al gekopieerd is wordt overgeslagen.
      </p>
      <p className="num mt-3 text-sm">
        Nog op Alnair: {total === null ? "…" : total.toLocaleString("nl-BE")}
        {state.copied || state.failed
          ? ` · gekopieerd: ${state.copied.toLocaleString("nl-BE")} · mislukt: ${state.failed}`
          : ""}
      </p>
      {state.error && <p className="mt-2 text-sm text-red-700">Fout: {state.error}</p>}
      {state.done && (
        <p className="mt-2 text-sm text-emerald-800">
          Klaar.{" "}
          {state.failed
            ? `${state.failed} foto's konden niet gelezen worden; die blijven naar Alnair verwijzen.`
            : ""}
        </p>
      )}
      <Button className="mt-4" disabled={state.running || total === 0} onClick={() => void run()}>
        {state.running ? "Bezig met kopiëren…" : "Foto's kopiëren"}
      </Button>
    </section>
  );
}
