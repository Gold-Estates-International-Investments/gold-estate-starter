import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { db } from "@/lib/pms/db";

/**
 * PMS → SEO & Content → Top 3 (db/pms/081, scripts/pms-import/page-boost.mjs): every week
 * Claude writes an addition for pages Google already shows at positions 4–20. Read, adjust,
 * approve (online within 10 minutes) or reject. Below: what a live addition brought.
 */
interface Boost {
  id: number;
  path: string;
  locale: string;
  kind: string;
  queries: Array<{ query: string; impressions: number; clicks: number; position: number }>;
  mode: "append" | "rewrite";
  reason: string | null;
  content: {
    heading: string;
    paragraphs: string[];
    faq: Array<{ q: string; a: string }>;
    links: Array<{ label: string; href: string }>;
    title_suggestion?: string;
    meta_suggestion?: string;
  };
  status: "concept" | "live" | "rejected";
  created_at: string;
  approved_at: string | null;
}
interface Effect {
  id: number;
  path: string;
  approved_at: string;
  clicks_before: number;
  clicks_after: number;
  impressions_before: number;
  impressions_after: number;
  position_before: number | null;
  position_after: number | null;
  target_position_before: number | null;
  target_position_after: number | null;
}

const pos = (n: number | null) => (n == null ? "–" : n.toFixed(1));
const date = (s: string | null) => (s ? new Date(s).toLocaleDateString("nl-BE") : "–");

export function Top3Panel() {
  const qc = useQueryClient();
  const [show, setShow] = useState<"concept" | "live" | "rejected">("concept");
  const list = useQuery({
    queryKey: ["pms", "top3", show],
    queryFn: async () => {
      const r = await db
        .from("page_boosts" as never)
        .select("*")
        .eq("status", show)
        .order("created_at", { ascending: false })
        .limit(100);
      if (r.error) throw new Error(r.error.message);
      return (r.data ?? []) as unknown as Boost[];
    },
  });
  const effect = useQuery({
    queryKey: ["pms", "top3-effect"],
    queryFn: async () => {
      const r = await db.rpc("page_boost_effect" as never, { _days: 28 } as never);
      if (r.error) return [] as Effect[];
      return (r.data ?? []) as Effect[];
    },
  });
  const save = useMutation({
    mutationFn: async (b: Partial<Boost> & { id: number }) => {
      const { id, ...rest } = b;
      const r = await db
        .from("page_boosts" as never)
        .update(rest as never)
        .eq("id", id);
      if (r.error) throw new Error(r.error.message);
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: ["pms", "top3"] }),
  });

  return (
    <div className="mt-4 space-y-6">
      <div className="flex gap-2 text-sm">
        {(
          [
            ["concept", "Te keuren"],
            ["live", "Online"],
            ["rejected", "Afgewezen"],
          ] as const
        ).map(([k, label]) => (
          <button
            key={k}
            type="button"
            onClick={() => setShow(k)}
            className={`border px-3 py-1.5 ${show === k ? "border-ink bg-ink text-white" : "border-line bg-white"}`}
          >
            {label}
          </button>
        ))}
      </div>
      {list.error && (
        <p className="text-sm text-red-700">
          Nog niet beschikbaar: laat db/pms/081_page_boost.sql uitvoeren in AI Studio.
        </p>
      )}
      {list.data?.length === 0 && (
        <p className="text-sm text-muted-foreground">
          {show === "concept"
            ? "Niets te keuren. Elke dinsdagnacht komen er nieuwe voorstellen bij."
            : "Nog niets."}
        </p>
      )}
      {list.data?.map((b) => (
        <BoostCard key={b.id} b={b} onSave={(x) => save.mutate(x)} busy={save.isPending} />
      ))}
      {!!effect.data?.length && (
        <section className="border border-line bg-white">
          <div className="border-b border-line px-4 py-3">
            <h2 className="font-medium">Effect</h2>
            <p className="text-xs text-muted-foreground">
              Google (Search Console) 28 dagen vóór en na het online zetten: de pagina en de
              zoekwoorden waarop de aanvulling mikt. Search Console loopt 2 à 3 dagen achter.
            </p>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full min-w-[760px] text-sm">
              <thead className="text-left text-xs text-muted-foreground">
                <tr>
                  <th className="px-4 py-2">Pagina</th>
                  <th className="px-2 py-2">Online sinds</th>
                  <th className="px-2 py-2 text-right">Klikken voor → na</th>
                  <th className="px-2 py-2 text-right">Vertoningen voor → na</th>
                  <th className="px-2 py-2 text-right">Positie pagina</th>
                  <th className="px-4 py-2 text-right">Positie zoekwoorden</th>
                </tr>
              </thead>
              <tbody>
                {effect.data.map((e) => (
                  <tr key={e.id} className="border-t border-line">
                    <td className="px-4 py-2">
                      <a className="underline" href={e.path} target="_blank" rel="noreferrer">
                        {e.path}
                      </a>
                    </td>
                    <td className="px-2 py-2">{date(e.approved_at)}</td>
                    <td className="px-2 py-2 text-right">
                      {e.clicks_before} → {e.clicks_after}
                    </td>
                    <td className="px-2 py-2 text-right">
                      {e.impressions_before} → {e.impressions_after}
                    </td>
                    <td className="px-2 py-2 text-right">
                      {pos(e.position_before)} → {pos(e.position_after)}
                    </td>
                    <td className="px-4 py-2 text-right">
                      {pos(e.target_position_before)} → {pos(e.target_position_after)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      )}
    </div>
  );
}

function BoostCard({
  b,
  onSave,
  busy,
}: {
  b: Boost;
  onSave: (x: Partial<Boost> & { id: number }) => void;
  busy: boolean;
}) {
  const [heading, setHeading] = useState(b.content.heading);
  const [text, setText] = useState(b.content.paragraphs.join("\n\n"));
  const [faq, setFaq] = useState(b.content.faq);
  const [links, setLinks] = useState(b.content.links);
  const content = () => ({
    ...b.content,
    heading: heading.trim(),
    paragraphs: text
      .split(/\n\s*\n/)
      .map((p) => p.trim())
      .filter(Boolean),
    faq: faq.filter((f) => f.q.trim() && f.a.trim()),
    links: links.filter((l) => l.label.trim() && l.href.startsWith("/")),
  });
  return (
    <section className="border border-line bg-white">
      <div className="flex flex-wrap items-start justify-between gap-3 border-b border-line px-4 py-3">
        <div>
          <a className="font-medium underline" href={b.path} target="_blank" rel="noreferrer">
            {b.path}
          </a>
          <p className="text-xs text-muted-foreground">
            {b.kind} · {b.locale} · {b.mode === "append" ? "aanvulling" : "herschrijven aangeraden"}{" "}
            · {date(b.created_at)}
          </p>
        </div>
        {b.status !== "live" && (
          <div className="flex gap-2">
            <button
              type="button"
              disabled={busy}
              className="bg-ink px-3 py-1.5 text-sm text-white"
              onClick={() => onSave({ id: b.id, content: content(), status: "live" })}
            >
              Goedkeuren en online zetten
            </button>
            {b.status === "concept" && (
              <button
                type="button"
                disabled={busy}
                className="border border-line px-3 py-1.5 text-sm"
                onClick={() => onSave({ id: b.id, status: "rejected" })}
              >
                Afwijzen
              </button>
            )}
          </div>
        )}
        {b.status === "live" && (
          <div className="flex gap-2">
            <button
              type="button"
              disabled={busy}
              className="border border-line px-3 py-1.5 text-sm"
              onClick={() => onSave({ id: b.id, content: content() })}
            >
              Wijzigingen bewaren
            </button>
            <button
              type="button"
              disabled={busy}
              className="border border-line px-3 py-1.5 text-sm"
              onClick={() => onSave({ id: b.id, status: "rejected" })}
            >
              Offline halen
            </button>
          </div>
        )}
      </div>
      <div className="grid gap-4 p-4 lg:grid-cols-[1fr_300px]">
        <div className="space-y-3">
          {b.reason && (
            <p className="bg-paper p-3 text-sm">
              <b>Waarom:</b> {b.reason}
            </p>
          )}
          <label className="block text-xs text-muted-foreground">
            Titel van het blok
            <input
              className="mt-1 w-full border border-line px-2 py-1.5 text-sm text-ink"
              value={heading}
              onChange={(e) => setHeading(e.target.value)}
            />
          </label>
          <label className="block text-xs text-muted-foreground">
            Tekst (een lege regel tussen alinea's)
            <textarea
              className="mt-1 h-48 w-full border border-line px-2 py-1.5 text-sm text-ink"
              value={text}
              onChange={(e) => setText(e.target.value)}
            />
          </label>
          <div className="space-y-2">
            <p className="text-xs text-muted-foreground">Veelgestelde vragen</p>
            {faq.map((f, i) => (
              <div key={i} className="grid gap-1">
                <input
                  className="border border-line px-2 py-1 text-sm font-medium"
                  value={f.q}
                  onChange={(e) =>
                    setFaq(faq.map((x, j) => (j === i ? { ...x, q: e.target.value } : x)))
                  }
                />
                <textarea
                  className="h-16 border border-line px-2 py-1 text-sm"
                  value={f.a}
                  onChange={(e) =>
                    setFaq(faq.map((x, j) => (j === i ? { ...x, a: e.target.value } : x)))
                  }
                />
              </div>
            ))}
          </div>
          <div className="space-y-1">
            <p className="text-xs text-muted-foreground">Links naar andere pagina's</p>
            {links.map((l, i) => (
              <div key={i} className="grid grid-cols-2 gap-1">
                <input
                  className="border border-line px-2 py-1 text-sm"
                  value={l.label}
                  onChange={(e) =>
                    setLinks(links.map((x, j) => (j === i ? { ...x, label: e.target.value } : x)))
                  }
                />
                <input
                  className="border border-line px-2 py-1 text-sm"
                  value={l.href}
                  onChange={(e) =>
                    setLinks(links.map((x, j) => (j === i ? { ...x, href: e.target.value } : x)))
                  }
                />
              </div>
            ))}
          </div>
        </div>
        <aside className="space-y-3 text-sm">
          <div>
            <p className="text-xs text-muted-foreground">Zoekwoorden (positie · vertoningen)</p>
            <ul className="mt-1 space-y-0.5">
              {b.queries.map((q) => (
                <li key={q.query}>
                  {q.query}{" "}
                  <span className="text-muted-foreground">
                    · {Number(q.position).toFixed(1)} · {q.impressions}
                  </span>
                </li>
              ))}
            </ul>
          </div>
          {(b.content.title_suggestion || b.content.meta_suggestion) && (
            <div className="bg-paper p-3">
              <p className="text-xs text-muted-foreground">
                Voorstel voor Google (titel en beschrijving; met de hand aan te passen)
              </p>
              {b.content.title_suggestion && (
                <p className="mt-1 font-medium">{b.content.title_suggestion}</p>
              )}
              {b.content.meta_suggestion && <p className="mt-1">{b.content.meta_suggestion}</p>}
            </div>
          )}
        </aside>
      </div>
    </section>
  );
}
