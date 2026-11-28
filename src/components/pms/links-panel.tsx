import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { Check, Copy, ExternalLink, Plus, RefreshCw } from "lucide-react";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { usePmsAuth } from "@/lib/pms/auth";
import { db } from "@/lib/pms/db";
import { SchemaHint } from "@/lib/pms/schema-hint";
import { checkProspectLinks } from "@/lib/pms/security.functions";

/**
 * PMS → SEO & Content → Links: sites that could link to gold-estates.com, where each one
 * stands, a proposal mail to copy, and a check whether a placed link is still there
 * (db/pms/066). Genuine partnerships, guest articles and mentions; no link swaps in bulk.
 */
interface Prospect {
  id: number;
  name: string;
  url: string;
  domain: string;
  kind: string;
  market: string;
  language: string | null;
  why: string | null;
  contact: string | null;
  target_url: string | null;
  status: string;
  link_url: string | null;
  link_ok: boolean | null;
  link_checked_at: string | null;
  notes: string | null;
}

const KINDS: Record<string, string> = {
  partner: "Partner",
  ontwikkelaar: "Projectontwikkelaar",
  notaris: "Notaris / advocaat",
  pers: "Pers / media",
  expat: "Expat-site",
  vereniging: "Vereniging / zakenclub",
  gids: "Gids / blog",
  overig: "Overig",
};
const STATUS: Record<string, string> = {
  idee: "Idee",
  te_contacteren: "Te contacteren",
  gemaild: "Gemaild",
  geantwoord: "Geantwoord",
  online: "Link online",
  afgewezen: "Afgewezen",
};
const MARKET: Record<string, string> = { es: "Spanje", ae: "Dubai", both: "Spanje + Dubai" };

/** A short, personal proposal: a real collaboration, never a link swap. */
function proposal(p: Prospect) {
  const page = p.target_url || "https://gold-estates.com";
  if ((p.language ?? "nl").startsWith("fr"))
    return `Bonjour${p.contact ? ` ${p.contact}` : ""},\n\nJe suis Bruno de Gold Estates (gold-estates.com) : nous accompagnons des acheteurs belges et néerlandais pour l’achat d’un bien en Espagne et à Dubaï.\n\nJ’ai lu ${p.name} avec intérêt. ${p.why ?? ""}\n\nNous serions heureux de collaborer : un article d’expert pour vos lecteurs (par exemple sur l’achat ou les coûts à l’étranger), une interview, ou une mention réciproque là où c’est utile pour vos lecteurs. La page qui leur serait la plus utile chez nous : ${page}\n\nSeriez-vous ouvert à en parler ?\n\nBien à vous,\nBruno\nGold Estates`;
  if (p.language === "en")
    return `Hello${p.contact ? ` ${p.contact}` : ""},\n\nI’m Bruno from Gold Estates (gold-estates.com): we help Belgian and Dutch buyers buy property in Spain and Dubai.\n\nI read ${p.name} with interest. ${p.why ?? ""}\n\nWe would be glad to work together: an expert article for your readers (for example on buying or costs abroad), an interview, or a mention where it genuinely helps your readers. The page of ours that would help them most: ${page}\n\nWould you be open to a short conversation?\n\nKind regards,\nBruno\nGold Estates`;
  return `Dag${p.contact ? ` ${p.contact}` : ""},\n\nIk ben Bruno van Gold Estates (gold-estates.com): we begeleiden Belgen en Nederlanders bij de aankoop van een woning in Spanje en Dubai.\n\nIk las ${p.name} met interesse. ${p.why ?? ""}\n\nWe werken graag samen: een artikel van een expert voor jullie lezers (bijvoorbeeld over kopen of de kosten in het buitenland), een interview, of een vermelding waar het je lezers echt helpt. De pagina bij ons die hen het meest zou helpen: ${page}\n\nSta je open voor een kort gesprek?\n\nVriendelijke groeten,\nBruno\nGold Estates`;
}

export function LinksPanel() {
  const auth = usePmsAuth();
  const qc = useQueryClient();
  const [status, setStatus] = useState<string>("");
  const [market, setMarket] = useState<string>("");
  const [adding, setAdding] = useState(false);
  const [copied, setCopied] = useState<number | null>(null);
  const check = useServerFn(checkProspectLinks);

  const list = useQuery({
    queryKey: ["pms", "links", status, market],
    queryFn: async () => {
      let q = db.from("link_prospects").select("*").order("updated_at", { ascending: false });
      if (status) q = q.eq("status", status);
      if (market) q = q.in("market", [market, "both"]);
      const r = await q.limit(300);
      if (r.error) throw r.error;
      return (r.data ?? []) as Prospect[];
    },
  });
  const refresh = () => qc.invalidateQueries({ queryKey: ["pms", "links"] });
  const update = useMutation({
    mutationFn: async (v: { id: number; patch: Partial<Prospect> }) => {
      const r = await db
        .from("link_prospects")
        .update({ ...v.patch, updated_at: new Date().toISOString() })
        .eq("id", v.id);
      if (r.error) throw r.error;
    },
    onSuccess: refresh,
  });
  const add = useMutation({
    mutationFn: async (p: Partial<Prospect>) => {
      const r = await db.from("link_prospects").insert({ ...p, created_by: auth.session?.user.id });
      if (r.error) throw r.error;
    },
    onSuccess: () => {
      setAdding(false);
      void refresh();
    },
  });
  const checkLinks = useMutation({
    mutationFn: (id?: number) => check({ data: id ? { id } : {} }),
    onSuccess: refresh,
  });

  const rows = list.data ?? [];
  const count = (s: string) => rows.filter((r) => r.status === s).length;
  const copyMail = async (p: Prospect) => {
    try {
      await navigator.clipboard.writeText(proposal(p));
      setCopied(p.id);
      setTimeout(() => setCopied(null), 1500);
    } catch {
      window.prompt("Kopieer met Ctrl+C / Cmd+C:", proposal(p));
    }
  };

  if (list.error) return <SchemaHint error={list.error} />;
  return (
    <div className="mt-4 space-y-4">
      <p className="max-w-3xl text-xs text-muted-foreground">
        Links van andere sites naar gold-estates.com geven Google vertrouwen. Werk met echte
        samenwerkingen: een artikel van een expert, een interview, een vermelding als partner. Geen
        linkruil op grote schaal: daarvoor straft Google.
      </p>
      <div className="flex flex-wrap items-center gap-2">
        <select
          value={status}
          onChange={(e) => setStatus(e.target.value)}
          className="border border-line bg-white px-2 py-1.5 text-sm"
          aria-label="Status"
        >
          <option value="">Alle statussen</option>
          {Object.entries(STATUS).map(([k, v]) => (
            <option key={k} value={k}>
              {v}
            </option>
          ))}
        </select>
        <select
          value={market}
          onChange={(e) => setMarket(e.target.value)}
          className="border border-line bg-white px-2 py-1.5 text-sm"
          aria-label="Markt"
        >
          <option value="">Spanje en Dubai</option>
          <option value="es">Spanje</option>
          <option value="ae">Dubai</option>
        </select>
        <span className="text-xs text-muted-foreground">
          {rows.length} sites · {count("gemaild")} gemaild · {count("online")} met link
        </span>
        <span className="flex-1" />
        <Button
          size="sm"
          variant="outline"
          disabled={checkLinks.isPending}
          onClick={() => checkLinks.mutate(undefined)}
        >
          <RefreshCw className={`size-4 ${checkLinks.isPending ? "animate-spin" : ""}`} />
          Controleer geplaatste links
        </Button>
        {auth.isEditor && (
          <Button size="sm" onClick={() => setAdding((v) => !v)}>
            <Plus className="size-4" /> Site toevoegen
          </Button>
        )}
      </div>
      {checkLinks.data && (
        <p className="text-xs" role="status">
          {checkLinks.data.checked} links nagekeken: {checkLinks.data.ok} staan er,{" "}
          {checkLinks.data.gone} niet (meer).
        </p>
      )}
      {adding && <AddForm onAdd={(p) => add.mutate(p)} busy={add.isPending} />}
      {(add.error || update.error) && <SchemaHint error={(add.error ?? update.error)!} />}

      <div className="overflow-x-auto bg-white">
        <table className="w-full min-w-[900px] text-sm">
          <thead className="text-left text-xs text-muted-foreground">
            <tr className="border-b border-line">
              <th className="px-3 py-2 font-medium">Site</th>
              <th className="px-3 py-2 font-medium">Soort</th>
              <th className="px-3 py-2 font-medium">Markt</th>
              <th className="px-3 py-2 font-medium">Waarom</th>
              <th className="px-3 py-2 font-medium">Status</th>
              <th className="px-3 py-2 font-medium">Onze link</th>
              <th className="px-3 py-2" />
            </tr>
          </thead>
          <tbody>
            {rows.map((p) => (
              <tr key={p.id} className="border-b border-line align-top last:border-0">
                <td className="px-3 py-2">
                  <a
                    href={p.url}
                    target="_blank"
                    rel="noopener"
                    className="inline-flex items-center gap-1 font-medium hover:underline"
                  >
                    {p.name} <ExternalLink className="size-3" />
                  </a>
                  <div className="text-xs text-muted-foreground">
                    {p.domain}
                    {p.language ? ` · ${p.language}` : ""}
                    {p.contact ? ` · ${p.contact}` : ""}
                  </div>
                </td>
                <td className="px-3 py-2 text-xs">{KINDS[p.kind] ?? p.kind}</td>
                <td className="px-3 py-2 text-xs">{MARKET[p.market] ?? p.market}</td>
                <td className="max-w-[280px] px-3 py-2 text-xs">{p.why}</td>
                <td className="px-3 py-2">
                  <select
                    value={p.status}
                    disabled={!auth.isEditor}
                    onChange={(e) => update.mutate({ id: p.id, patch: { status: e.target.value } })}
                    className="border border-line bg-white px-2 py-1 text-xs"
                    aria-label={`Status van ${p.name}`}
                  >
                    {Object.entries(STATUS).map(([k, v]) => (
                      <option key={k} value={k}>
                        {v}
                      </option>
                    ))}
                  </select>
                </td>
                <td className="px-3 py-2 text-xs">
                  {p.status === "online" || p.link_url ? (
                    <>
                      <input
                        defaultValue={p.link_url ?? ""}
                        placeholder="Pagina met onze link"
                        disabled={!auth.isEditor}
                        onBlur={(e) =>
                          e.target.value !== (p.link_url ?? "") &&
                          update.mutate({ id: p.id, patch: { link_url: e.target.value || null } })
                        }
                        className="w-44 border border-line px-2 py-1 text-xs"
                      />
                      {p.link_checked_at && (
                        <div className={p.link_ok ? "text-[#2e7d4f]" : "text-[#b3261e]"}>
                          {p.link_ok ? "✓ link staat er" : "✗ link niet gevonden"}
                        </div>
                      )}
                    </>
                  ) : (
                    <span className="text-muted-foreground">—</span>
                  )}
                </td>
                <td className="whitespace-nowrap px-3 py-2 text-right">
                  <button
                    type="button"
                    className="inline-flex items-center gap-1 text-xs text-gold-ink hover:text-ink"
                    onClick={() => void copyMail(p)}
                  >
                    {copied === p.id ? (
                      <Check className="size-3.5" />
                    ) : (
                      <Copy className="size-3.5" />
                    )}
                    {copied === p.id ? "Gekopieerd" : "Kopieer voorstel"}
                  </button>
                  {p.link_url && (
                    <button
                      type="button"
                      className="ml-3 text-xs underline"
                      onClick={() => checkLinks.mutate(p.id)}
                    >
                      controleer
                    </button>
                  )}
                </td>
              </tr>
            ))}
            {!list.isLoading && rows.length === 0 && (
              <tr>
                <td colSpan={7} className="px-4 py-8 text-center text-sm text-muted-foreground">
                  Nog geen sites. Voeg er een toe, of laat Claude een eerste lijst voorstellen.
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}

function AddForm({ onAdd, busy }: { onAdd: (p: Partial<Prospect>) => void; busy: boolean }) {
  const [f, setF] = useState<Partial<Prospect>>({ kind: "partner", market: "es", language: "nl" });
  const set = (k: keyof Prospect) => (e: { target: { value: string } }) =>
    setF((x) => ({ ...x, [k]: e.target.value }));
  const field = "border border-line bg-white px-2 py-1.5 text-sm";
  return (
    <form
      className="grid gap-3 border border-line bg-white p-4 sm:grid-cols-2 lg:grid-cols-4"
      onSubmit={(e) => {
        e.preventDefault();
        if (f.name && f.url) onAdd(f);
      }}
    >
      <input required placeholder="Naam van de site" className={field} onChange={set("name")} />
      <input required type="url" placeholder="https://…" className={field} onChange={set("url")} />
      <select className={field} value={f.kind} onChange={set("kind")} aria-label="Soort">
        {Object.entries(KINDS).map(([k, v]) => (
          <option key={k} value={k}>
            {v}
          </option>
        ))}
      </select>
      <select className={field} value={f.market} onChange={set("market")} aria-label="Markt">
        {Object.entries(MARKET).map(([k, v]) => (
          <option key={k} value={k}>
            {v}
          </option>
        ))}
      </select>
      <input placeholder="Contactpersoon" className={field} onChange={set("contact")} />
      <select
        className={field}
        value={f.language ?? "nl"}
        onChange={set("language")}
        aria-label="Taal"
      >
        <option value="nl">Nederlands</option>
        <option value="fr">Frans</option>
        <option value="en">Engels</option>
      </select>
      <input
        placeholder="Onze pagina voor hen (URL)"
        className={field}
        onChange={set("target_url")}
      />
      <input placeholder="Waarom deze site?" className={field} onChange={set("why")} />
      <div className="sm:col-span-2 lg:col-span-4">
        <Button type="submit" size="sm" disabled={busy}>
          Toevoegen
        </Button>
      </div>
    </form>
  );
}
