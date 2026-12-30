import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { Check, Copy, ExternalLink, FileText, Plus, RefreshCw } from "lucide-react";
import { Fragment, useState } from "react";
import { Button } from "@/components/ui/button";
import { usePmsAuth } from "@/lib/pms/auth";
import { db } from "@/lib/pms/db";
import { SchemaHint } from "@/lib/pms/schema-hint";
import { checkProspectLinks } from "@/lib/pms/security.functions";
import { proposal } from "@/lib/pms/partner-texts";
import { AddForm, PageEditor } from "@/components/pms/links-forms";
import { KINDS, MARKET, type Prospect } from "@/components/pms/links-shared";
import { PartnerMailLog } from "@/components/pms/partner-mail-log";
import { PartnerBenefits, PartnerResults } from "@/components/pms/partner-results";

const REPLY_KINDS: Record<string, string> = {
  ja: "Wil meedoen",
  vraag: "Heeft een vraag",
  later: "Later misschien",
  neen: "Wil niet",
  overig: "Antwoordde",
};

/** Where the conversation stands, in one line. */
function conversationState(p: Prospect): string {
  const t = (s?: string | null) => (s ? Date.parse(s) : 0);
  if (t(p.draft_at) > Math.max(t(p.answered_at), t(p.replied_at)))
    return "antwoord staat klaar in Gmail";
  if (t(p.answered_at) > t(p.replied_at))
    return p.followups
      ? `opvolging ${p.followups} van 3 verstuurd`
      : "jij antwoordde, wacht op hen";
  return "nog te beantwoorden";
}

const STATUS: Record<string, string> = {
  idee: "Idee",
  te_contacteren: "Te contacteren",
  gemaild: "Gemaild",
  geantwoord: "Geantwoord",
  online: "Link online",
  afgewezen: "Afgewezen",
};

/**
 * PMS → SEO & Content → Links: sites that could link to gold-estates.com, where each one
 * stands, a proposal mail to copy, and a check whether a placed link is still there
 * (db/pms/066). Genuine partnerships, guest articles and mentions; no link swaps in bulk.
 */
export function LinksPanel() {
  const auth = usePmsAuth();
  const qc = useQueryClient();
  const [status, setStatus] = useState<string>("");
  const [market, setMarket] = useState<string>("");
  const [adding, setAdding] = useState(false);
  const [copied, setCopied] = useState<string | null>(null);
  const [open, setOpen] = useState<number | null>(null);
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
  const copy = async (id: string, value: string) => {
    try {
      await navigator.clipboard.writeText(value);
      setCopied(id);
      setTimeout(() => setCopied(null), 1500);
    } catch {
      window.prompt("Kopieer met Ctrl+C / Cmd+C:", value);
    }
  };
  const has067 = rows.length === 0 || "page_status" in (rows[0] ?? {});

  if (list.error) return <SchemaHint error={list.error} />;
  return (
    <div className="mt-4 space-y-4">
      <p className="max-w-3xl text-xs text-muted-foreground">
        Links van andere sites naar gold-estates.com geven Google vertrouwen. Werk met echte
        samenwerkingen: een artikel van een expert, een interview, een vermelding als partner. Geen
        linkruil op grote schaal: daarvoor straft Google.
      </p>
      <p className="max-w-3xl text-xs text-muted-foreground">
        Werkwijze: open <strong>Partnerpagina</strong>, vul de standaardtekst in en pas hem aan, zet
        hem op <em>Concept</em> en kopieer dan het voorstel. Daarin staan de voorbeeldlink naar hun
        pagina op onze site (nog niet openbaar) en een kant-en-klare tekst over Gold Estates voor
        hun site. Zeggen ze ja, zet de pagina dan op <em>Live</em>.
      </p>
      {!has067 && (
        <p className="text-xs text-[#b3261e]">
          Voer eerst db/pms/067_partner_pages.sql uit voor de partnerpagina's.
        </p>
      )}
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

      <PartnerResults />
      <PartnerMailLog />
      <PartnerBenefits />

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
              <Fragment key={p.id}>
                <tr className="border-b border-line align-top last:border-0">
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
                    {p.replied_at && "reply_kind" in p && (
                      <div className="mt-1 max-w-[320px] text-xs">
                        <strong>{REPLY_KINDS[p.reply_kind ?? "overig"]}</strong>:{" "}
                        {conversationState(p)}
                        {p.reply_summary && <div>{p.reply_summary}</div>}
                        {p.reply_todo && (
                          <div className="text-gold-ink">Te doen: {p.reply_todo}</div>
                        )}
                      </div>
                    )}
                  </td>
                  <td className="px-3 py-2 text-xs">{KINDS[p.kind] ?? p.kind}</td>
                  <td className="px-3 py-2 text-xs">{MARKET[p.market] ?? p.market}</td>
                  <td className="max-w-[280px] px-3 py-2 text-xs">{p.why}</td>
                  <td className="px-3 py-2">
                    <select
                      value={p.status}
                      disabled={!auth.isEditor}
                      onChange={(e) =>
                        update.mutate({ id: p.id, patch: { status: e.target.value } })
                      }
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
                      onClick={() => void copy(`mail-${p.id}`, proposal(p))}
                    >
                      {copied === `mail-${p.id}` ? (
                        <Check className="size-3.5" />
                      ) : (
                        <Copy className="size-3.5" />
                      )}
                      {copied === `mail-${p.id}` ? "Gekopieerd" : "Kopieer voorstel"}
                    </button>
                    {has067 && (
                      <button
                        type="button"
                        className="ml-3 inline-flex items-center gap-1 text-xs hover:underline"
                        aria-expanded={open === p.id}
                        onClick={() => setOpen(open === p.id ? null : p.id)}
                      >
                        <FileText className="size-3.5" />
                        Partnerpagina
                        {p.page_status !== "geen" && (
                          <span className="text-muted-foreground">
                            {" "}
                            ({p.page_status === "live" ? "live" : "concept"})
                          </span>
                        )}
                      </button>
                    )}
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
                {open === p.id && (
                  <tr className="border-b border-line bg-[#faf8f3]">
                    <td colSpan={7} className="px-3 py-4">
                      <PageEditor
                        p={p}
                        editor={auth.isEditor}
                        busy={update.isPending}
                        copied={copied}
                        onCopy={copy}
                        onSave={(patch) => update.mutate({ id: p.id, patch })}
                      />
                    </td>
                  </tr>
                )}
              </Fragment>
            ))}
            {!list.isLoading && rows.length === 0 && (
              <tr>
                <td colSpan={7} className="px-4 py-8 text-center text-sm text-muted-foreground">
                  Nog geen sites. Voeg er een toe, of voer de startlijst uit (db/pms/068).
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}
