/**
 * The forms of PMS → SEO & Content → Links: add a site, and edit its partner page. Apart from
 * links-panel.tsx because AI Studio's editor cannot write files past about 800 lines.
 */
import { Check, Copy, ExternalLink } from "lucide-react";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { KINDS, MARKET, type Prospect } from "@/components/pms/links-shared";
import { defaultPage, partnerUrl, proposal, theirText } from "@/lib/pms/partner-texts";
import { REGIONS } from "@/lib/areas";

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

const PAGE_STATUS: Record<string, string> = {
  geen: "Geen pagina",
  concept: "Concept (voorbeeldlink)",
  live: "Live op de site",
};

export function AddForm({ onAdd, busy }: { onAdd: (p: Partial<Prospect>) => void; busy: boolean }) {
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
export function PageEditor({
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
