import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useMemo, useState } from "react";
import { normalizeBlocks, type AreaBlocks } from "@/lib/area-blocks";
import { MIN_HOMES, REGIONS, regionByDb, regionPath, townSlug } from "@/lib/areas";
import { db } from "@/lib/pms/db";

/**
 * PMS → Gemeenten (db/pms/089, scripts/pms-import/area-texts.mjs): the editorial blocks of the
 * town and community pages. Every night Claude writes a few towns (Opus in Flemish, Sonnet
 * translates); here an editor reads, adjusts and approves them. Approved = online within 10
 * minutes; a town without its own page so far (a 301 to the region) gets one.
 */
interface Row {
  id: number;
  region: string;
  town_slug: string;
  town_name: string;
  locale: string;
  blocks: AreaBlocks;
  status: "concept" | "approved" | "rejected" | "replaced";
  author: string | null;
  batch: string | null;
  facts: Facts | null;
  created_at: string;
  approved_at: string | null;
}
interface Facts {
  homes_for_sale_now?: number;
  nearest_airports_straight_line_km?: Array<{ code: string; name: string; km: number }>;
  nearby_places_with_homes?: string[];
  kinds_of_homes_for_sale?: string[];
  new_build_vs_resale?: string | null;
}

const LANGS = ["nl-be", "nl", "en", "fr", "es", "de", "pl"] as const;
const LANG_LABEL: Record<string, string> = {
  "nl-be": "Vlaams",
  nl: "Nederlands",
  en: "Engels",
  fr: "Frans",
  es: "Spaans",
  de: "Duits",
  pl: "Pools",
};
const date = (s: string | null) => (s ? new Date(s).toLocaleDateString("nl-BE") : "–");
const regionName = (key: string) => REGIONS.find((r) => r.key === key)?.name["nl-be"] ?? key;
const pagePath = (key: string, slug: string) => {
  const r = REGIONS.find((x) => x.key === key);
  return r ? `${regionPath("nl-be", r)}/${slug}` : null;
};

type Show = "concept" | "approved" | "all";

export function AreaTextsPanel() {
  const [show, setShow] = useState<Show>("concept");
  const list = useQuery({
    queryKey: ["pms", "area-texts", show],
    enabled: show !== "all",
    queryFn: async () => {
      const r = await db
        .from("area_texts")
        .select("*")
        .eq("status", show)
        .order("created_at", { ascending: false })
        .limit(700);
      if (r.error) throw new Error(r.error.message);
      return ((r.data ?? []) as Row[]).map((x) => ({ ...x, blocks: normalizeBlocks(x.blocks) }));
    },
  });
  // One card per town (the languages of one write together).
  const towns = useMemo(() => {
    const m = new Map<string, Row[]>();
    for (const x of list.data ?? []) {
      const k = `${x.region}/${x.town_slug}`;
      m.set(k, [...(m.get(k) ?? []), x]);
    }
    return [...m.values()];
  }, [list.data]);

  return (
    <div className="mt-6 space-y-6">
      <div className="flex flex-wrap gap-2 text-sm">
        {(
          [
            ["concept", "Te keuren"],
            ["approved", "Goedgekeurd"],
            ["all", "Alle gemeenten"],
          ] as const
        ).map(([k, label]) => (
          <button
            key={k}
            type="button"
            onClick={() => setShow(k)}
            className={`border px-3 py-1.5 ${show === k ? "border-ink bg-ink text-white" : "border-line bg-white"}`}
          >
            {label}
            {k === show && show !== "all" && list.data ? ` (${towns.length})` : ""}
          </button>
        ))}
      </div>
      {show === "all" ? (
        <AllTowns />
      ) : (
        <>
          {list.error && (
            <p className="text-sm text-red-700">
              Nog niet beschikbaar: laat db/pms/089_area_texts.sql uitvoeren in AI Studio.
            </p>
          )}
          {list.data && towns.length === 0 && (
            <p className="text-sm text-muted-foreground">
              {show === "concept"
                ? "Niets te keuren. Elke nacht schrijft Claude enkele gemeenten bij (de grootste eerst)."
                : "Nog niets goedgekeurd."}
            </p>
          )}
          {towns.map((rows) => (
            <TownCard key={`${rows[0]!.region}/${rows[0]!.town_slug}`} rows={rows} />
          ))}
        </>
      )}
    </div>
  );
}

function TownCard({ rows }: { rows: Row[] }) {
  const qc = useQueryClient();
  const [open, setOpen] = useState(false);
  const sorted = LANGS.map((l) => rows.find((x) => x.locale === l)).filter((x): x is Row =>
    Boolean(x),
  );
  const [lang, setLang] = useState(sorted[0]?.locale ?? "nl-be");
  const [edits, setEdits] = useState<Record<number, AreaBlocks>>({});
  const first = sorted[0]!;
  const base = sorted.find((x) => x.locale === "nl-be") ?? first;
  const status = first.status;
  const path = pagePath(first.region, first.town_slug);
  const cur = sorted.find((x) => x.locale === lang) ?? first;
  const blocks = edits[cur.id] ?? cur.blocks;

  const act = useMutation({
    mutationFn: async (what: "save" | "approve-all" | "approve-one" | "reject") => {
      // Save every language that was changed first.
      for (const [id, b] of Object.entries(edits)) {
        const r = await db.from("area_texts").update({ blocks: b }).eq("id", Number(id));
        if (r.error) throw new Error(r.error.message);
      }
      const ids =
        what === "approve-one" ? [cur.id] : what === "save" ? [] : sorted.map((x) => x.id);
      if (ids.length) {
        const r = await db
          .from("area_texts")
          .update({ status: what === "reject" ? "rejected" : "approved" })
          .in("id", ids);
        if (r.error) throw new Error(r.error.message);
      }
    },
    onSuccess: () => {
      setEdits({});
      void qc.invalidateQueries({ queryKey: ["pms", "area-texts"] });
    },
  });
  const set = (b: AreaBlocks) => setEdits({ ...edits, [cur.id]: b });
  const dirty = Object.keys(edits).length > 0;
  const missing = LANGS.filter((l) => !sorted.some((x) => x.locale === l));

  return (
    <section className="border border-line bg-white">
      <button
        type="button"
        className="flex w-full flex-wrap items-baseline justify-between gap-3 px-4 py-3 text-left"
        aria-expanded={open}
        onClick={() => setOpen(!open)}
      >
        <span>
          <span className="font-medium">{first.town_name}</span>{" "}
          <span className="text-sm text-muted-foreground">· {regionName(first.region)}</span>
        </span>
        <span className="text-xs text-muted-foreground">
          {first.facts?.homes_for_sale_now ? `${first.facts.homes_for_sale_now} woningen · ` : ""}
          {sorted.length} talen · {first.author ?? "–"} · {date(first.created_at)}
          {status === "approved" && ` · online sinds ${date(first.approved_at)}`}
        </span>
      </button>
      {open && (
        <div className="border-t border-line">
          <div className="flex flex-wrap items-center justify-between gap-3 px-4 py-3">
            <div className="flex flex-wrap gap-1 text-sm" role="tablist" aria-label="Taal">
              {sorted.map((x) => (
                <button
                  key={x.locale}
                  type="button"
                  role="tab"
                  aria-selected={x.locale === lang}
                  onClick={() => setLang(x.locale)}
                  className={`border px-2.5 py-1 ${x.locale === lang ? "border-ink bg-ink text-white" : "border-line"}`}
                >
                  {LANG_LABEL[x.locale] ?? x.locale}
                  {edits[x.id] ? " •" : ""}
                </button>
              ))}
            </div>
            <div className="flex flex-wrap gap-2">
              {status === "concept" ? (
                <>
                  <button
                    type="button"
                    disabled={act.isPending}
                    className="bg-ink px-3 py-1.5 text-sm text-white disabled:opacity-50"
                    onClick={() => act.mutate("approve-all")}
                  >
                    Goedkeuren (alle talen)
                  </button>
                  <button
                    type="button"
                    disabled={act.isPending}
                    className="border border-line px-3 py-1.5 text-sm disabled:opacity-50"
                    onClick={() => act.mutate("approve-one")}
                  >
                    Alleen {LANG_LABEL[lang]?.toLowerCase()} goedkeuren
                  </button>
                  <button
                    type="button"
                    disabled={act.isPending || !dirty}
                    className="border border-line px-3 py-1.5 text-sm disabled:opacity-50"
                    onClick={() => act.mutate("save")}
                  >
                    Bewaren
                  </button>
                  <button
                    type="button"
                    disabled={act.isPending}
                    className="border border-line px-3 py-1.5 text-sm disabled:opacity-50"
                    onClick={() => {
                      if (confirm(`${first.town_name} afwijzen (alle talen)?`))
                        act.mutate("reject");
                    }}
                  >
                    Afwijzen
                  </button>
                </>
              ) : (
                <>
                  <button
                    type="button"
                    disabled={act.isPending || !dirty}
                    className="bg-ink px-3 py-1.5 text-sm text-white disabled:opacity-50"
                    onClick={() => act.mutate("save")}
                  >
                    Wijzigingen bewaren (online)
                  </button>
                  <button
                    type="button"
                    disabled={act.isPending}
                    className="border border-line px-3 py-1.5 text-sm disabled:opacity-50"
                    onClick={() => {
                      if (confirm(`${first.town_name} offline halen (alle talen)?`))
                        act.mutate("reject");
                    }}
                  >
                    Offline halen
                  </button>
                </>
              )}
            </div>
          </div>
          {act.error && <p className="px-4 pb-2 text-sm text-red-700">{act.error.message}</p>}
          {missing.length > 0 && (
            <p className="px-4 pb-2 text-xs text-muted-foreground">
              Ontbreekt: {missing.map((l) => LANG_LABEL[l]).join(", ")} (die talen tonen de huidige
              tekst of het Engels).
            </p>
          )}
          <div className="grid gap-6 p-4 pt-2 lg:grid-cols-[minmax(0,1fr)_320px]">
            <Editor key={cur.id} blocks={blocks} onChange={set} />
            <aside className="space-y-4 text-sm">
              {path && (
                <a className="underline" href={path} target="_blank" rel="noreferrer">
                  {status === "approved" ? "Bekijk de pagina" : "Huidige pagina (of 301)"}
                </a>
              )}
              {!!base.blocks.check?.length && (
                <div className="bg-paper p-3">
                  <p className="font-medium">Te controleren vóór goedkeuring</p>
                  <ul className="mt-2 list-disc space-y-1 pl-4">
                    {base.blocks.check.map((c, i) => (
                      <li key={i}>{c}</li>
                    ))}
                  </ul>
                </div>
              )}
              {first.facts && (
                <div>
                  <p className="text-xs text-muted-foreground">Gegeven aan de schrijver</p>
                  <ul className="mt-1 space-y-1">
                    {first.facts.nearest_airports_straight_line_km?.map((a) => (
                      <li key={a.code}>
                        {a.name} ({a.code}): {a.km} km in vogelvlucht
                      </li>
                    ))}
                    {!!first.facts.nearby_places_with_homes?.length && (
                      <li>In de buurt: {first.facts.nearby_places_with_homes.join(", ")}</li>
                    )}
                    {!!first.facts.kinds_of_homes_for_sale?.length && (
                      <li>Aanbod: {first.facts.kinds_of_homes_for_sale.join(", ")}</li>
                    )}
                    {first.facts.new_build_vs_resale && <li>{first.facts.new_build_vs_resale}</li>}
                  </ul>
                </div>
              )}
              <p className="text-xs text-muted-foreground">
                Prijzen en aantallen staan bewust niet in de tekst: het marktblok op de pagina toont
                ze altijd actueel. Pas je het Vlaams aan, kijk dan ook de vertalingen na.
              </p>
            </aside>
          </div>
        </div>
      )}
    </section>
  );
}

const paras = (s: string) =>
  s
    .split(/\n\s*\n/)
    .map((p) => p.trim())
    .filter(Boolean);
const lines = (s: string) =>
  s
    .split("\n")
    .map((p) => p.trim())
    .filter(Boolean);

function Editor({ blocks, onChange }: { blocks: AreaBlocks; onChange: (b: AreaBlocks) => void }) {
  const field = "mt-1 w-full border border-line px-2 py-1.5 text-sm text-ink";
  const label = "block text-xs text-muted-foreground";
  const area = (key: "intro" | "location" | "access", title: string, h: string) => (
    <label className={label}>
      {title} (een lege regel tussen alinea's)
      <textarea
        className={`${field} ${h}`}
        defaultValue={blocks[key].join("\n\n")}
        onChange={(e) => onChange({ ...blocks, [key]: paras(e.target.value) })}
      />
    </label>
  );
  const list = (key: "advantages" | "watchouts" | "suited" | "not_suited", title: string) => (
    <label className={label}>
      {title} (één per regel)
      <textarea
        className={`${field} h-32`}
        defaultValue={blocks[key].join("\n")}
        onChange={(e) => onChange({ ...blocks, [key]: lines(e.target.value) })}
      />
    </label>
  );
  return (
    <div className="space-y-4">
      {area("intro", "Inleiding bovenaan", "h-40")}
      <label className={label}>
        Beschrijving voor Google ({blocks.meta_description.length}/155)
        <input
          className={field}
          defaultValue={blocks.meta_description}
          onChange={(e) => onChange({ ...blocks, meta_description: e.target.value })}
        />
      </label>
      {area("location", "Ligging en sfeer", "h-48")}
      {area("access", "Bereikbaarheid", "h-32")}
      <div className="grid gap-4 md:grid-cols-2">
        {list("advantages", "Waarom kopers kiezen voor …")}
        {list("watchouts", "Goed om te weten")}
        {list("suited", "Ideaal voor")}
        {list("not_suited", "Minder geschikt voor")}
      </div>
      <div className="space-y-2">
        <p className="text-xs text-muted-foreground">Veelgestelde vragen</p>
        {blocks.faq.map((f, i) => (
          <div key={i} className="grid gap-1">
            <div className="flex gap-1">
              <input
                className="flex-1 border border-line px-2 py-1 text-sm font-medium"
                value={f.q}
                onChange={(e) =>
                  onChange({
                    ...blocks,
                    faq: blocks.faq.map((x, j) => (j === i ? { ...x, q: e.target.value } : x)),
                  })
                }
              />
              <button
                type="button"
                className="border border-line px-2 text-xs"
                aria-label="Vraag verwijderen"
                onClick={() => onChange({ ...blocks, faq: blocks.faq.filter((_, j) => j !== i) })}
              >
                Verwijder
              </button>
            </div>
            <textarea
              className="h-20 border border-line px-2 py-1 text-sm"
              value={f.a}
              onChange={(e) =>
                onChange({
                  ...blocks,
                  faq: blocks.faq.map((x, j) => (j === i ? { ...x, a: e.target.value } : x)),
                })
              }
            />
          </div>
        ))}
        {blocks.faq.length < 8 && (
          <button
            type="button"
            className="border border-line px-3 py-1 text-sm"
            onClick={() => onChange({ ...blocks, faq: [...blocks.faq, { q: "", a: "" }] })}
          >
            Vraag toevoegen
          </button>
        )}
      </div>
    </div>
  );
}

/** Every town and community with homes, biggest first, and where its text stands. */
function AllTowns() {
  const places = useQuery({
    queryKey: ["pms", "area-places"],
    queryFn: async () => {
      const r = await db.rpc("site_places");
      if (r.error) throw new Error(r.error.message);
      return (r.data ?? []) as Array<{
        name: string;
        kind: string;
        country_code: string;
        region: string | null;
        available: number;
      }>;
    },
  });
  const texts = useQuery({
    queryKey: ["pms", "area-texts", "status"],
    queryFn: async () => {
      const r = await db
        .from("area_texts")
        .select("region,town_slug,status")
        .in("status", ["concept", "approved"])
        .limit(5000);
      if (r.error) return [] as Array<{ region: string; town_slug: string; status: string }>;
      return (r.data ?? []) as Array<{ region: string; town_slug: string; status: string }>;
    },
  });
  const rows = useMemo(() => {
    const m = new Map<string, { region: string; name: string; slug: string; homes: number }>();
    for (const p of places.data ?? []) {
      const region =
        p.country_code === "ae" && p.kind === "area"
          ? "dubai"
          : p.country_code === "es" && p.kind === "town"
            ? regionByDb(p.region)?.key
            : undefined;
      if (!region || p.available <= 0) continue;
      const slug = townSlug(p.name);
      const k = `${region}/${slug}`;
      const cur = m.get(k);
      if (cur) cur.homes += p.available;
      else m.set(k, { region, name: p.name, slug, homes: p.available });
    }
    const st = new Map<string, Set<string>>();
    for (const t of texts.data ?? []) {
      const k = `${t.region}/${t.town_slug}`;
      st.set(k, (st.get(k) ?? new Set()).add(t.status));
    }
    return [...m.entries()]
      .filter(([, x]) => x.homes >= MIN_HOMES)
      .map(([k, x]) => ({ ...x, status: st.get(k) ?? new Set<string>() }))
      .sort((a, b) => b.homes - a.homes);
  }, [places.data, texts.data]);
  const done = rows.filter((r) => r.status.has("approved")).length;
  return (
    <section className="border border-line bg-white">
      <div className="border-b border-line px-4 py-3 text-sm">
        <b>{rows.length}</b> gemeenten en wijken met minstens {MIN_HOMES} woningen · <b>{done}</b>{" "}
        met goedgekeurde tekst · {rows.filter((r) => r.status.has("concept")).length} te keuren.
        Claude schrijft elke nacht de volgende in deze lijst.
      </div>
      <div className="overflow-x-auto">
        <table className="w-full min-w-[560px] text-sm">
          <thead className="text-left text-xs text-muted-foreground">
            <tr>
              <th className="px-4 py-2">Gemeente / wijk</th>
              <th className="px-2 py-2">Regio</th>
              <th className="px-2 py-2 text-right">Woningen</th>
              <th className="px-4 py-2">Tekst</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((r) => (
              <tr key={`${r.region}/${r.slug}`} className="border-t border-line">
                <td className="px-4 py-2">{r.name}</td>
                <td className="px-2 py-2">{regionName(r.region)}</td>
                <td className="px-2 py-2 text-right tabular-nums">{r.homes}</td>
                <td className="px-4 py-2">
                  {r.status.has("approved")
                    ? "Goedgekeurd"
                    : r.status.has("concept")
                      ? "Te keuren"
                      : "Nog te schrijven"}
                  {r.status.has("approved") && r.status.has("concept") ? " (+ nieuw concept)" : ""}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </section>
  );
}
