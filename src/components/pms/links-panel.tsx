import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { Check, Copy, ExternalLink, FileText, Plus, RefreshCw } from "lucide-react";
import { Fragment, useState } from "react";
import { Button } from "@/components/ui/button";
import { usePmsAuth } from "@/lib/pms/auth";
import { db } from "@/lib/pms/db";
import { SchemaHint } from "@/lib/pms/schema-hint";
import { checkProspectLinks } from "@/lib/pms/security.functions";
import { defaultPage, partnerUrl, proposal, theirText } from "@/lib/pms/partner-texts";
import { REGIONS } from "@/lib/areas";
import { PartnerBenefits, PartnerResults } from "@/components/pms/partner-results";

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
  // Partner page (db/pms/067); absent before 067.
  page_slug: string | null;
  page_locale: string | null;
  page_status: string;
  page_token: string;
  page_title: string | null;
  page_intro: string | null;
  page_body: string | null;
  page_logo_url: string | null;
  their_text: string | null;
  youtube: boolean;
  // Places (db/pms/093); absent before 093.
  place_type?: string | null;
  page_region?: string | null;
  page_town?: string | null;
  page_address?: string | null;
  page_postcode?: string | null;
  page_phone?: string | null;
  page_video_url?: string | null;
  page_video_soon?: boolean;
  page_photos?: Array<{ url?: string | null; alt: string }> | null;
  // Conversation (db/pms/108); absent before 108.
  replied_at?: string | null;
  reply_kind?: string | null;
  reply_summary?: string | null;
  reply_todo?: string | null;
  answered_at?: string | null;
  draft_at?: string | null;
  followups?: number;
}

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

const PLACE_TYPES: Record<string, string> = {
  "": "Geen plek (organisatie)",
  hotel: "Hotel",
  restaurant: "Restaurant",
  attractie: "Bezienswaardigheid",
  park: "Park",
  museum: "Museum",
  golf: "Golfbaan",
  strandclub: "Strandclub",
  overig: "Andere plek",
};

/** Photos as lines "description | url"; a line without url is a placeholder. */
const photosToText = (ph: Prospect["page_photos"]) =>
  (ph ?? []).map((x) => (x.url ? `${x.alt} | ${x.url}` : x.alt)).join("\n");
const textToPhotos = (t: string) =>
  t
    .split("\n")
    .map((l) => l.trim())
    .filter(Boolean)
    .map((l) => {
      const [alt = "", url = ""] = l.split("|").map((x) => x.trim());
      return /^https:\/\//.test(url) ? { alt, url } : { alt: url ? l : alt };
    })
    .filter((x) => x.alt);

const KINDS: Record<string, string> = {
  partner: "Partner",
  ontwikkelaar: "Projectontwikkelaar",
  notaris: "Notaris",
  advocaat: "Advocaat",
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

const PAGE_STATUS: Record<string, string> = {
  geen: "Geen pagina",
  concept: "Concept (voorbeeldlink)",
  live: "Live op de site",
};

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

const LOCALES: Record<string, string> = {
  nl: "Nederlands (NL)",
  "nl-be": "Nederlands (BE)",
  fr: "Frans (FR)",
  "fr-be": "Frans (BE)",
  en: "Engels",
  es: "Spaans",
  de: "Duits",
};

/** The partner page on our site, the text for their site and the proposal, for one prospect. */
function PageEditor({
  p,
  editor,
  busy,
  copied,
  onCopy,
  onSave,
}: {
  p: Prospect;
  editor: boolean;
  busy: boolean;
  copied: string | null;
  onCopy: (id: string, value: string) => Promise<void>;
  onSave: (patch: Partial<Prospect>) => void;
}) {
  const start = () => ({
    page_slug: p.page_slug ?? "",
    page_locale:
      p.page_locale ?? (p.language === "fr" ? "fr-be" : p.language === "en" ? "en" : "nl-be"),
    page_status: p.page_status,
    page_title: p.page_title ?? "",
    page_intro: p.page_intro ?? "",
    page_body: p.page_body ?? "",
    page_logo_url: p.page_logo_url ?? "",
    their_text: p.their_text ?? "",
    youtube: p.youtube,
    place_type: p.place_type ?? "",
    page_region: p.page_region ?? "",
    page_town: p.page_town ?? "",
    page_address: p.page_address ?? "",
    page_postcode: p.page_postcode ?? "",
    page_phone: p.page_phone ?? "",
    page_video_url: p.page_video_url ?? "",
    page_video_soon: p.page_video_soon ?? false,
    page_photos: photosToText(p.page_photos),
  });
  const has093 = "place_type" in p;
  const [f, setF] = useState(start);
  const set = (k: keyof typeof f) => (e: { target: { value: string } }) =>
    setF((x) => ({ ...x, [k]: e.target.value }));
  const draft = { ...p, ...f, page_photos: textToPhotos(f.page_photos) } as Prospect;
  const fill = () => {
    const d = defaultPage(draft);
    setF((x) => ({
      ...x,
      page_slug: x.page_slug || d.slug,
      page_title: x.page_title || d.title,
      page_intro: d.intro,
      page_body: d.body,
      their_text: x.their_text || theirText(draft),
      page_status: x.page_status === "geen" ? "concept" : x.page_status,
    }));
  };
  const save = () =>
    onSave({
      page_slug: f.page_slug.trim() || null,
      page_locale: f.page_locale,
      page_status: f.page_slug.trim() ? f.page_status : "geen",
      page_title: f.page_title.trim() || null,
      page_intro: f.page_intro.trim() || null,
      page_body: f.page_body.trim() || null,
      page_logo_url: f.page_logo_url.trim() || null,
      their_text: f.their_text.trim() || null,
      youtube: f.youtube,
      ...(has093
        ? {
            place_type: f.place_type || null,
            page_region: f.page_region || null,
            page_town: f.page_town.trim() || null,
            page_address: f.page_address.trim() || null,
            page_postcode: f.page_postcode.trim() || null,
            page_phone: f.page_phone.trim() || null,
            page_video_url: f.page_video_url.trim() || null,
            page_video_soon: f.page_video_soon,
            page_photos: textToPhotos(f.page_photos),
          }
        : {}),
    });
  const url = partnerUrl(draft);
  const field = "w-full border border-line bg-white px-2 py-1.5 text-sm";
  const small = "inline-flex items-center gap-1 text-xs text-gold-ink hover:text-ink";
  return (
    <div className="grid gap-4 lg:grid-cols-2">
      <div className="space-y-2">
        <div className="flex flex-wrap items-center gap-2">
          <strong className="text-sm">Pagina op gold-estates.com</strong>
          {editor && (
            <Button size="sm" variant="outline" onClick={fill}>
              Standaardtekst invullen
            </Button>
          )}
        </div>
        <div className="grid gap-2 sm:grid-cols-3">
          <input
            className={field}
            placeholder="adres (bv. notaris-garcia)"
            value={f.page_slug}
            onChange={set("page_slug")}
            disabled={!editor}
            aria-label="Adres van de pagina"
          />
          <select
            className={field}
            value={f.page_locale}
            onChange={set("page_locale")}
            disabled={!editor}
            aria-label="Taal van de pagina"
          >
            {Object.entries(LOCALES).map(([k, v]) => (
              <option key={k} value={k}>
                {v}
              </option>
            ))}
          </select>
          <select
            className={field}
            value={f.page_status}
            onChange={set("page_status")}
            disabled={!editor}
            aria-label="Status van de pagina"
          >
            {Object.entries(PAGE_STATUS).map(([k, v]) => (
              <option key={k} value={k}>
                {v}
              </option>
            ))}
          </select>
        </div>
        <input
          className={field}
          placeholder="Titel (standaard: de naam)"
          value={f.page_title}
          onChange={set("page_title")}
          disabled={!editor}
          aria-label="Titel"
        />
        <textarea
          className={field}
          rows={2}
          placeholder="Korte inleiding"
          value={f.page_intro}
          onChange={set("page_intro")}
          disabled={!editor}
          aria-label="Inleiding"
        />
        <textarea
          className={field}
          rows={7}
          placeholder="Tekst (lege regel = nieuwe alinea)"
          value={f.page_body}
          onChange={set("page_body")}
          disabled={!editor}
          aria-label="Tekst"
        />
        <input
          className={field}
          placeholder="Logo (URL van een afbeelding, optioneel)"
          value={f.page_logo_url}
          onChange={set("page_logo_url")}
          disabled={!editor}
          aria-label="Logo"
        />
        {has093 ? (
          <div className="space-y-2 border-t border-line pt-2">
            <strong className="text-sm">Plek (hotel, restaurant, …)</strong>
            <div className="grid gap-2 sm:grid-cols-3">
              <select
                className={field}
                value={f.place_type}
                onChange={set("place_type")}
                disabled={!editor}
                aria-label="Soort plek"
              >
                {Object.entries(PLACE_TYPES).map(([k, v]) => (
                  <option key={k} value={k}>
                    {v}
                  </option>
                ))}
              </select>
              <select
                className={field}
                value={f.page_region}
                onChange={set("page_region")}
                disabled={!editor}
                aria-label="Regio"
              >
                <option value="">Geen regio</option>
                {REGIONS.map((r) => (
                  <option key={r.key} value={r.key}>
                    {r.name.nl}
                  </option>
                ))}
              </select>
              <input
                className={field}
                placeholder="Gemeente (bv. Estepona)"
                value={f.page_town}
                onChange={set("page_town")}
                disabled={!editor}
                aria-label="Gemeente"
              />
            </div>
            <div className="grid gap-2 sm:grid-cols-3">
              <input
                className={field}
                placeholder="Straat en nummer"
                value={f.page_address}
                onChange={set("page_address")}
                disabled={!editor}
                aria-label="Straat en nummer"
              />
              <input
                className={field}
                placeholder="Postcode"
                value={f.page_postcode}
                onChange={set("page_postcode")}
                disabled={!editor}
                aria-label="Postcode"
              />
              <input
                className={field}
                placeholder="Telefoon (+34 …)"
                value={f.page_phone}
                onChange={set("page_phone")}
                disabled={!editor}
                aria-label="Telefoon"
              />
            </div>
            <input
              className={field}
              placeholder="YouTube-link van ons interview (als het gefilmd is)"
              value={f.page_video_url}
              onChange={set("page_video_url")}
              disabled={!editor}
              aria-label="Video"
            />
            <label className="flex items-center gap-2 text-xs">
              <input
                type="checkbox"
                checked={f.page_video_soon}
                disabled={!editor}
                onChange={(e) => setF((x) => ({ ...x, page_video_soon: e.target.checked }))}
              />
              Toon &quot;Video-interview: binnenkort&quot; zolang er geen video is
            </label>
            <textarea
              className={field}
              rows={3}
              placeholder={
                "Foto's, één per regel: beschrijving | https://… (zonder link = plaatshouder)"
              }
              value={f.page_photos}
              onChange={set("page_photos")}
              disabled={!editor}
              aria-label="Foto's"
            />
            <p className="text-xs text-muted-foreground">
              Met regio en gemeente toont de pagina links naar ons aanbod daar. Gebruik alleen eigen
              foto&apos;s of foto&apos;s met toestemming.
            </p>
          </div>
        ) : (
          <p className="text-xs text-muted-foreground">
            Voer db/pms/093_partner_places.sql uit voor hotels en andere plekken.
          </p>
        )}
        <p className="text-xs text-muted-foreground">
          Pas de standaardtekst aan met wat deze partner echt doet. Een concept is alleen te zien
          met de voorbeeldlink en Google indexeert het niet.
        </p>
      </div>
      <div className="space-y-2">
        <strong className="text-sm">Tekst over Gold Estates voor hun site</strong>
        <textarea
          className={field}
          rows={7}
          placeholder="Klik op Standaardtekst invullen"
          value={f.their_text}
          onChange={set("their_text")}
          disabled={!editor}
          aria-label="Tekst voor hun site"
        />
        <label className="flex items-center gap-2 text-xs">
          <input
            type="checkbox"
            checked={f.youtube}
            disabled={!editor}
            onChange={(e) => setF((x) => ({ ...x, youtube: e.target.checked }))}
          />
          Video-interview voor ons YouTube-kanaal voorstellen (staat standaard in het voorstel,
          behalve bij media)
        </label>
        <div className="flex flex-wrap items-center gap-4 pt-2">
          {editor && (
            <Button size="sm" disabled={busy} onClick={save}>
              Opslaan
            </Button>
          )}
          {url && (
            <>
              <a className={small} href={url} target="_blank" rel="noopener">
                <ExternalLink className="size-3.5" /> Bekijk de pagina
              </a>
              <button
                type="button"
                className={small}
                onClick={() => void onCopy(`link-${p.id}`, url)}
              >
                {copied === `link-${p.id}` ? (
                  <Check className="size-3.5" />
                ) : (
                  <Copy className="size-3.5" />
                )}
                {f.page_status === "live" ? "Kopieer link" : "Kopieer voorbeeldlink"}
              </button>
            </>
          )}
          <button
            type="button"
            className={small}
            onClick={() => void onCopy(`their-${p.id}`, f.their_text || theirText(draft))}
          >
            {copied === `their-${p.id}` ? (
              <Check className="size-3.5" />
            ) : (
              <Copy className="size-3.5" />
            )}
            Kopieer tekst voor hun site
          </button>
          <button
            type="button"
            className={small}
            onClick={() => void onCopy(`mail2-${p.id}`, proposal(draft))}
          >
            {copied === `mail2-${p.id}` ? (
              <Check className="size-3.5" />
            ) : (
              <Copy className="size-3.5" />
            )}
            Kopieer voorstel
          </button>
        </div>
        <p className="text-xs text-muted-foreground">
          Sla eerst op: de voorbeeldlink werkt pas na Opslaan.
        </p>
      </div>
    </div>
  );
}
