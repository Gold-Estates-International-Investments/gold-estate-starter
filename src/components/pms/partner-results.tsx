import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { usePmsAuth } from "@/lib/pms/auth";
import { db } from "@/lib/pms/db";
import { byKind, byMonth, LINK_GOAL, type PartnerRow } from "@/lib/pms/partner-stats";

/** PMS → SEO & Content → Links: results per month and per kind, and partner discounts (109). */

const KIND: Record<string, string> = {
  hotel: "Hotels",
  restaurant: "Restaurants",
  attractie: "Bezienswaardigheden",
  advocaat: "Advocaten",
  notaris: "Notarissen",
  partner: "Partners",
  overig: "Overige",
};
const monthName = (key: string) =>
  new Date(`${key}-15T12:00:00Z`).toLocaleDateString("nl-BE", { month: "long", year: "numeric" });

export function PartnerResults() {
  const q = useQuery({
    queryKey: ["pms", "links", "results"],
    queryFn: async () => {
      const rows: PartnerRow[] = [];
      for (let from = 0; ; from += 1000) {
        const r = await db
          .from("link_prospects")
          .select("kind, place_type, mailed_at, replied_at, reply_kind, link_found_at")
          .or("mailed_at.not.is.null,link_found_at.not.is.null")
          .order("id")
          .range(from, from + 999);
        if (r.error) throw r.error;
        rows.push(...((r.data ?? []) as PartnerRow[]));
        if ((r.data ?? []).length < 1000) return rows;
      }
    },
  });
  if (!q.data) return null; // before 109, or loading
  const table = (title: string, rows: ReturnType<typeof byMonth>, name: (k: string) => string) => (
    <div className="overflow-x-auto bg-white p-3">
      <strong className="text-sm">{title}</strong>
      <table className="mt-2 w-full text-xs">
        <thead className="text-left text-muted-foreground">
          <tr>
            <th className="py-1 pr-3 font-medium" />
            <th className="py-1 pr-3 text-right font-medium">Gemaild</th>
            <th className="py-1 pr-3 text-right font-medium">Antwoord</th>
            <th className="py-1 pr-3 text-right font-medium">Wil meedoen</th>
            <th className="py-1 text-right font-medium">Links</th>
          </tr>
        </thead>
        <tbody className="tabular-nums">
          {rows.map((r) => (
            <tr key={r.key} className="border-t border-line">
              <td className="py-1 pr-3">{name(r.key)}</td>
              <td className="py-1 pr-3 text-right">{r.mailed}</td>
              <td className="py-1 pr-3 text-right">{r.replied}</td>
              <td className="py-1 pr-3 text-right">{r.yes}</td>
              <td className="py-1 text-right">{r.links}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
  return (
    <div className="grid gap-3 lg:grid-cols-2">
      {table(`Per maand (doel: ${LINK_GOAL} nieuwe links)`, byMonth(q.data), monthName)}
      {table("Per soort bedrijf, sinds de start", byKind(q.data), (k) => KIND[k] ?? k)}
    </div>
  );
}

interface Benefit {
  id: number;
  benefit: string;
  conditions: string | null;
  how: string | null;
  confirmed_by: string | null;
  confirmed_at: string | null;
  valid_until: string | null;
  promo_ok: boolean;
  on_goldcard: boolean;
  link_prospects: { name: string; page_town: string | null } | null;
}

export function PartnerBenefits() {
  const auth = usePmsAuth();
  const qc = useQueryClient();
  const [adding, setAdding] = useState(false);
  const q = useQuery({
    queryKey: ["pms", "links", "benefits"],
    queryFn: async () => {
      const r = await db
        .from("partner_benefits")
        .select("*, link_prospects(name, page_town)")
        .order("created_at", { ascending: false });
      if (r.error) throw r.error;
      return (r.data ?? []) as Benefit[];
    },
  });
  const partners = useQuery({
    queryKey: ["pms", "links", "benefit-partners"],
    enabled: adding,
    queryFn: async () => {
      const r = await db
        .from("link_prospects")
        .select("id, name, page_town")
        .in("status", ["geantwoord", "online"])
        .order("name")
        .limit(1000);
      if (r.error) throw r.error;
      return (r.data ?? []) as Array<{ id: number; name: string; page_town: string | null }>;
    },
  });
  const save = useMutation({
    mutationFn: async (v: { id?: number; row: Record<string, unknown> }) => {
      const row = { ...v.row, updated_at: new Date().toISOString() };
      const r = v.id
        ? await db.from("partner_benefits").update(row).eq("id", v.id)
        : await db.from("partner_benefits").insert(row);
      if (r.error) throw r.error;
    },
    onSuccess: () => {
      setAdding(false);
      void qc.invalidateQueries({ queryKey: ["pms", "links", "benefits"] });
    },
  });
  if (!q.data) return null; // before 109, or loading
  const field = "border border-line bg-white px-2 py-1.5 text-sm";
  const date = (d: string | null) => (d ? new Date(d).toLocaleDateString("nl-BE") : "");
  return (
    <section className="bg-white p-3" aria-label="Kortingen van partners">
      <div className="flex items-center gap-3">
        <strong className="text-sm">Kortingen van partners (voor de Goldcard)</strong>
        <span className="flex-1" />
        {auth.isEditor && (
          <Button size="sm" variant="outline" onClick={() => setAdding((v) => !v)}>
            Korting toevoegen
          </Button>
        )}
      </div>
      {adding && (
        <form
          className="mt-3 grid gap-2 sm:grid-cols-2 lg:grid-cols-4"
          onSubmit={(e) => {
            e.preventDefault();
            const f = Object.fromEntries(new FormData(e.currentTarget)) as Record<string, string>;
            save.mutate({
              row: {
                prospect_id: Number(f["prospect_id"]),
                benefit: f["benefit"]?.trim(),
                conditions: f["conditions"]?.trim() || null,
                how: f["how"]?.trim() || null,
                confirmed_by: f["confirmed_by"]?.trim() || null,
                confirmed_at: f["confirmed_at"] || null,
                valid_until: f["valid_until"] || null,
              },
            });
          }}
        >
          <select name="prospect_id" required className={field} aria-label="Partner">
            <option value="">Partner…</option>
            {(partners.data ?? []).map((p) => (
              <option key={p.id} value={p.id}>
                {p.name}
                {p.page_town ? ` (${p.page_town})` : ""}
              </option>
            ))}
          </select>
          <input
            name="benefit"
            required
            minLength={2}
            maxLength={200}
            className={field}
            placeholder="Welke korting"
          />
          <input name="conditions" maxLength={500} className={field} placeholder="Voorwaarden" />
          <input
            name="how"
            maxLength={500}
            className={field}
            placeholder="Hoe krijgt de klant ze"
          />
          <input
            name="confirmed_by"
            maxLength={120}
            className={field}
            placeholder="Bevestigd door"
          />
          <label className="flex items-center gap-2 text-xs">
            Bevestigd op <input type="date" name="confirmed_at" className={field} />
          </label>
          <label className="flex items-center gap-2 text-xs">
            Geldig tot <input type="date" name="valid_until" className={field} />
          </label>
          <Button type="submit" size="sm" disabled={save.isPending}>
            Bewaren
          </Button>
        </form>
      )}
      {save.error && (
        <p className="mt-2 text-xs text-[#b3261e]" role="alert">
          Bewaren is niet gelukt: {(save.error as { message?: string }).message}
        </p>
      )}
      {q.data.length === 0 ? (
        <p className="mt-2 text-xs text-muted-foreground">Nog geen kortingen.</p>
      ) : (
        <ul className="mt-2 divide-y divide-line text-xs">
          {q.data.map((b) => (
            <li key={b.id} className="flex flex-wrap items-start gap-x-6 gap-y-1 py-2">
              <div className="min-w-[220px] flex-1">
                <strong>{b.link_prospects?.name}</strong>: {b.benefit}
                <div className="text-muted-foreground">
                  {[
                    b.conditions,
                    b.how,
                    b.confirmed_by &&
                      `bevestigd door ${b.confirmed_by}${b.confirmed_at ? ` op ${date(b.confirmed_at)}` : ""}`,
                    b.valid_until && `geldig tot ${date(b.valid_until)}`,
                  ]
                    .filter(Boolean)
                    .join(" · ")}
                </div>
              </div>
              <label className="flex items-center gap-1">
                <input
                  type="checkbox"
                  checked={b.promo_ok}
                  disabled={!auth.isEditor || save.isPending}
                  onChange={(e) =>
                    save.mutate({
                      id: b.id,
                      row: e.target.checked
                        ? { promo_ok: true }
                        : { promo_ok: false, on_goldcard: false },
                    })
                  }
                />
                Partner vindt promotie goed
              </label>
              <label className="flex items-center gap-1">
                <input
                  type="checkbox"
                  checked={b.on_goldcard}
                  disabled={!auth.isEditor || !b.promo_ok || save.isPending}
                  onChange={(e) =>
                    save.mutate({ id: b.id, row: { on_goldcard: e.target.checked } })
                  }
                />
                Op de Goldcard
              </label>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
