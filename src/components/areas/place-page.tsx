import { Link } from "@tanstack/react-router";
import { ListingGrid } from "@/components/home/results";
import { Talk } from "@/components/home/sections";
import { Icon } from "@/components/icons";
import type { Listing } from "@/data/gold-estates";
import { contentLocale, dictionaries, localeHome, locales, useI18n, type Locale } from "@/i18n";
import { areasPath, regionPath, townPath, type Region } from "@/lib/areas";
import { partnerPath } from "@/lib/partner-paths";
import { placePath, rubricPath, rubricTitle, rubricWords, type Rubric } from "@/lib/rubrics";
import type { PlacePageData, PlaceText } from "@/lib/rubrics.server";
import { breadcrumbLd, jsonLd, languageLinks, shareMeta } from "@/lib/seo";

/**
 * A guide page about one place (db/pms/098): a hotel, restaurant, sight, notary or lawyer in a
 * town where we sell homes. Written by scripts/pms-import/place-pages.mjs from what the place
 * says on its own website and checked facts (OpenStreetMap: airport and beach distance), with
 * questions and answers and a free photo (Wikimedia Commons, maker and licence shown). Neutral:
 * an independent guide, never "our partner" unless the place agreed (then its partner page is
 * linked). Below it: our homes in the town, the other places with a page, the town itself.
 */

const SCHEMA: Record<Rubric, string> = {
  hotel: "Hotel",
  restaurant: "Restaurant",
  attractie: "TouristAttraction",
  notaris: "Notary",
  advocaat: "LegalService",
};

type Words = {
  facts: string;
  airport: (name: string, km: number) => string;
  beach: (km: number) => string;
  website: string;
  route: string;
  faq: string;
  more: (title: string) => string;
  note: (name: string, date: string) => string;
  partner: string;
};
const NL: Words = {
  facts: "In het kort",
  airport: (n, km) => `Luchthaven ${n}: ${km} km in vogelvlucht`,
  beach: (km) => `Dichtstbijzijnde strand: ${km} km`,
  website: "Website",
  route: "Route",
  faq: "Vragen en antwoorden",
  more: (t) => `Meer: ${t}`,
  note: (n, d) =>
    `Onafhankelijke gids van Gold Estates, geen betaalde vermelding. Gebaseerd op de eigen website van ${n} en OpenStreetMap; bijgewerkt ${d}. Klopt er iets niet? Laat het ons weten.`,
  partner: "Wij werken samen met dit adres",
};
const W: Record<string, Words> = {
  nl: NL,
  en: {
    facts: "At a glance",
    airport: (n, km) => `${n} airport: ${km} km as the crow flies`,
    beach: (km) => `Nearest beach: ${km} km`,
    website: "Website",
    route: "Directions",
    faq: "Questions and answers",
    more: (t) => `More: ${t}`,
    note: (n, d) =>
      `Independent guide by Gold Estates, not a paid listing. Based on ${n}'s own website and OpenStreetMap; updated ${d}. Something not right? Let us know.`,
    partner: "We work with this address",
  },
  fr: {
    facts: "En bref",
    airport: (n, km) => `Aéroport ${n} : ${km} km à vol d'oiseau`,
    beach: (km) => `Plage la plus proche : ${km} km`,
    website: "Site web",
    route: "Itinéraire",
    faq: "Questions et réponses",
    more: (t) => `Plus : ${t}`,
    note: (n, d) =>
      `Guide indépendant de Gold Estates, pas une mention payée. D'après le site de ${n} et OpenStreetMap ; mis à jour le ${d}. Une erreur ? Dites-le-nous.`,
    partner: "Nous travaillons avec cette adresse",
  },
  es: {
    facts: "En resumen",
    airport: (n, km) => `Aeropuerto ${n}: ${km} km en línea recta`,
    beach: (km) => `Playa más cercana: ${km} km`,
    website: "Web",
    route: "Cómo llegar",
    faq: "Preguntas y respuestas",
    more: (t) => `Más: ${t}`,
    note: (n, d) =>
      `Guía independiente de Gold Estates, sin mención pagada. Basada en la web de ${n} y OpenStreetMap; actualizada el ${d}. ¿Algo no es correcto? Díganoslo.`,
    partner: "Colaboramos con esta dirección",
  },
  de: {
    facts: "Auf einen Blick",
    airport: (n, km) => `Flughafen ${n}: ${km} km Luftlinie`,
    beach: (km) => `Nächster Strand: ${km} km`,
    website: "Website",
    route: "Route",
    faq: "Fragen und Antworten",
    more: (t) => `Mehr: ${t}`,
    note: (n, d) =>
      `Unabhängiger Ratgeber von Gold Estates, kein bezahlter Eintrag. Nach der Website von ${n} und OpenStreetMap; aktualisiert am ${d}. Stimmt etwas nicht? Sagen Sie es uns.`,
    partner: "Wir arbeiten mit dieser Adresse zusammen",
  },
  pl: {
    facts: "W skrócie",
    airport: (n, km) => `Lotnisko ${n}: ${km} km w linii prostej`,
    beach: (km) => `Najbliższa plaża: ${km} km`,
    website: "Strona",
    route: "Dojazd",
    faq: "Pytania i odpowiedzi",
    more: (t) => `Więcej: ${t}`,
    note: (n, d) =>
      `Niezależny przewodnik Gold Estates, bez płatnego wpisu. Na podstawie strony ${n} i OpenStreetMap; aktualizacja ${d}. Coś się nie zgadza? Daj nam znać.`,
    partner: "Współpracujemy z tym adresem",
  },
};
const words = (code: Locale): Words => W[code.split("-")[0] ?? "en"] ?? W["en"]!;

/** The text in this language, else English, else Flemish Dutch. */
export function placeText(code: Locale, d: PlacePageData): { text: PlaceText; own: boolean } {
  const own = d.page[contentLocale(code)];
  if (own?.title) return { text: own, own: true };
  return { text: (d.page["en"] ?? d.page["nl-be"])!, own: false };
}

const hostOf = (url: string) => {
  try {
    return new URL(url).hostname.replace(/^www\./, "");
  } catch {
    return null;
  }
};

export function placeHead(code: Locale, r: Region, town: string, d: PlacePageData | null) {
  if (!d) return { meta: [{ title: "Gold Estates" }, { name: "robots", content: "noindex" }] };
  const t = dictionaries[code].areas;
  const { text, own } = placeText(code, d);
  const path = placePath(code, r, town, d.rubric, d.slug);
  const listTitle = rubricTitle(code, d.rubric, town);
  const description = text.intro.replace(/\s+/g, " ").slice(0, 155);
  // Only the languages the page is written in (fr-be shares French).
  const codes = locales.map((l) => l.code).filter((c) => d.page[contentLocale(c)]?.title);
  return {
    meta: [
      { title: `${text.title} | Gold Estates` },
      { name: "description", content: description },
      ...(own ? [] : [{ name: "robots", content: "noindex, follow" }]),
      ...shareMeta({ code, title: text.title, description, path, image: d.image_url }),
    ],
    links: own ? languageLinks(code, (c) => placePath(c, r, town, d.rubric, d.slug), codes) : [],
    scripts: [
      jsonLd(
        breadcrumbLd([
          { name: t.home, path: localeHome(code) },
          { name: t.regions, path: areasPath(code) },
          { name: r.name[code], path: regionPath(code, r) },
          { name: town, path: townPath(code, r, town) },
          ...(d.hasList ? [{ name: listTitle, path: rubricPath(code, r, town, d.rubric) }] : []),
          { name: d.name, path },
        ]),
      ),
      jsonLd({
        "@context": "https://schema.org",
        "@type": SCHEMA[d.rubric],
        name: d.name,
        url: d.url,
        description,
        ...(d.address
          ? {
              address: {
                "@type": "PostalAddress",
                streetAddress: d.address,
                addressLocality: town,
                ...(d.postcode ? { postalCode: d.postcode } : {}),
                addressCountry: r.key === "dubai" ? "AE" : "ES",
              },
            }
          : {}),
        ...(d.lat != null && d.lng != null
          ? { geo: { "@type": "GeoCoordinates", latitude: d.lat, longitude: d.lng } }
          : {}),
        ...(d.phone ? { telephone: d.phone } : {}),
        ...(d.image_url ? { image: d.image_url } : {}),
      }),
      ...(text.faq.length
        ? [
            jsonLd({
              "@context": "https://schema.org",
              "@type": "FAQPage",
              mainEntity: text.faq.map((f) => ({
                "@type": "Question",
                name: f.q,
                acceptedAnswer: { "@type": "Answer", text: f.a },
              })),
            }),
          ]
        : []),
    ],
  };
}

export function PlaceView({
  r,
  town,
  data: d,
  homes,
}: {
  r: Region;
  town: string;
  data: PlacePageData;
  homes: Listing[];
}) {
  const { t, locale } = useI18n();
  const code = locale.code;
  const w = words(code);
  const rw = rubricWords(code);
  const { text } = placeText(code, d);
  const listTitle = rubricTitle(code, d.rubric, town);
  const host = hostOf(d.url);
  const facts = d.page.facts ?? {};
  const date = d.written_at
    ? new Date(d.written_at).toLocaleDateString(locale.htmlLang, {
        day: "numeric",
        month: "long",
        year: "numeric",
      })
    : "";
  const maps =
    d.lat != null && d.lng != null
      ? `https://www.google.com/maps/search/?api=1&query=${d.lat},${d.lng}`
      : null;
  return (
    <>
      <main className="area-page place-page">
        <section className="area-head wrap">
          <nav className="area-crumbs" aria-label="Breadcrumb">
            {[
              { name: t.areas.home, href: localeHome(code) },
              { name: t.areas.regions, href: areasPath(code) },
              { name: r.name[code], href: regionPath(code, r) },
              { name: town, href: townPath(code, r, town) },
              ...(d.hasList
                ? [{ name: listTitle, href: rubricPath(code, r, town, d.rubric) }]
                : []),
              { name: d.name },
            ].map((it, i) => (
              <span key={it.name}>
                {i > 0 && <span aria-hidden="true"> / </span>}
                {it.href ? <Link to={it.href as never}>{it.name}</Link> : <span>{it.name}</span>}
              </span>
            ))}
          </nav>
          <h1>{text.title}</h1>
          <p className="area-lead">{text.intro}</p>
          {d.partner && d.partner_slug && (
            <p className="place-partner">
              <a href={partnerPath(code, d.partner_slug)}>
                {w.partner} <Icon name="arrow" />
              </a>
            </p>
          )}
        </section>

        <section className="wrap place-top">
          {d.image_url && (
            <figure className="place-photo">
              <img src={d.image_url} alt={d.name} decoding="async" />
              {d.image_credit && (
                <figcaption>
                  {rw.photo}:{" "}
                  {d.image_page ? (
                    <a href={d.image_page} target="_blank" rel="noopener nofollow">
                      {d.image_credit}
                    </a>
                  ) : (
                    d.image_credit
                  )}
                </figcaption>
              )}
            </figure>
          )}
          <aside className="place-facts" aria-label={w.facts}>
            <h2>{w.facts}</h2>
            <ul>
              {(d.address || d.postcode) && (
                <li>{[d.address, d.postcode, town].filter(Boolean).join(", ")}</li>
              )}
              {facts.beachKm != null && <li>{w.beach(facts.beachKm)}</li>}
              {facts.airport && <li>{w.airport(facts.airport.name, facts.airport.km)}</li>}
            </ul>
            <p className="rubric-links">
              {d.phone && (
                <a href={`tel:${d.phone.replace(/[^\d+]/g, "")}`}>
                  {rw.phone} {d.phone}
                </a>
              )}
              {host && (
                <a href={d.url} target="_blank" rel="noopener">
                  {w.website}: {host}
                </a>
              )}
              {maps && (
                <a href={maps} target="_blank" rel="noopener nofollow">
                  {w.route}
                </a>
              )}
            </p>
          </aside>
        </section>

        <article className="wrap place-text">
          {text.sections.map((s) => (
            <section key={s.h}>
              <h2>{s.h}</h2>
              {s.p.split(/\n{2,}/).map((para, i) => (
                <p key={i}>{para}</p>
              ))}
            </section>
          ))}
          {text.faq.length > 0 && (
            <section className="place-faq">
              <h2>{w.faq}</h2>
              {text.faq.map((f) => (
                <details key={f.q}>
                  <summary>{f.q}</summary>
                  <p>{f.a}</p>
                </details>
              ))}
            </section>
          )}
          <p className="rubric-source">{w.note(d.name, date)}</p>
        </article>

        {homes.length > 0 && (
          <section className="results wrap" aria-labelledby="place-homes-title">
            <div className="results-bar">
              <h2 id="place-homes-title">{t.areas.latest(town)}</h2>
            </div>
            <ListingGrid list={homes.slice(0, 3)} filters={null} query="" searchId={0} />
            <p className="area-more">
              <Link className="btn btn-line" to={townPath(code, r, town) as never}>
                {rw.back(town)} <Icon name="arrow" />
              </Link>
            </p>
          </section>
        )}

        {d.others.length > 0 && (
          <nav className="wrap area-types" aria-label={w.more(listTitle)}>
            <span className="label">{w.more(listTitle)}</span>
            {d.others.map((o) => (
              <Link key={o.slug} to={placePath(code, r, town, d.rubric, o.slug) as never}>
                {o.name}
              </Link>
            ))}
            {d.hasList && (
              <Link to={rubricPath(code, r, town, d.rubric) as never}>
                {listTitle} <Icon name="arrow" />
              </Link>
            )}
          </nav>
        )}
      </main>
      <Talk />
    </>
  );
}
